import type { ClipType } from "../src/compositions/DynamicSequence.js";
import type { MontarAssetDoc } from "../src/registry/aiPrompts.js";
import { blockSummary } from "../src/registry/index.js";

export type NormalizableClip = {
  type: ClipType;
  track: number;
  startSec: number;
  durationSec: number;
  props: Record<string, unknown>;
  transform?: Record<string, unknown>;
  summary: string;
  assetName?: string;
};

const BRAND_TYPES = new Set<ClipType>(["intro", "outro", "watermark"]);
const CAPTION_TYPES = new Set<ClipType>(["lowerthird", "overlay"]);
const GRAPHIC_TYPES = new Set<ClipType>([
  "text", "lowerthird", "overlay", "typewriter", "textbox", "quote", "alert",
  "shape", "sticker", "statbar", "countup", "countdown", "cta", "badge",
  "compare", "pricing", "iconrow", "profile", "barchart", "milestones",
  "modulecard", "colorbg", "bulletlist", "steps", "custom", "freeblock",
  "imageoverlay",
  "linechart", "piechart", "donutchart", "areachart", "circularprogress", "progressbars",
  "noisefx", "filmburn", "vignette", "spotlight", "starfield",
  "poptext", "bouncetext", "glitchtext", "texthighlight", "logoreveal", "chaptertitle",
]);

/** Prioridad de orden en track 0 según el prompt del usuario */
function assetOrderScore(prompt: string, index: number): number {
  const p = prompt.toLowerCase();
  if (/\bintro\b/.test(p)) return 0;
  if (/\b(principal|main|contenido|habla|presentaci[oó]n)\b/.test(p)) return 10 + index;
  if (/\b(b-?roll|secundario|inserto|detalle)\b/.test(p)) return 50 + index;
  if (/\b(outro|cierre|final|despedida)\b/.test(p)) return 900 + index;
  if (/\b(logo|watermark|marca)\b/.test(p)) return 950 + index;
  if (/\b(m[uú]sica|audio|fondo|soundtrack)\b/.test(p)) return 1000;
  return 20 + index;
}

function defaultTrackForType(type: ClipType): number {
  if (type === "video") return 0;
  if (BRAND_TYPES.has(type)) return 1;
  if (type === "audio") return 5;
  if (CAPTION_TYPES.has(type)) return 3;
  if (GRAPHIC_TYPES.has(type)) return 2;
  return 2;
}

function clipKind(type: ClipType): "video" | "brand" | "audio" | "caption" | "graphic" | "other" {
  if (type === "video") return "video";
  if (BRAND_TYPES.has(type)) return "brand";
  if (type === "audio") return "audio";
  if (CAPTION_TYPES.has(type)) return "caption";
  if (GRAPHIC_TYPES.has(type)) return "graphic";
  return "other";
}

/** Empaqueta vídeos en secuencia sin solaparse en track 0 */
function packVideoClips(
  videos: NormalizableClip[],
  assetDocs: MontarAssetDoc[],
): NormalizableClip[] {
  if (!videos.length) return [];

  const docByName = new Map(assetDocs.map(d => [d.name, d]));

  const scored = videos.map((clip, i) => {
    const doc = clip.assetName ? docByName.get(clip.assetName) : undefined;
    const prompt = doc?.prompt ?? clip.summary ?? "";
    const docIndex = doc ? assetDocs.indexOf(doc) : i;
    return {
      clip,
      score: assetOrderScore(prompt, docIndex),
      llmStart: clip.startSec,
      assetId: doc?.id,
      maxDuration: doc?.durationSec,
    };
  });

  scored.sort((a, b) => a.score - b.score || a.llmStart - b.llmStart);

  let cursor = 0;
  return scored.map(({ clip, maxDuration }) => {
    const duration = Math.max(1, Math.min(
      clip.durationSec,
      maxDuration && maxDuration > 0 ? maxDuration : clip.durationSec,
    ));
    const packed: NormalizableClip = {
      ...clip,
      track: 0,
      startSec: cursor,
      durationSec: duration,
    };
    cursor += duration;
    return packed;
  });
}

/** Ajusta gráficos para que caigan dentro de la duración total y no se solapen en exceso */
function normalizeGraphics(
  graphics: NormalizableClip[],
  totalSec: number,
): NormalizableClip[] {
  const sorted = [...graphics].sort((a, b) => a.startSec - b.startSec || a.durationSec - b.durationSec);
  const lanes: { end: number }[] = [{ end: 0 }, { end: 0 }];
  const out: NormalizableClip[] = [];

  for (const clip of sorted) {
    let start = Math.max(0, Math.min(clip.startSec, Math.max(0, totalSec - 1)));
    let duration = Math.max(1, Math.min(clip.durationSec, totalSec - start));
    if (start + duration > totalSec) {
      duration = Math.max(1, totalSec - start);
    }

    // Evita solapes fuertes en el mismo track asignando carriles 2/3
    let track = 2;
    for (let li = 0; li < lanes.length; li++) {
      if (start >= lanes[li]!.end - 0.25) {
        track = 2 + li;
        lanes[li] = { end: start + duration };
        break;
      }
    }
    if (track === 2 && start < lanes[0]!.end - 0.25 && start < lanes[1]!.end - 0.25) {
      // Ambos carriles ocupados — desplaza ligeramente
      start = Math.max(start, Math.min(lanes[0]!.end, lanes[1]!.end));
      if (start + duration > totalSec) start = Math.max(0, totalSec - duration);
      lanes[0] = { end: start + duration };
    }

    out.push({ ...clip, track, startSec: start, durationSec: duration });
  }

  return out;
}

