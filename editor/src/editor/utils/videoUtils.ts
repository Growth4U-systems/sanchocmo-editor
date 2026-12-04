import type { Clip } from "../../compositions/DynamicSequence";
import { FPS } from "./constants";

// ─── Duración de un archivo de vídeo local ────────────────────────────────────
export function getVideoDurationFromFile(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(video.duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("No se pudo leer el vídeo"));
    };
    video.src = url;
  });
}

// ─── Duración de un vídeo remoto (URL http://) ────────────────────────────────
export function getVideoDurationFromUrl(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => resolve(video.duration);
    video.onerror = () => reject(new Error("No se pudo leer el vídeo"));
    video.src = url;
  });
}

// ─── Ajusta la duración del watermark si comparte startFrame con el vídeo ─────
export function syncClipsWithVideoDuration(clips: Clip[], videoClip: Clip): Clip[] {
  return clips.map(c => {
    if (c.id === videoClip.id) return videoClip;
    if (c.type === "watermark" && c.startFrame === videoClip.startFrame) {
      return { ...c, durationFrames: videoClip.durationFrames };
    }
    return c;
  });
}

// ─── Desplaza clips posteriores al vídeo según el cambio de duración ───────────
export function reflowAfterVideoChange(
  clips: Clip[], prevVideo: Clip | null, newVideo: Clip,
): Clip[] {
  let result = clips.map(c => (c.id === newVideo.id ? newVideo : c));
  result = syncClipsWithVideoDuration(result, newVideo);
  if (!prevVideo) return result;

  const oldEnd = prevVideo.startFrame + prevVideo.durationFrames;
  const newEnd = newVideo.startFrame + newVideo.durationFrames;
  const delta = newEnd - oldEnd;
  if (delta === 0) return result;

  return result.map(c => {
    if (c.id === newVideo.id) return c;
    if (c.startFrame >= oldEnd) return { ...c, startFrame: c.startFrame + delta };
    return c;
  });
}

// ─── Inserta o reemplaza el vídeo principal y reajusta el resto de clips ───────
export function upsertMainVideo(clips: Clip[], videoClip: Clip): Clip[] {
  const existing = clips.find(c => c.type === "video" && c.track === videoClip.track);
  if (existing) {
    const updated: Clip = {
      ...existing,
      props: { ...existing.props, ...videoClip.props },
      durationFrames: videoClip.durationFrames,
    };
    return reflowAfterVideoChange(
      clips.map(c => (c.id === existing.id ? updated : c)),
      { ...existing },
      updated,
    );
  }
  return syncClipsWithVideoDuration([...clips, videoClip], videoClip);
}

// ─── Convierte segundos a frames (al frame más cercano) ───────────────────────
export const secToFrames = (sec: number): number => Math.round(sec * FPS);

// ─── Detecta blobs efímeros en clips de vídeo que aún no se subieron ──────────
// ─── Detecta blobs efímeros en clips de vídeo que aún no se subieron ──────────
export function clipsHaveEphemeralBlobs(clips: Clip[]): boolean {
  return clips.some(c => {
    const src = c.props?.src as string | undefined;
    const serverSrc = c.props?.serverSrc as string | undefined;
    return Boolean(src?.startsWith("blob:") && !serverSrc);
  });
}

export function getAudioDurationFromUrl(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const audio = document.createElement("audio");
    audio.preload = "metadata";
    audio.onloadedmetadata = () => resolve(audio.duration);
    audio.onerror = () => reject(new Error("No se pudo leer el audio"));
    audio.src = url;
  });
}

// ─── Fin del timeline según clips ─────────────────────────────────────────────
export function projectEndFrame(clips: Clip[]): number {
  return clips.reduce((max, c) => Math.max(max, c.startFrame + c.durationFrames), 90);
}
