import type { Clip } from "../../compositions/DynamicSequence";
import { FPS, MIN_CLIP_FRAMES, uid } from "./constants";
import { CLIP_META } from "../../registry/clipMeta";
import { withDefaultTransform } from "../../registry";
import { groupWords, type TimedWord } from "../../utils/wordTiming";
import { readTimedWords } from "../../components/motion/WordCaptions";

export type TranscribeSegment = { inicio: number; fin: number; texto: string };

/** "words" = un clip `wordcaptions` por tramo de vídeo, palabra a palabra. */
export type CaptionStyle = "lowerthird" | "overlay" | "words";

export function generateCaptionClips(
  segmentos: TranscribeSegment[],
  style: CaptionStyle,
  videoStartFrame: number,
  videoStartAtSec: number,
  track = 3,
  videoClipId?: string,
): Clip[] {
  const clips: Clip[] = [];

  if (style === "words") return clips;
  for (const seg of segmentos) {
    const text = seg.texto.trim();
    if (!text) continue;

    const relStart = seg.inicio - videoStartAtSec;
    const relEnd = seg.fin - videoStartAtSec;
    if (relEnd <= 0) continue;

    const startFrame = videoStartFrame + Math.max(0, Math.round(relStart * FPS));
    const durationFrames = Math.max(
      MIN_CLIP_FRAMES,
      Math.round((relEnd - Math.max(0, relStart)) * FPS),
    );
    // _captionOfClipId + _captionSourceStart/End (segundos del ARCHIVO fuente,
    // no de la timeline): permiten que resyncCaptions() recoloque el subtítulo
    // si el vídeo se mueve, recorta o cambia de velocidad después — si no, el
    // subtítulo se queda con los tiempos de cuando se generó y se desincroniza
    // en cuanto se edita el vídeo (T09, plan sección 8, ítem 5).
    const links = { _captionOfClipId: videoClipId, _captionSourceStart: seg.inicio, _captionSourceEnd: seg.fin };

    if (style === "lowerthird") {
      clips.push({
        id: uid(),
        type: "lowerthird",
        track,
        startFrame,
        durationFrames,
        props: { nombre: text, cargo: "", posicion: "bottom", _autoCaption: true, ...links },
      });
    } else {
      clips.push({
        id: uid(),
        type: "overlay",
        track,
        startFrame,
        durationFrames,
        props: { texto: text, acento: "", posicion: "bottom", _autoCaption: true, ...links },
      });
    }
  }

  return clips;
}

/**
 * Subtítulos palabra a palabra: un clip `wordcaptions` por cada clip de vídeo,
 * con las palabras que caen en el tramo del archivo que ese clip muestra. Así
 * siguen bien tras cortar silencios o partir el vídeo: cada trozo lleva las suyas.
 */
export function generateWordCaptionClips(
  videoClips: Clip[],
  words: TimedWord[],
  track = 3,
  styleProps: Record<string, unknown> = {},
): Clip[] {
  const out: Clip[] = [];
  for (const video of videoClips) {
    const startAt = Number(video.props.startAt) || 0;
    const rate = Math.min(4, Math.max(0.25, Number(video.props.playbackRate) || 1));
    const endAt = startAt + (video.durationFrames / FPS) * rate;
    // Una palabra pertenece al trozo donde está su mitad: no se repite en dos trozos contiguos.
    const own = words.filter(w => { const mid = (w.start + w.end) / 2; return mid >= startAt && mid < endAt; });
    if (!own.length) continue;
    const caption = withDefaultTransform({
      id: uid(),
      type: "wordcaptions",
      track,
      startFrame: video.startFrame,
      durationFrames: video.durationFrames,
      props: {
        ...CLIP_META.wordcaptions.defaultProps, ...styleProps, words: own,
        _autoCaption: true, _captionOfClipId: video.id,
        _captionSourceStart: own[0]!.start, _captionSourceEnd: Math.max(own[own.length - 1]!.end, own[0]!.start + 1),
      },
    });
    out.push(resyncCaptions([video, caption])[1]!);
  }
  return out;
}

