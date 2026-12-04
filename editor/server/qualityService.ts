import { renderStill, selectComposition, makeCancelSignal } from "@remotion/renderer";
import type { Clip } from "../src/compositions/DynamicSequence.js";
import { inspectTimeline } from "../src/registry/qualityChecks.js";
import { llmRequestContext } from "./llmRequestContext.js";
import { analyzeImageWithVision } from "./aiProvider.js";
import { lockKeyFor, tryAcquireScope, releaseScope } from "./scopedLock.js";
import { contactSheet } from "./ffmpegUtils.js";

/**
 * Elige frames dentro de los clips de interés (entrada ya animada, estado
 * legible, salida) en vez de inicio/medio/final de TODA la escena — si no,
 * un clip nuevo insertado a mitad de un timeline largo puede no observarse
 * nunca (T05 / hallazgo D08).
 */
export function pickFocusFrames(focusClips: { startFrame: number; durationFrames: number }[], total: number, maxFrames = 4): number[] {
  const ranges = focusClips
    .map(c => [c.startFrame, c.startFrame + c.durationFrames] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [s, e] of ranges) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  const frames = new Set<number>();
  for (const [s, e] of merged) {
    const dur = e - s;
    frames.add(Math.max(0, Math.min(s + 15, e - 1, total - 1)));
    frames.add(Math.max(0, Math.min(s + Math.floor(dur / 2), total - 1)));
    frames.add(Math.max(0, Math.min(e - 10, total - 1)));
  }
  return [...frames].slice(0, maxFrames);
}

/** Frames repartidos por toda la duración, evitando el primero y el último (suelen ser fundidos). */
export function spreadFrames(total: number, count: number): number[] {
  const n = Math.max(1, Math.min(count, total));
  return [...new Set(Array.from({ length: n }, (_, i) => Math.min(total - 1, Math.floor(((i + 0.5) / n) * total))))];
}

/**
 * Fotogramas concretos de una timeline, para que un agente externo (MCP) vea
 * lo que ha editado. Comparte candado por proyecto con `reviewRender`.
 */
export async function renderStills(serveUrl: string, inputProps: Record<string, unknown>, size: { width: number; height: number }, frames: number[], scope?: string, maxDim = 960) {
  const lockKey = lockKeyFor(scope);
  if (!tryAcquireScope(lockKey)) throw new Error("Ya se está comprobando otro render de este proyecto. Espera a que termine.");
  const { cancel, cancelSignal } = makeCancelSignal();
  const signal = llmRequestContext.getStore();
  signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 180_000);
  try {
    signal?.throwIfAborted();
    const metadata = await selectComposition({ serveUrl, id: "DynamicSequence", inputProps });
    const composition = { ...metadata, width: size.width, height: size.height };
    const total = composition.durationInFrames;
    const wanted = [...new Set(frames.map(f => Math.max(0, Math.min(total - 1, Math.round(f)))))].sort((a, b) => a - b);
    const out: { frame: number; image: string }[] = [];
    for (const frame of wanted) {
      signal?.throwIfAborted();
      const result = await renderStill({ serveUrl, composition, inputProps, frame, imageFormat: "jpeg", jpegQuality: 78,
        scale: Math.min(1, maxDim / Math.max(size.width, size.height)), cancelSignal });
      if (!result.buffer) throw new Error("No se obtuvo la muestra de render.");
      out.push({ frame, image: `data:image/jpeg;base64,${result.buffer.toString("base64")}` });
    }
    return { totalFrames: total, frames: out };
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", cancel); releaseScope(lockKey); }
}

/**
 * Crítica visual de varios fotogramas a la vez (tira en orden temporal): un solo
 * fotograma no deja ver si el texto se pisa a mitad de entrada o si la
 * composición cambia. Sin ffmpeg, se revisa el fotograma central como antes.
 */
async function assessFrames(frames: { frame: number; image: string }[]): Promise<string | undefined> {
  if (!frames.length) return undefined;
  const base64 = (f: { image: string }) => f.image.split(",")[1]!;
  const sheet = await contactSheet(frames.map(f => Buffer.from(base64(f), "base64")));
  const times = frames.map(f => `${(f.frame / 30).toFixed(1)} s`).join(", ");
  const prompt = sheet
    ? `Esta imagen une ${frames.length} fotogramas del mismo vídeo en orden temporal de izquierda a derecha (${times}). Revísalos como editor: texto cortado o desbordado, textos que se pisan, legibilidad y contraste, elementos demasiado pequeños, jerarquía y composición, y si algún fotograma intermedio queda descolocado. Di en qué fotograma está cada defecto. Distingue defectos visibles de preferencias estéticas. No inventes contenido fuera de la imagen. Máximo 180 palabras en español.`
    : "Revisa este frame de un editor. Indica desbordamientos, legibilidad y jerarquía. Distingue defectos visibles de preferencias estéticas. No inventes contenido fuera de la imagen. Máximo 150 palabras en español.";
  const image = sheet ? sheet.toString("base64") : base64(frames[Math.min(1, frames.length - 1)]!);
  return analyzeImageWithVision(image, "image/jpeg", prompt, { task: "vision" });
}

export async function reviewRender(serveUrl: string, inputProps: Record<string, unknown>, size: { width: number; height: number }, vision = false, focusClipIds?: string[], scope?: string) {
  const lockKey = lockKeyFor(scope);
  if (!tryAcquireScope(lockKey)) throw new Error("Ya se está comprobando otro render de este proyecto. Espera a que termine.");
  const clips = inputProps.clips as Clip[];
  const issues = inspectTimeline(clips);
  if (issues.some(i => i.level === "error")) { releaseScope(lockKey); return { issues, frames: [], rendered: false }; }
  const { cancel, cancelSignal } = makeCancelSignal();
  const signal = llmRequestContext.getStore();
  signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, 120_000);
  try {
    signal?.throwIfAborted();
    const metadata = await selectComposition({ serveUrl, id: "DynamicSequence", inputProps });
    const composition = { ...metadata, width: size.width, height: size.height };
    const total = composition.durationInFrames;
    const focusClips = focusClipIds?.length ? clips.filter(c => focusClipIds.includes(c.id)) : [];
    const sampleFrames = focusClips.length
      ? pickFocusFrames(focusClips, total)
      : [...new Set([Math.min(15, total - 1), Math.floor(total / 2), Math.max(0, total - 10)])];
    const frames: { frame: number; image: string }[] = [];
    for (const frame of sampleFrames) {
      signal?.throwIfAborted();
      const result = await renderStill({ serveUrl, composition, inputProps, frame, imageFormat: "jpeg", jpegQuality: 75,
        scale: Math.min(1, 960 / Math.max(size.width, size.height)), cancelSignal });
      if (!result.buffer) throw new Error("No se obtuvo la muestra de render.");
      frames.push({ frame, image: `data:image/jpeg;base64,${result.buffer.toString("base64")}` });
    }
    return { issues, frames, rendered: true, assessment: vision ? await assessFrames(frames) : undefined };
  } finally { clearTimeout(timer); signal?.removeEventListener("abort", cancel); releaseScope(lockKey); }
}
