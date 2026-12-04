/**
 * Autopilot — "1 clic → vídeo terminado" (Fase 3).
 *
 * Orquesta el pipeline completo de montaje sin intervención del usuario,
 * encadenando los servicios existentes y emitiendo etapas de progreso:
 *   1. Planifica la estructura editorial (rápido, sin transcribir).
 *   2. Monta la timeline completa (transcribe, gráficos, subtítulos, orden).
 *
 * No duplica lógica: reutiliza `planificarMontaje` + `generateMontarProyecto`.
 */
import {
  planificarMontaje,
  generateMontarProyecto,
  enrichMontarAssets,
  transcribeMontarVideos,
  type MontarAssetInput,
  type MontarProyectoResult,
  type MontarClipResult,
} from "./montarProyectoService.js";
import { normalizeMontarClips, type NormalizableClip } from "./timelineNormalizer.js";

export type AutopilotStage = { stage: string; label: string; pct: number };

export type AutopilotOptions = {
  brief: string;
  assets: MontarAssetInput[];
  resolveFile: (type: "video" | "image" | "audio", filename: string) => string | null;
  captions?: "none" | "lowerthird" | "overlay";
  bookmarks?: { frame: number; label?: string }[];
  formato?: { width: number; height: number };
};

export async function runAutopilot(
  opts: AutopilotOptions,
  onStage: (s: AutopilotStage) => void,
): Promise<MontarProyectoResult> {
  if (!opts.brief?.trim()) throw new Error("Indica un brief del vídeo");
  if (!opts.assets.length) throw new Error("Añade al menos un archivo");
  const timelineCount = opts.assets.filter(a => (a.role ?? "timeline") === "timeline").length;
  if (timelineCount === 0) {
    throw new Error("Necesitas al menos un archivo de timeline (no solo referencias)");
  }

  const captions = opts.captions ?? "lowerthird";

  // 1 · Planificación (sin transcribir → rápido)
  onStage({ stage: "planificando", label: "Analizando brief y estructura editorial…", pct: 15 });
  const plan = await planificarMontaje({
    brief: opts.brief,
    assets: opts.assets,
    resolveFile: opts.resolveFile,
    transcribir: false,
  });

  // 2 · Montaje completo (transcribe si hay subtítulos, gráficos, orden)
  onStage({
    stage: "montando",
    label: captions !== "none"
      ? "Transcribiendo, montando y sincronizando subtítulos…"
      : "Montando timeline con gráficos…",
    pct: 45,
  });
  const propuesta = await generateMontarProyecto({
    brief: opts.brief,
    assets: opts.assets,
    resolveFile: opts.resolveFile,
    captions,
    transcribir: captions !== "none",
    incluirGraficos: true,
    bookmarks: opts.bookmarks,
    plan,
    formato: opts.formato,
  });

  onStage({ stage: "finalizando", label: "Ordenando y sincronizando la timeline…", pct: 92 });
  return propuesta;
}

export type AutopilotLiteOptions = {
  assets: MontarAssetInput[];
  resolveFile: (type: "video" | "image" | "audio", filename: string) => string | null;
  captions?: "none" | "lowerthird" | "overlay";
  formato?: { width: number; height: number };
};

const FULLSCREEN_TRANSFORM = { x: 0, y: 0, w: 100, h: 100, rotation: 0, opacity: 1, lockAspect: false };

/**
 * Autopilot LIGERO (T14, inspirado en la "edición por onda de audio" de Stardeos):
 * ordena los archivos subidos en la timeline y, si se pide, transcribe y añade
 * subtítulos — CERO llamadas a un LLM. Para usuarios sin proveedor de IA
 * configurado, o que solo quieren un primer corte rápido y gratis antes de
 * pulirlo con el Chat/Añadir a la escena. No genera gráficos ni intro/outro:
 * eso sigue siendo trabajo del Autopilot con IA (`runAutopilot`) o del Chat.
 */
export async function runAutopilotLite(
  opts: AutopilotLiteOptions,
  onStage: (s: AutopilotStage) => void,
): Promise<MontarProyectoResult> {
  if (!opts.assets.length) throw new Error("Añade al menos un archivo");
  const timelineAssets = opts.assets.filter(a => (a.role ?? "timeline") === "timeline");
  if (timelineAssets.length === 0) {
    throw new Error("Necesitas al menos un archivo de timeline (no solo referencias)");
  }

  onStage({ stage: "preparando", label: "Calculando duraciones de los archivos…", pct: 15 });
  let assetDocs = await enrichMontarAssets(opts.assets, opts.resolveFile);

  const captions = opts.captions ?? "none";
  if (captions !== "none") {
    onStage({ stage: "transcribiendo", label: "Transcribiendo con Whisper (sin IA de texto)…", pct: 45 });
    assetDocs = await transcribeMontarVideos(assetDocs, opts.assets, opts.resolveFile);
  }

  onStage({ stage: "montando", label: "Ordenando los clips en la timeline…", pct: 80 });

  const rawClips: NormalizableClip[] = [];
  let cursorSec = 0;
  for (let i = 0; i < opts.assets.length; i++) {
    const input = opts.assets[i]!;
    if ((input.role ?? "timeline") !== "timeline") continue;
    const doc = assetDocs[i]!;
    const durationSec = Math.max(1, doc.durationSec || 1);

    if (input.type === "video") {
      rawClips.push({
        type: "video", track: 0, startSec: cursorSec, durationSec,
        props: { src: input.url, serverSrc: input.url, startAt: 0, volume: 1 },
        summary: doc.name, assetName: doc.name,
      });
      cursorSec += durationSec;
    } else if (input.type === "image") {
      rawClips.push({
        type: "imageoverlay", track: 2, startSec: cursorSec, durationSec,
        props: { src: input.url }, transform: FULLSCREEN_TRANSFORM,
        summary: doc.name, assetName: doc.name,
      });
      cursorSec += durationSec;
    } else if (input.type === "audio") {
      rawClips.push({
        type: "audio", track: 5, startSec: 0, durationSec,
        props: { src: input.url, startAt: 0, volume: 0.25 },
        summary: doc.name, assetName: doc.name,
      });
    }
  }

  if (rawClips.length === 0) throw new Error("No se pudo colocar ningún archivo en la timeline");

  const normalized = normalizeMontarClips(rawClips, {
    captions,
    assetDocs,
    addIntroOutro: false,
  }) as MontarClipResult[];

  const duracionTotalSec = normalized.reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);

  onStage({ stage: "finalizando", label: "Listo — sin llamadas a un LLM.", pct: 98 });

  return {
    resumen: "Primer corte automático (sin IA): archivos ordenados en la timeline"
      + (captions !== "none" ? " con subtítulos de la transcripción." : "."),
    cambios: ["Timeline ordenada por orden de subida, sin generación de gráficos ni intro/outro"],
    clips: normalized,
    duracionTotalSec,
  };
}