/**
 * Reubica cada subtítulo vinculado (`_captionOfClipId`) según la posición,
 * recorte (`startAt`) y velocidad (`playbackRate`) ACTUALES de su clip de
 * vídeo — si no, mover/recortar/cambiar la velocidad del vídeo deja los
 * subtítulos con los tiempos de cuando se generaron. Si el vídeo vinculado
 * ya no existe, el subtítulo se conserva donde está: nunca se borra solo.
 *
 * Límite conocido: si el vídeo se PARTE (split), el subtítulo sigue
 * vinculado al id del trozo que lo conservó (normalmente el izquierdo); no
 * se revincula automáticamente al trozo derecho cuando el segmento de voz
 * cae ahí.
 */
export function resyncCaptions(clips: Clip[]): Clip[] {
  const byId = new Map(clips.map(c => [c.id, c]));
  let changed = false;
  const next = clips.map(c => {
    const videoId = c.props._captionOfClipId;
    if (typeof videoId !== "string") return c;
    const video = byId.get(videoId);
    if (!video) return c;
    const sourceStart = c.props._captionSourceStart;
    const sourceEnd = c.props._captionSourceEnd;
    if (typeof sourceStart !== "number" || typeof sourceEnd !== "number") return c;
    const startAt = Number(video.props.startAt) || 0;
    const rate = video.type === "video" ? Math.min(4, Math.max(0.25, Number(video.props.playbackRate) || 1)) : 1;
    if (c.type === "wordcaptions") {
      // Un solo clip cubre todo el tramo: se ciñe a lo que el vídeo muestra y
      // guarda a qué segundo del archivo corresponde su primer frame.
      const visibleStart = Math.max(sourceStart, startAt);
      const visibleEnd = Math.min(sourceEnd, startAt + (video.durationFrames / FPS) * rate);
      const start = Math.max(0, video.startFrame + Math.round((visibleStart - startAt) / rate * FPS));
      const duration = Math.max(MIN_CLIP_FRAMES, Math.round((visibleEnd - visibleStart) / rate * FPS));
      if (start === c.startFrame && duration === c.durationFrames && c.props._captionTimeOrigin === visibleStart && c.props._captionRate === rate) return c;
      changed = true;
      return { ...c, startFrame: start, durationFrames: duration, props: { ...c.props, _captionTimeOrigin: visibleStart, _captionRate: rate } };
    }
    const startFrame = Math.max(0, video.startFrame + Math.round((sourceStart - startAt) / rate * FPS));
    const endFrame = video.startFrame + Math.round((sourceEnd - startAt) / rate * FPS);
    const durationFrames = Math.max(MIN_CLIP_FRAMES, endFrame - startFrame);
    if (startFrame === c.startFrame && durationFrames === c.durationFrames) return c;
    changed = true;
    return { ...c, startFrame, durationFrames };
  });
  return changed ? next : clips;
}

export async function resolveVideoFileForTranscribe(
  videoFile: File | null,
  clipSrc?: string,
  serverSrc?: string,
): Promise<File | null> {
  if (videoFile) return videoFile;

  const candidates = [clipSrc, serverSrc].filter(
    (u): u is string => typeof u === "string" && u.length > 0,
  );

  for (const url of candidates) {
    if (resolveServerTranscribeUrl({ src: url })) continue;
    if (!url.startsWith("blob:") && !url.startsWith("http") && !url.startsWith("/")) continue;
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const blob = await res.blob();
      if (!blob.size) continue;
      const ext = blob.type.includes("webm") ? "webm" : blob.type.includes("quicktime") ? "mov" : "mp4";
      return new File([blob], `video.${ext}`, { type: blob.type || "video/mp4" });
    } catch {
      continue;
    }
  }
  return null;
}

/** Texto de un clip usado como subtítulo — solo lowerthird/overlay llevan texto de este tipo. */
function captionClipText(clip: Pick<Clip, "type" | "props">): string {
  if (clip.type === "lowerthird") return String(clip.props.nombre ?? "").trim();
  if (clip.type === "overlay") return String(clip.props.texto ?? "").trim();
  return "";
}

function pad(n: number, len = 2): string {
  return String(Math.max(0, Math.trunc(n))).padStart(len, "0");
}

