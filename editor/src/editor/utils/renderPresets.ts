export type RenderPreset = {
  id: string;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  aspect: string;
};

export const RENDER_PRESETS: RenderPreset[] = [
  { id: "1080p", label: "1080p horizontal", shortLabel: "1080p", width: 1920, height: 1080, aspect: "16:9" },
  { id: "720p", label: "720p", shortLabel: "720p", width: 1280, height: 720, aspect: "16:9" },
  { id: "4k", label: "4K UHD", shortLabel: "4K", width: 3840, height: 2160, aspect: "16:9" },
  { id: "vertical", label: "Vertical 9:16", shortLabel: "Vertical", width: 1080, height: 1920, aspect: "9:16" },
  { id: "square", label: "Cuadrado 1:1", shortLabel: "Cuadrado", width: 1080, height: 1080, aspect: "1:1" },
  { id: "instagram", label: "Instagram 4:5", shortLabel: "4:5", width: 1080, height: 1350, aspect: "4:5" },
];

export const DEFAULT_RENDER_PRESET_ID = "1080p";

const EVEN = 2;
export const MIN_RENDER_DIM = 320;
export const MAX_RENDER_DIM = 7680;

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function formatAspectRatio(width: number, height: number): string {
  const d = gcd(width, height);
  return `${width / d}:${height / d}`;
}

export function isCustomPresetId(id: string): boolean {
  return id.startsWith("custom:");
}

export function encodeCustomPreset(width: number, height: number): string {
  return `custom:${width}x${height}`;
}

export function parseCustomPreset(id: string): { width: number; height: number } | null {
  const match = id.match(/^custom:(\d+)x(\d+)$/);
  if (!match) return null;
  return { width: Number(match[1]), height: Number(match[2]) };
}

export function resolveRenderPreset(id: string): RenderPreset {
  const preset = RENDER_PRESETS.find(p => p.id === id);
  if (preset) return preset;

  const custom = parseCustomPreset(id);
  if (custom) {
    const { width, height } = custom;
    return {
      id,
      label: `${width}×${height}`,
      shortLabel: "Personalizado",
      width,
      height,
      aspect: formatAspectRatio(width, height),
    };
  }

  return RENDER_PRESETS[0];
}

export function normalizeRenderDimension(value: number): number {
  const clamped = Math.min(MAX_RENDER_DIM, Math.max(MIN_RENDER_DIM, Math.round(value)));
  return clamped % EVEN === 0 ? clamped : clamped - 1;
}

export function validateCustomDimensions(width: number, height: number): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height)) {
    return "Introduce valores numéricos válidos.";
  }
  if (width < MIN_RENDER_DIM || height < MIN_RENDER_DIM) {
    return `Mínimo ${MIN_RENDER_DIM}px por lado.`;
  }
  if (width > MAX_RENDER_DIM || height > MAX_RENDER_DIM) {
    return `Máximo ${MAX_RENDER_DIM}px por lado.`;
  }
  return null;
}
