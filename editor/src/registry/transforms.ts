import type { Clip, ClipTransform, ClipType } from "../compositions/DynamicSequence";

export const TRANSFORM_TYPES: ClipType[] = [
  "text", "lowerthird", "overlay", "wordcaptions", "imageoverlay", "colorbg", "watermark", "countup", "typewriter",
  "custom", "textbox", "shape", "sticker", "statbar", "cta", "countdown", "quote", "bulletlist",
  "steps", "badge", "compare", "pricing", "iconrow", "profile", "barchart", "alert", "milestones",
  "modulecard", "freeblock",
  "linechart", "piechart", "donutchart", "areachart", "circularprogress", "progressbars",
  "noisefx", "filmburn", "vignette", "spotlight", "starfield",
  "poptext", "bouncetext", "glitchtext", "texthighlight", "logoreveal", "chaptertitle",
];

export const DEFAULT_TRANSFORM: ClipTransform = {
  x: 50, y: 50, w: 72, h: 48, rotation: 0, opacity: 1, lockAspect: false,
};

/**
 * Transforms por defecto alineados con la composición del componente.
 * x/y = centro del box; w/h = % del canvas (lockAspect corrige cuadrado en render).
 * Valores generosos: el contenido llena el box vía TransformBox + container queries.
 */