function formatTimestamp(totalSeconds: number, msSep: "," | "."): string {
  const totalMs = Math.max(0, Math.round(totalSeconds * 1000));
  const h = Math.floor(totalMs / 3_600_000);
  const m = Math.floor((totalMs % 3_600_000) / 60_000);
  const s = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${pad(h)}:${pad(m)}:${pad(s)}${msSep}${pad(ms, 3)}`;
}

type CaptionExportEntry = { startSec: number; endSec: number; text: string };

/**
 * Subtítulos exportables — cualquier clip `lowerthird`/`overlay` con texto, en orden
 * temporal. No se restringe a los generados automáticamente (`_autoCaption`): los que
 * vienen de Montaje/Autopilot no llevan esa marca (`buildCaptionsFromSegments` en
 * `timelineNormalizer.ts` no la pone) y aun así son subtítulos reales (T09).
 */
function captionExportEntries(clips: Pick<Clip, "type" | "props" | "startFrame" | "durationFrames">[], fps: number): CaptionExportEntry[] {
  const phrases = clips
    .filter(c => c.type === "lowerthird" || c.type === "overlay")
    .map(c => ({ startSec: c.startFrame / fps, endSec: (c.startFrame + c.durationFrames) / fps, text: captionClipText(c) }));
  // Subtítulos por palabra: una entrada por grupo, con sus tiempos pasados del archivo a la timeline.
  const byWord = clips.filter(c => c.type === "wordcaptions").flatMap(c => {
    const origin = typeof c.props._captionTimeOrigin === "number" ? c.props._captionTimeOrigin : Number(c.props._captionSourceStart) || 0;
    const rate = typeof c.props._captionRate === "number" ? c.props._captionRate : 1;
    const clipStart = c.startFrame / fps;
    const clipEnd = (c.startFrame + c.durationFrames) / fps;
    const toTimeline = (sec: number) => Math.min(clipEnd, Math.max(clipStart, clipStart + (sec - origin) / rate));
    return groupWords(readTimedWords(c.props.words), { maxWords: Number(c.props.maxPalabras) || 3, maxChars: Number(c.props.maxCaracteres) || 18 })
      .map(g => ({ startSec: toTimeline(g.start), endSec: toTimeline(g.end), text: g.words.map(w => w.text).join(" ") }))
      .filter(e => e.endSec > e.startSec);
  });
  return [...phrases, ...byWord].filter(e => e.text).sort((a, b) => a.startSec - b.startSec);
}

/** Exporta los subtítulos de la escena a formato SRT (compatible con YouTube, VLC, etc.). */
export function clipsToSrt(clips: Pick<Clip, "type" | "props" | "startFrame" | "durationFrames">[], fps = FPS): string {
  return captionExportEntries(clips, fps)
    .map((e, i) => `${i + 1}\n${formatTimestamp(e.startSec, ",")} --> ${formatTimestamp(e.endSec, ",")}\n${e.text}\n`)
    .join("\n");
}

/** Exporta los subtítulos de la escena a formato WebVTT. */
export function clipsToVtt(clips: Pick<Clip, "type" | "props" | "startFrame" | "durationFrames">[], fps = FPS): string {
  const body = captionExportEntries(clips, fps)
    .map(e => `${formatTimestamp(e.startSec, ".")} --> ${formatTimestamp(e.endSec, ".")}\n${e.text}\n`)
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

/** URL que el servidor puede transcribir sin re-subir el archivo. */
export function resolveServerTranscribeUrl(props: Record<string, unknown>): string | null {
  const candidates = [props.serverSrc, props.src].filter(
    (u): u is string => typeof u === "string" && u.length > 0,
  );
  for (const raw of candidates) {
    if (raw.startsWith("blob:")) continue;
    let pathname = raw;
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      try {
        pathname = new URL(raw).pathname;
      } catch {
        continue;
      }
    }
    if (pathname.includes("/uploads/") || pathname.includes("/user-assets/videos/")) {
      return raw.startsWith("http") ? raw : pathname.startsWith("/") ? pathname : `/${pathname}`;
    }
  }
  return null;
}
