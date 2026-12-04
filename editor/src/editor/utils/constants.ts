// ─── Constantes del editor ─────────────────────────────────────────────────────
export const FPS = 30;
export const MIN_CLIP_FRAMES = FPS;
export const STORAGE_KEY = "aieditor-projects";
export const LABEL_W = 72;
export const AUTOSAVE_INTERVAL_MS = 30_000;

// ─── Helpers básicos ──────────────────────────────────────────────────────────
// Generador de IDs únicos. Usa Math.random a propósito — sólo se invoca en
// eventos de UI (creación de clips, modales, etc.), nunca dentro de un render.
// eslint-disable-next-line @remotion/deterministic-randomness
export const uid = (): string => Math.random().toString(36).slice(2, 9);

export const calcTotal = (clips: { startFrame: number; durationFrames: number }[]): number =>
  Math.max(30, ...clips.map(c => c.startFrame + c.durationFrames));

export const fmtTime = (frames: number): string => {
  const s = frames / FPS;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const f = frames % FPS;
  return `${m}:${String(sec).padStart(2, "0")}.${String(f).padStart(2, "0")}`;
};

// ─── Helpers de tracks (nombres por defecto) ──────────────────────────────────
export const DEFAULT_TRACK_NAMES: Record<number, string> = {
  0: "Vídeo", 1: "Marca", 2: "Gráfico 1", 3: "Gráfico 2", 4: "Gráfico 3", 5: "Gráfico 4",
};

export function getTrackNames(
  clips: { track: number }[],
): Record<number, string> {
  const max = Math.max(2, ...clips.map(c => c.track));
  const names: Record<number, string> = { 0: "Vídeo", 1: "Marca" };
  for (let i = 2; i <= max; i++) names[i] = `Gráfico ${i - 1}`;
  return names;
}

export function parseTrackNames(raw?: Record<string, string>): Record<number, string> {
  const out: Record<number, string> = { ...DEFAULT_TRACK_NAMES };
  if (!raw) return out;
  for (const [k, v] of Object.entries(raw)) {
    const n = Number(k);
    if (Number.isFinite(n) && typeof v === "string") out[n] = v;
  }
  return out;
}

export function trackNamesToRecord(names: Record<number, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(names)) out[String(k)] = v;
  return out;
}

// ─── Detección de plataforma ──────────────────────────────────────────────────
export const IS_MAC =
  typeof navigator !== "undefined" && /Mac|iPhone|iPod|iPad/i.test(navigator.userAgent);

/** Adapta la etiqueta de atajo a ⌘ en macOS o Ctrl en el resto */
export function modShortcut(label: string): string {
  if (!IS_MAC) return label;
  return label
    .replace(/Ctrl\+Shift\+/g, "⌘⇧")
    .replace(/Ctrl\+/g, "⌘");
}
