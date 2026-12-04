import type { Clip, ClipTransform } from "../../compositions/DynamicSequence";
import { supportsTransform } from "../../registry";

/** Resolución interna del preview embebido (mejor que 300px para cqw/cqh) */
export const IA_PREVIEW_WIDTH = 960;
export const IA_PREVIEW_HEIGHT = 540;
export const EDITOR_PREVIEW_WIDTH = IA_PREVIEW_WIDTH;
export const EDITOR_PREVIEW_HEIGHT = IA_PREVIEW_HEIGHT;

const PANEL_PREVIEW_TRANSFORM: ClipTransform = {
  x: 50,
  y: 50,
  w: 94,
  h: 90,
  rotation: 0,
  opacity: 1,
  lockAspect: false,
};

/** Transforms centrados y legibles en mini-preview (no los de timeline) */
const TYPE_PREVIEW_TRANSFORMS: Partial<Record<Clip["type"], ClipTransform>> = {
  badge: { x: 50, y: 50, w: 88, h: 48, rotation: 0, opacity: 1, lockAspect: false },
  alert: { x: 50, y: 20, w: 94, h: 26, rotation: 0, opacity: 1, lockAspect: false },
  lowerthird: { x: 50, y: 86, w: 92, h: 22, rotation: 0, opacity: 1, lockAspect: false },
  watermark: { x: 88, y: 90, w: 22, h: 12, rotation: 0, opacity: 1, lockAspect: true },
  sticker: { x: 50, y: 50, w: 36, h: 36, rotation: 0, opacity: 1, lockAspect: true },
  cta: { x: 50, y: 72, w: 88, h: 32, rotation: 0, opacity: 1, lockAspect: false },
  freeblock: { x: 50, y: 50, w: 92, h: 85, rotation: 0, opacity: 1, lockAspect: false },
  text: { x: 50, y: 48, w: 90, h: 55, rotation: 0, opacity: 1, lockAspect: false },
  quote: { x: 50, y: 50, w: 90, h: 70, rotation: 0, opacity: 1, lockAspect: false },
  bulletlist: { x: 50, y: 50, w: 88, h: 75, rotation: 0, opacity: 1, lockAspect: false },
};

/** Frame donde la animación de entrada ya es visible */
export function getPreviewFrame(durationFrames: number): number {
  const d = Math.max(1, durationFrames);
  return Math.min(Math.max(15, Math.floor(d * 0.35)), d - 1);
}

/** Ajusta transform para que el bloque se vea bien en preview embebido */
export function normalizeClipForIaPreview(clip: Clip): Clip {
  const props = { ...clip.props };
  if (clip.type === "freeblock" || String(props.html ?? "").trim()) {
    if (!props.scopeId) {
      props.scopeId = clip.id;
    }
  }
  if (!supportsTransform(clip.type)) {
    return { ...clip, props, id: `${clip.id}-preview`, startFrame: 0 };
  }
  const transform = TYPE_PREVIEW_TRANSFORMS[clip.type] ?? PANEL_PREVIEW_TRANSFORM;
  return {
    ...clip,
    props,
    id: `${clip.id}-preview`,
    startFrame: 0,
    transform: { ...transform },
  };
}

/** Fondo de marca + clip principal para preview con contraste */
export function clipsForIaPanelPreview(main: Clip): Clip[] {
  const duration = Math.max(30, main.durationFrames);
  const normalized = normalizeClipForIaPreview({ ...main, durationFrames: duration });
  const bg: Clip = {
    id: `${main.id}-preview-bg`,
    type: "colorbg",
    track: 0,
    startFrame: 0,
    durationFrames: duration,
    props: { color: "#17363C" },
    transform: { x: 50, y: 50, w: 100, h: 100, rotation: 0, opacity: 1, lockAspect: false },
  };
  return [bg, { ...normalized, track: 2 }];
}

/** Alias — mismo layout para editor modal y panel IA */
export function clipsForEditorPreview(main: Clip): Clip[] {
  return clipsForIaPanelPreview(main);
}
