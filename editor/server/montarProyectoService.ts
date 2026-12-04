import { AI_BLOCK_TYPES } from "../src/registry/index.js";
import {
  buildMontarProyectoPrompt,
  buildMontarPlanificarPrompt,
  type MontarAssetDoc,
  type MontarPlanFase,
  type MontarPlanPregunta,
} from "../src/registry/aiPrompts.js";
import { blockSummary, DEFAULT_TRANSFORMS, DEFAULT_TRANSFORM } from "../src/registry/index.js";
import type { ClipType, ClipTransform } from "../src/compositions/DynamicSequence.js";
import { generateJson, generateText } from "./aiProvider.js";
import { probeMediaDurationSec } from "./ffmpegUtils.js";
import { transcribeLocal } from "./transcribeService.js";
import { analyzeVisualReference } from "./visionService.js";
import { normalizeMontarClips } from "./timelineNormalizer.js";
import { professionalizeFreeblockCss } from "../src/registry/freeblockDefaults.js";
import { coerceDataProps } from "../src/registry/aiDataCoerce.js";
import { withAiLayers } from "../src/registry/aiMotion.js";
import { FPS, MIN_CLIP_FRAMES } from "../src/editor/utils/constants.js";

const MIN_CLIP_DURATION_SEC = MIN_CLIP_FRAMES / FPS;

export type MontarAssetInput = {
  url: string;
  type: "video" | "image" | "audio";
  name: string;
  prompt: string;
  durationSec?: number;
  role?: "timeline" | "referencia";
};

export type MontarClipResult = {
  type: ClipType;
  track: number;
  startSec: number;
  durationSec: number;
  props: Record<string, unknown>;
  transform?: Record<string, unknown>;
  /** Keyframes propuestos por la IA ({canal:[{sec,value,easing}]}); el cliente los normaliza. */
  animations?: unknown;
  summary: string;
  assetName?: string;
};

export type MontarProyectoResult = {
  resumen: string;
  cambios: string[];
  clips: MontarClipResult[];
  duracionTotalSec: number;
  referenciasAnalizadas?: number;
  textos?: { titulo?: string; subtitulo?: string; cta?: string };
};

export type MontarPlanResult = {
  analisis: string;
  duracionEstimadaSec: number;
  estructura: MontarPlanFase[];
  preguntas: MontarPlanPregunta[];
  recomendaciones: string[];
  listoParaMontar: boolean;
};

export type MontarConversacionMsg = { role: "user" | "assistant"; content: string };

const MEDIA_TYPES = new Set(["video", "audio", "imageoverlay"]);

/**
 * Valida y normaliza un transform generado por la IA.
 * Rechaza valores en píxeles (w/h > 100) y campos faltantes.
 * Devuelve null para que el caller use withDefaultTransform.
 */
function normalizeAiTransform(
  raw: Record<string, unknown>,
  type: ClipType,
): ClipTransform | null {
  const x = Number(raw.x);
  const y = Number(raw.y);
  const w = Number(raw.w);
  const h = Number(raw.h);
  // Si alguno es NaN o w/h están en px (> 100) → usar defaults
  if (!isFinite(x) || !isFinite(y) || !isFinite(w) || !isFinite(h)) return null;
  if (w > 100 || h > 100 || w < 1 || h < 1) return null;
  if (x < 0 || x > 100 || y < 0 || y > 100) return null;

  const def = DEFAULT_TRANSFORMS[type] ?? DEFAULT_TRANSFORM;
  return {
    x,
    y,
    w,
    h,
    rotation: isFinite(Number(raw.rotation)) ? Number(raw.rotation) : def.rotation,
    opacity: isFinite(Number(raw.opacity)) ? Math.min(1, Math.max(0, Number(raw.opacity))) : def.opacity,
    lockAspect: raw.lockAspect != null ? Boolean(raw.lockAspect) : def.lockAspect,
  };
}