export const DEFAULT_TRANSFORMS: Partial<Record<ClipType, ClipTransform>> = {
  text: { x: 50, y: 45, w: 86, h: 34, rotation: 0, opacity: 1, lockAspect: false },
  lowerthird: { x: 30, y: 88, w: 60, h: 20, rotation: 0, opacity: 1, lockAspect: false },
  overlay: { x: 50, y: 50, w: 82, h: 28, rotation: 0, opacity: 1, lockAspect: false },
  // Franja central-baja: dentro de la zona segura de Reels/Shorts/TikTok en vertical.
  wordcaptions: { x: 50, y: 72, w: 84, h: 16, rotation: 0, opacity: 1, lockAspect: false },
  watermark: { x: 90, y: 92, w: 18, h: 12, rotation: 0, opacity: 0.85, lockAspect: true },
  imageoverlay: { x: 75, y: 75, w: 30, h: 30, rotation: 0, opacity: 1, lockAspect: true },
  colorbg: { x: 50, y: 50, w: 100, h: 100, rotation: 0, opacity: 1, lockAspect: false },
  countup: { x: 50, y: 50, w: 55, h: 40, rotation: 0, opacity: 1, lockAspect: false },
  typewriter: { x: 50, y: 50, w: 88, h: 24, rotation: 0, opacity: 1, lockAspect: false },
  custom: { x: 50, y: 50, w: 78, h: 28, rotation: 0, opacity: 1, lockAspect: false },
  textbox: { x: 50, y: 50, w: 80, h: 30, rotation: 0, opacity: 1, lockAspect: false },
  shape: { x: 50, y: 50, w: 55, h: 45, rotation: 0, opacity: 1, lockAspect: false },
  sticker: { x: 50, y: 50, w: 26, h: 26, rotation: 0, opacity: 1, lockAspect: true },
  statbar: { x: 50, y: 82, w: 76, h: 22, rotation: 0, opacity: 1, lockAspect: false },
  cta: { x: 50, y: 85, w: 80, h: 34, rotation: 0, opacity: 1, lockAspect: false },
  countdown: { x: 50, y: 50, w: 40, h: 40, rotation: 0, opacity: 1, lockAspect: true },
  quote: { x: 50, y: 50, w: 82, h: 34, rotation: 0, opacity: 1, lockAspect: false },
  bulletlist: { x: 50, y: 50, w: 80, h: 70, rotation: 0, opacity: 1, lockAspect: false },
  steps: { x: 50, y: 50, w: 80, h: 70, rotation: 0, opacity: 1, lockAspect: false },
  badge: { x: 50, y: 12, w: 46, h: 15, rotation: 0, opacity: 1, lockAspect: false },
  compare: { x: 50, y: 50, w: 84, h: 38, rotation: 0, opacity: 1, lockAspect: false },
  pricing: { x: 50, y: 50, w: 58, h: 52, rotation: 0, opacity: 1, lockAspect: false },
  iconrow: { x: 50, y: 50, w: 84, h: 32, rotation: 0, opacity: 1, lockAspect: false },
  profile: { x: 50, y: 50, w: 74, h: 38, rotation: 0, opacity: 1, lockAspect: false },
  barchart: { x: 50, y: 50, w: 72, h: 48, rotation: 0, opacity: 1, lockAspect: false },
  linechart: { x: 50, y: 50, w: 78, h: 50, rotation: 0, opacity: 1, lockAspect: false },
  piechart: { x: 50, y: 50, w: 62, h: 58, rotation: 0, opacity: 1, lockAspect: false },
  donutchart: { x: 50, y: 50, w: 55, h: 55, rotation: 0, opacity: 1, lockAspect: true },
  areachart: { x: 50, y: 50, w: 78, h: 50, rotation: 0, opacity: 1, lockAspect: false },
  circularprogress: { x: 50, y: 50, w: 42, h: 48, rotation: 0, opacity: 1, lockAspect: true },
  progressbars: { x: 50, y: 50, w: 72, h: 55, rotation: 0, opacity: 1, lockAspect: false },
  noisefx: { x: 50, y: 50, w: 100, h: 100, rotation: 0, opacity: 1, lockAspect: false },
  filmburn: { x: 50, y: 50, w: 100, h: 100, rotation: 0, opacity: 1, lockAspect: false },
  vignette: { x: 50, y: 50, w: 100, h: 100, rotation: 0, opacity: 1, lockAspect: false },
  spotlight: { x: 50, y: 50, w: 100, h: 100, rotation: 0, opacity: 1, lockAspect: false },
  starfield: { x: 50, y: 50, w: 100, h: 100, rotation: 0, opacity: 1, lockAspect: false },
  poptext: { x: 50, y: 50, w: 86, h: 28, rotation: 0, opacity: 1, lockAspect: false },
  bouncetext: { x: 50, y: 50, w: 80, h: 26, rotation: 0, opacity: 1, lockAspect: false },
  glitchtext: { x: 50, y: 50, w: 84, h: 28, rotation: 0, opacity: 1, lockAspect: false },
  texthighlight: { x: 50, y: 50, w: 88, h: 24, rotation: 0, opacity: 1, lockAspect: false },
  logoreveal: { x: 50, y: 50, w: 55, h: 55, rotation: 0, opacity: 1, lockAspect: true },
  chaptertitle: { x: 50, y: 50, w: 100, h: 100, rotation: 0, opacity: 1, lockAspect: false },
  alert: { x: 50, y: 10, w: 84, h: 17, rotation: 0, opacity: 1, lockAspect: false },
  milestones: { x: 50, y: 52, w: 88, h: 30, rotation: 0, opacity: 1, lockAspect: false },
  modulecard: { x: 50, y: 50, w: 58, h: 50, rotation: 0, opacity: 1, lockAspect: false },
  freeblock: { x: 50, y: 50, w: 84, h: 52, rotation: 0, opacity: 1, lockAspect: false },
};

export function getClipTransform(clip: Clip): ClipTransform | null {
  if (clip.transform) return clip.transform;
  if (TRANSFORM_TYPES.includes(clip.type)) {
    return DEFAULT_TRANSFORMS[clip.type] ?? DEFAULT_TRANSFORM;
  }
  return null;
}

export function withDefaultTransform(clip: Clip): Clip {
  if (!TRANSFORM_TYPES.includes(clip.type)) return clip;
  if (clip.transform) return clip;
  const t = DEFAULT_TRANSFORMS[clip.type] ?? DEFAULT_TRANSFORM;
  return { ...clip, transform: t };
}

export function supportsTransform(type: ClipType): boolean {
  return TRANSFORM_TYPES.includes(type);
}