/** Genera captions desde segmentos de transcripción si el LLM no los incluyó */
export function buildCaptionsFromSegments(
  segmentos: { inicio: number; fin: number; texto: string }[],
  style: "lowerthird" | "overlay",
  totalSec: number,
): NormalizableClip[] {
  const clips: NormalizableClip[] = [];
  for (const seg of segmentos) {
    const text = seg.texto.trim();
    if (!text) continue;
    const start = Math.max(0, seg.inicio);
    const duration = Math.max(1, Math.min(seg.fin - seg.inicio, totalSec - start));
    if (duration <= 0) continue;

    if (style === "lowerthird") {
      clips.push({
        type: "lowerthird",
        track: 3,
        startSec: start,
        durationSec: duration,
        props: { nombre: text, cargo: "", posicion: "bottom" },
        summary: text.slice(0, 40),
      });
    } else {
      clips.push({
        type: "overlay",
        track: 3,
        startSec: start,
        durationSec: duration,
        props: { texto: text, acento: "", posicion: "bottom" },
        summary: text.slice(0, 40),
      });
    }
  }
  return clips;
}

export type NormalizeMontarOpts = {
  captions?: "none" | "lowerthird" | "overlay";
  assetDocs?: MontarAssetDoc[];
  addIntroOutro?: boolean;
  textos?: { titulo?: string; subtitulo?: string; cta?: string };
};

/**
 * Post-procesa clips del LLM para una timeline coherente:
 * - Vídeos en track 0 secuenciales (sin solaparse)
 * - Marca en track 1, gráficos en 2+, captions en 3, audio en 5
 * - Captions desde transcripción si faltan
 * - Intro/outro opcionales
 */
export function normalizeMontarClips(
  rawClips: NormalizableClip[],
  opts: NormalizeMontarOpts = {},
): NormalizableClip[] {
  const assetDocs = opts.assetDocs ?? [];
  const byKind = {
    video: [] as NormalizableClip[],
    brand: [] as NormalizableClip[],
    audio: [] as NormalizableClip[],
    caption: [] as NormalizableClip[],
    graphic: [] as NormalizableClip[],
    other: [] as NormalizableClip[],
  };

  for (const clip of rawClips) {
    byKind[clipKind(clip.type)].push({
      ...clip,
      track: defaultTrackForType(clip.type),
    });
  }

  const videos = packVideoClips(byKind.video, assetDocs);
  const videoDuration = videos.reduce((max, c) => Math.max(max, c.startSec + c.durationSec), 0);

  // Audio de fondo: span completo del vídeo
  const audio = byKind.audio.map(a => ({
    ...a,
    track: 5,
    startSec: 0,
    durationSec: Math.max(a.durationSec, videoDuration || a.durationSec),
    props: {
      ...a.props,
      volume: a.props.volume ?? 0.25,
    },
  }));

  let brand = byKind.brand.map(b => ({ ...b, track: 1 }));
  let captions = byKind.caption.map(c => ({ ...c, track: 3 }));
  const graphics = normalizeGraphics(byKind.graphic, Math.max(videoDuration, 1));

  // Captions desde transcripción si no hay del LLM
  if (opts.captions && opts.captions !== "none" && captions.length === 0) {
    const allSegments = assetDocs
      .filter(a => a.segmentos?.length)
      .flatMap(a => a.segmentos ?? []);
    if (allSegments.length) {
      captions = buildCaptionsFromSegments(allSegments, opts.captions, videoDuration || 60);
    }
  }

  // Intro / outro automáticos si el brief lo pide y no existen
  if (opts.addIntroOutro) {
    const hasIntro = brand.some(b => b.type === "intro") || graphics.some(g => g.startSec < 1 && g.type === "text");
    const hasOutro = brand.some(b => b.type === "outro") || graphics.some(g =>
      g.type === "cta" && g.startSec > (videoDuration - 5),
    );

    if (!hasIntro && opts.textos?.titulo) {
      graphics.unshift({
        type: "text",
        track: 2,
        startSec: 0,
        durationSec: Math.min(3, videoDuration || 3),
        props: {
          titulo: opts.textos.titulo,
          subtitulo: opts.textos.subtitulo ?? "",
          estilo: "bold",
          tema: "dark",
        },
        summary: opts.textos.titulo,
      });
    }

    if (!hasOutro && videoDuration > 5) {
      graphics.push({
        type: "cta",
        track: 2,
        startSec: Math.max(0, videoDuration - 4),
        durationSec: 4,
        props: {
          titulo: opts.textos?.cta ?? "Sigue aprendiendo",
          subtitulo: "",
          estilo: "solid",
        },
        summary: opts.textos?.cta ?? "CTA cierre",
      });
    }
  }

  const totalSec = Math.max(
    videoDuration,
    ...graphics.map(g => g.startSec + g.durationSec),
    ...captions.map(c => c.startSec + c.durationSec),
    ...audio.map(a => a.startSec + a.durationSec),
    ...brand.map(b => b.startSec + b.durationSec),
    1,
  );

  // Clamp captions y brand al total
  captions = captions.map(c => ({
    ...c,
    startSec: Math.min(c.startSec, Math.max(0, totalSec - 1)),
    durationSec: Math.min(c.durationSec, totalSec - Math.min(c.startSec, totalSec - 1)),
  }));

  brand = brand.map(b => ({
    ...b,
    durationSec: Math.min(b.durationSec, totalSec),
  }));

  const merged = [
    ...videos,
    ...brand,
    ...graphics,
    ...captions,
    ...audio,
    ...byKind.other,
  ];

  return merged
    .sort((a, b) => a.track - b.track || a.startSec - b.startSec)
    .map(c => ({
      ...c,
      summary: c.summary || blockSummary(c.type, c.props),
    }));
}