function parseAssetUrl(url: string): { type: "video" | "image" | "audio"; filename: string } | null {
  const decoded = decodeURIComponent(url);
  const m = decoded.match(/\/(?:user-assets|project-assets\/[^/]+)\/(videos|images|audio)\/([^/?#]+)/i);
  if (!m) return null;
  const folder = m[1]!;
  const type = folder === "videos" ? "video" : folder === "images" ? "image" : "audio";
  return { type, filename: m[2]! };
}

function resolveAssetPath(
  url: string,
  resolveFile: (type: "video" | "image" | "audio", filename: string) => string | null,
): string | null {
  const parsed = parseAssetUrl(url);
  if (!parsed) return null;
  return resolveFile(parsed.type, parsed.filename);
}

export async function enrichMontarAssets(
  assets: MontarAssetInput[],
  resolveFile: (type: "video" | "image" | "audio", filename: string) => string | null,
): Promise<MontarAssetDoc[]> {
  const docs: MontarAssetDoc[] = [];
  for (let i = 0; i < assets.length; i++) {
    const a = assets[i]!;
    const role = a.role ?? "timeline";
    const id = `a${i + 1}`;
    let durationSec = a.durationSec ?? 0;
    if (!durationSec || durationSec <= 0) {
      const filePath = resolveAssetPath(a.url, resolveFile);
      if (filePath && (a.type === "video" || a.type === "audio")) {
        durationSec = probeMediaDurationSec(filePath) ?? (a.type === "video" ? 10 : 30);
      } else if (a.type === "image") {
        durationSec = 5;
      } else {
        durationSec = 10;
      }
    }

    let analisisVisual: string | undefined;
    if (role === "referencia" && (a.type === "image" || a.type === "video")) {
      const filePath = resolveAssetPath(a.url, resolveFile);
      if (filePath) {
        try {
          analisisVisual = await analyzeVisualReference(
            filePath,
            a.prompt,
            a.type === "video" ? "video" : "image",
          );
        } catch (err) {
          console.warn("[montar] vision skip", a.name, err);
        }
      }
    }

    docs.push({
      id,
      type: a.type,
      name: a.name,
      prompt: a.prompt,
      durationSec,
      role,
      analisisVisual,
    });
  }
  return docs;
}

export async function transcribeMontarVideos(
  assetDocs: MontarAssetDoc[],
  assets: MontarAssetInput[],
  resolveFile: (type: "video" | "image" | "audio", filename: string) => string | null,
  maxVideos = 3,
): Promise<MontarAssetDoc[]> {
  const out = [...assetDocs];
  let count = 0;
  for (let i = 0; i < assets.length; i++) {
    if (assets[i]!.type !== "video") continue;
    if ((assets[i]!.role ?? "timeline") === "referencia") continue;
    if (count >= maxVideos) break;
    const filePath = resolveAssetPath(assets[i]!.url, resolveFile);
    if (!filePath) continue;
    try {
      const tx = await transcribeLocal(filePath);
      out[i] = {
        ...out[i]!,
        transcripcion: tx.texto,
        segmentos: tx.segmentos,
        durationSec: tx.duracion || out[i]!.durationSec,
      };
      count++;
    } catch (err) {
      console.warn("[montar] transcribe skip", assets[i]!.name, err);
    }
  }
  return out;
}

export async function planificarMontaje(opts: {
  brief: string;
  assets: MontarAssetInput[];
  resolveFile: (type: "video" | "image" | "audio", filename: string) => string | null;
  transcribir?: boolean;
  conversacion?: MontarConversacionMsg[];
}): Promise<MontarPlanResult> {
  if (!opts.brief?.trim()) throw new Error("Indica un brief del vídeo");
  if (!opts.assets.length) throw new Error("Añade al menos un archivo");

  let assetDocs = await enrichMontarAssets(opts.assets, opts.resolveFile);
  if (opts.transcribir) {
    assetDocs = await transcribeMontarVideos(assetDocs, opts.assets, opts.resolveFile);
  }

  const duracionObjetivo = assetDocs
    .filter(a => a.role !== "referencia" && a.type === "video")
    .reduce((sum, a) => sum + a.durationSec, 0) || 60;

  const prompt = buildMontarPlanificarPrompt({
    brief: opts.brief,
    assets: assetDocs,
    duracionObjetivoSec: duracionObjetivo,
    conversacion: opts.conversacion,
  });

  const parsed = await generateTextWithRetry<{
    analisis?: string;
    duracionEstimadaSec?: number;
    estructura?: MontarPlanFase[];
    preguntas?: MontarPlanPregunta[];
    recomendaciones?: string[];
    listoParaMontar?: boolean;
  }>(prompt, { maxTokens: 6000, task: "montaje" }, "estructura");

  return {
    analisis: parsed.analisis ?? "Plan editorial generado",
    duracionEstimadaSec: Number(parsed.duracionEstimadaSec) || duracionObjetivo,
    estructura: parsed.estructura ?? [],
    preguntas: parsed.preguntas ?? [],
    recomendaciones: parsed.recomendaciones ?? [],
    listoParaMontar: parsed.listoParaMontar !== false && !(parsed.preguntas?.some(p => p.requerida)),
  };
}

async function generateTextWithRetry<T>(
  prompt: string,
  opts: Parameters<typeof generateText>[1],
  expectKey?: string,
): Promise<T> {
  return generateJson<T>(prompt, { ...opts, expectKey });
}

export async function generateMontarProyecto(opts: {
  brief: string;
  assets: MontarAssetInput[];
  resolveFile: (type: "video" | "image" | "audio", filename: string) => string | null;
  captions?: "none" | "lowerthird" | "overlay";
  transcribir?: boolean;
  incluirGraficos?: boolean;
  analizarReferencias?: boolean;
  bookmarks?: { frame: number; label?: string }[];
  plan?: MontarPlanResult;
  conversacion?: MontarConversacionMsg[];
  refinar?: string;
  /** Resolución real del proyecto — la IA compone para este lienzo. */
  formato?: { width: number; height: number };
}): Promise<MontarProyectoResult> {
  if (!opts.brief?.trim()) throw new Error("Indica un brief del vídeo");
  if (!opts.assets.length) throw new Error("Añade al menos un archivo");

  const timelineCount = opts.assets.filter(a => (a.role ?? "timeline") === "timeline").length;
  if (timelineCount === 0) {
    throw new Error("Necesitas al menos un archivo de timeline (no solo referencias)");
  }

  let assetDocs = await enrichMontarAssets(opts.assets, opts.resolveFile);

  if (opts.transcribir || (opts.captions && opts.captions !== "none")) {
    assetDocs = await transcribeMontarVideos(assetDocs, opts.assets, opts.resolveFile);
  }

  const referenciaIds = new Set(
    assetDocs.filter(a => a.role === "referencia").map(a => a.id),
  );
  const refsAnalizadas = assetDocs.filter(a => a.role === "referencia" && a.analisisVisual).length;

  const duracionObjetivo = assetDocs
    .filter(a => a.role !== "referencia" && a.type === "video")
    .reduce((sum, a) => sum + a.durationSec, 0) || 60;

  const prompt = buildMontarProyectoPrompt({
    brief: opts.brief,
    assets: assetDocs,
    duracionObjetivoSec: duracionObjetivo,
    formato: opts.formato,
    captions: opts.captions ?? "none",
    incluirGraficos: opts.incluirGraficos ?? true,
    bookmarks: opts.bookmarks,
    plan: opts.plan,
    conversacion: opts.conversacion,
    refinar: opts.refinar,
  });

  const parsed = await generateTextWithRetry<{
    resumen?: string;
    cambios?: string[];
    clips?: unknown[];
    textos?: { titulo?: string; subtitulo?: string; cta?: string };
  }>(prompt, { maxTokens: 12000, task: "montaje" }, "clips");


  const assetById = new Map(assetDocs.map(a => [a.id, a]));
  const assetByUrl = new Map(
    opts.assets
      .map((a, i) => ({ id: `a${i + 1}`, input: a }))
      .filter(({ input }) => (input.role ?? "timeline") === "timeline")
      .map(({ id, input }) => [id, input]),
  );
  const allowedGraphics = new Set<string>([...AI_BLOCK_TYPES, "intro", "outro"]);

  const clips: MontarClipResult[] = [];

  for (const item of parsed.clips ?? []) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const type = String(row.type ?? "");
    const startSec = Math.max(0, Number(row.startSec) || 0);
    const durationSec = Math.max(MIN_CLIP_DURATION_SEC, Number(row.durationSec) || 3);
    const track = Number(row.track) || 0;
    const assetRef = typeof row.assetRef === "string" ? row.assetRef : null;
    const trimStartSec = Math.max(0, Number(row.trimStartSec) || 0);

    if (assetRef && referenciaIds.has(assetRef)) continue;

    if (assetRef && (type === "video" || type === "audio" || type === "imageoverlay")) {
      const doc = assetById.get(assetRef);
      const input = assetByUrl.get(assetRef);
      if (!input?.url) continue;

      const props: Record<string, unknown> = {
        ...(row.props && typeof row.props === "object" ? row.props as object : {}),
        src: input.url,
      };
      if (type === "video") {
        props.serverSrc = input.url;
        props.startAt = trimStartSec;
        if (props.volume === undefined) props.volume = 1;
      }
      if (type === "audio") {
        props.startAt = trimStartSec;
        if (props.volume === undefined) props.volume = 0.25;
      }

      clips.push({
        type: type as ClipType,
        track,
        startSec,
        durationSec,
        props,
        transform: row.transform && typeof row.transform === "object"
          ? (normalizeAiTransform(row.transform as Record<string, unknown>, type as ClipType)
              ?? (type === "imageoverlay"
                ? { x: 90, y: 10, w: 14, h: 10, rotation: 0, opacity: 1, lockAspect: true }
                : undefined))
          : type === "imageoverlay"
            ? { x: 90, y: 10, w: 14, h: 10, rotation: 0, opacity: 1, lockAspect: true }
            : undefined,
        summary: doc ? `${doc.name}: ${doc.prompt.slice(0, 40)}` : type,
        assetName: doc?.name,
      });
      continue;
    }

    if (!allowedGraphics.has(type) && !MEDIA_TYPES.has(type)) continue;

    const rawProps = row.props && typeof row.props === "object" && !Array.isArray(row.props)
      ? row.props as Record<string, unknown>
      : {};
    // Freeblock del montaje → misma red de seguridad de CSS que la generación de elementos.
    const props = type === "freeblock" && typeof rawProps.css === "string" && rawProps.css.trim()
      ? { ...rawProps, css: professionalizeFreeblockCss(rawProps.css) }
      : rawProps;

    const coerced = withAiLayers(coerceDataProps(type, props), row.layers, Math.round(durationSec * FPS), FPS);
    clips.push({
      type: type as ClipType,
      track,
      startSec,
      durationSec,
      props: coerced,
      transform: row.transform && typeof row.transform === "object"
        ? (normalizeAiTransform(row.transform as Record<string, unknown>, type as ClipType) ?? undefined)
        : undefined,
      animations: row.animations,
      summary: blockSummary(type as ClipType, coerced),
    });
  }

  if (clips.length === 0) {
    throw new Error("La IA no devolvió clips válidos para el montaje");
  }

  const normalized = normalizeMontarClips(clips, {
    captions: opts.captions ?? "none",
    assetDocs,
    addIntroOutro: opts.incluirGraficos !== false,
    textos: parsed.textos,
  });

  const duracionTotalSec = normalized.reduce(
    (max, c) => Math.max(max, c.startSec + c.durationSec),
    0,
  );

  const cambios = [...(parsed.cambios ?? [])];
  if (refsAnalizadas > 0) {
    cambios.unshift(`${refsAnalizadas} referencia(s) visual(es) analizadas con IA`);
  }
  cambios.push("Timeline ordenada y sincronizada automáticamente");

  return {
    resumen: parsed.resumen ?? "Montaje generado por IA",
    cambios,
    clips: normalized,
    duracionTotalSec,
    referenciasAnalizadas: refsAnalizadas,
    textos: parsed.textos,
  };
}

/** Texto de estilo agregado desde referencias para otros endpoints */
export function buildEstiloFromReferencias(docs: MontarAssetDoc[]): string {
  const lines = docs
    .filter(a => a.analisisVisual)
    .map(a => `- ${a.name}: ${a.analisisVisual}`);
  return lines.length ? `\nESTILO VISUAL DE REFERENCIAS:\n${lines.join("\n")}\n` : "";
}

export async function analyzeReferenciasStyle(
  referencias: MontarAssetInput[],
  resolveFile: (type: "video" | "image" | "audio", filename: string) => string | null,
): Promise<string> {
  if (!referencias.length) return "";
  const docs = await enrichMontarAssets(
    referencias.map(r => ({ ...r, role: "referencia" as const })),
    resolveFile,
  );
  return buildEstiloFromReferencias(docs);
}
