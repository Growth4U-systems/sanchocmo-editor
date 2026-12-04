import type { Clip } from "../../compositions/DynamicSequence";
import { CLIP_META } from "../../registry/clipMeta";
import { uid } from "./constants";

export const TRANSITION_DURATION = 20;

export type TransitionSubtipo = "fade" | "glitch" | "slide" | "zoom" | "blur" | "wipe" | "crossfade" | "slideover" | "zoomthrough";

const CUT_TYPES = new Set(["video", "intro", "outro"]);

export function findNextAdjacentClip(clips: Clip[], clip: Clip): Clip | null {
  const end = clip.startFrame + clip.durationFrames;
  return clips.find(c =>
    c.id !== clip.id &&
    c.track === clip.track &&
    Math.abs(c.startFrame - end) <= 1,
  ) ?? null;
}

export function findPrevAdjacentClip(clips: Clip[], clip: Clip): Clip | null {
  return clips.find(c =>
    c.id !== clip.id &&
    c.track === clip.track &&
    Math.abs(c.startFrame + c.durationFrames - clip.startFrame) <= 1,
  ) ?? null;
}

export function canInsertTransitionAfter(clips: Clip[], clipId: string): boolean {
  const clip = clips.find(c => c.id === clipId);
  if (!clip || !CUT_TYPES.has(clip.type)) return false;
  const next = findNextAdjacentClip(clips, clip);
  return next !== null && CUT_TYPES.has(next.type);
}

export function canInsertTransitionBefore(clips: Clip[], clipId: string): boolean {
  const clip = clips.find(c => c.id === clipId);
  if (!clip || !CUT_TYPES.has(clip.type)) return false;
  const prev = findPrevAdjacentClip(clips, clip);
  return prev !== null && CUT_TYPES.has(prev.type);
}

export function buildTransitionClip(
  cutFrame: number,
  subtipo: TransitionSubtipo,
  links: { leftClipId?: string; rightClipId?: string } = {},
  durationFrames = TRANSITION_DURATION,
): Clip {
  const meta = CLIP_META.transition;
  const start = Math.max(0, cutFrame - Math.floor(durationFrames / 2));
  return {
    id: uid(),
    type: "transition",
    track: 1,
    startFrame: start,
    durationFrames,
    // _leftClipId/_rightClipId: mismo patrón que _linkedAudioId al separar
    // audio de vídeo — permite que resyncTransitions() la reubique cuando se
    // mueve/recorta uno de los dos clips que conecta, en vez de quedar
    // huérfana en su posición original (T08 / plan sección 8, ítem 5).
    props: { ...meta.defaultProps, subtipo, _leftClipId: links.leftClipId, _rightClipId: links.rightClipId },
  };
}

export function insertTransitionAtCut(
  clips: Clip[],
  clipId: string,
  subtipo: TransitionSubtipo,
  direction: "after" | "before" = "after",
): Clip[] | null {
  const clip = clips.find(c => c.id === clipId);
  if (!clip || !CUT_TYPES.has(clip.type)) return null;

  const cutFrame = direction === "after"
    ? clip.startFrame + clip.durationFrames
    : clip.startFrame;

  const partner = direction === "after"
    ? findNextAdjacentClip(clips, clip)
    : findPrevAdjacentClip(clips, clip);

  if (!partner || !CUT_TYPES.has(partner.type)) return null;

  const leftClipId = direction === "after" ? clip.id : partner.id;
  const rightClipId = direction === "after" ? partner.id : clip.id;
  const newTransition = buildTransitionClip(cutFrame, subtipo, { leftClipId, rightClipId });
  return [...clips, newTransition];
}

/**
 * Reubica cada transición vinculada (`_leftClipId`/`_rightClipId`) en el
 * punto medio real entre sus dos clips tras cualquier edición — si no, mover
 * o recortar uno de los dos deja la transición desalineada del corte que
 * debía cubrir. Si algún clip vinculado ya no existe (se borró), la
 * transición se conserva donde está: nunca se borra sola.
 */
export function resyncTransitions(clips: Clip[]): Clip[] {
  const byId = new Map(clips.map(c => [c.id, c]));
  let changed = false;
  const next = clips.map(c => {
    if (c.type !== "transition") return c;
    const leftId = c.props._leftClipId;
    const rightId = c.props._rightClipId;
    if (typeof leftId !== "string" || typeof rightId !== "string") return c;
    const left = byId.get(leftId);
    const right = byId.get(rightId);
    if (!left || !right) return c;
    const cutFrame = Math.round((left.startFrame + left.durationFrames + right.startFrame) / 2);
    const start = Math.max(0, cutFrame - Math.floor(c.durationFrames / 2));
    if (start === c.startFrame) return c;
    changed = true;
    return { ...c, startFrame: start };
  });
  return changed ? next : clips;
}
