/**
 * Zoom y punch-in sobre un clip de vídeo: tramos en los que la imagen se
 * acerca a un punto. Cada tramo es un dato sencillo (inicio, fin, escala, foco,
 * transición) que la IA escribe con `setVideoZoom` y el usuario edita en el
 * inspector. Frames locales al clip.
 */
import { Easing } from "remotion";

export type VideoZoom = {
  start: number;
  end: number;
  /** 1 = sin zoom; 1.15 es un punch-in habitual. */
  scale: number;
  /** Punto hacia el que se acerca, en % de la imagen (50/50 = centro; la cara suele estar hacia y=35). */
  x: number;
  y: number;
  /** Frames de transición al entrar y al salir. 0 = por corte (salto seco, como un cambio de plano). */
  ramp: number;
};

export const MAX_ZOOMS = 60;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const SNAP = Easing.bezier(0.16, 1, 0.3, 1);

export function readZooms(raw: unknown): VideoZoom[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((z): z is VideoZoom =>
    Boolean(z) && typeof z === "object" && [z.start, z.end, z.scale, z.x, z.y, z.ramp].every(Number.isFinite) && z.end > z.start);
}

/** Estado del zoom en un frame local del clip. */
export function zoomAt(zooms: VideoZoom[], frame: number): { scale: number; x: number; y: number } {
  let active: VideoZoom | undefined;
  for (const z of zooms) if (frame >= z.start && frame < z.end && (!active || z.start >= active.start)) active = z;
  if (!active) return { scale: 1, x: 50, y: 50 };
  const ramp = Math.min(active.ramp, (active.end - active.start) / 2);
  const p = ramp > 0 ? SNAP(clamp(Math.min(frame - active.start, active.end - frame) / ramp, 0, 1)) : 1;
  return { scale: 1 + (active.scale - 1) * p, x: active.x, y: active.y };
}

/** Desplaza los tramos (al partir o recortar el clip) y descarta los que quedan fuera. */
export function shiftZooms(zooms: VideoZoom[], deltaFrames: number, durationFrames?: number): VideoZoom[] {
  return zooms
    .map(z => ({ ...z, start: z.start + deltaFrames, end: z.end + deltaFrames }))
    .filter(z => z.end > 0 && (durationFrames == null || z.start < durationFrames))
    .map(z => ({ ...z, start: Math.max(0, z.start), ...(durationFrames != null ? { end: Math.min(durationFrames, z.end) } : {}) }));
}

/**
 * Tramos a partir de lo que escribe la IA: tiempos en segundos del clip,
 * `style` "corte" (por defecto: salto seco) o "suave" (transición de ~6 frames).
 */
export function normalizeZooms(raw: unknown, durationFrames: number, fps: number): VideoZoom[] {
  if (!Array.isArray(raw)) return [];
  const out: VideoZoom[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const z = item as Record<string, unknown>;
    const at = Number(z.atSec ?? z.startSec);
    if (!Number.isFinite(at)) continue;
    const start = clamp(Math.round(at * fps), 0, Math.max(0, durationFrames - 2));
    const length = Number.isFinite(Number(z.durationSec)) ? Math.round(Number(z.durationSec) * fps) : durationFrames - start;
    const end = clamp(start + Math.max(2, length), start + 2, durationFrames);
    const ramp = Number.isFinite(Number(z.rampSec)) ? Math.round(Number(z.rampSec) * fps) : z.style === "suave" ? 6 : 0;
    out.push({
      start, end,
      scale: clamp(Number(z.scale) || 1.15, 1, 3),
      x: clamp(Number.isFinite(Number(z.x)) ? Number(z.x) : 50, 0, 100),
      y: clamp(Number.isFinite(Number(z.y)) ? Number(z.y) : 40, 0, 100),
      ramp: clamp(ramp, 0, 60),
    });
  }
  return out.sort((a, b) => a.start - b.start).slice(0, MAX_ZOOMS);
}
