import type { Clip } from "../../compositions/DynamicSequence";
import { FPS, MIN_CLIP_FRAMES, uid } from "../utils/constants";
import { removeClipsWithRipple } from "../utils/timelineExtras";
import { shiftAnimations } from "../utils/keyframes";
import { shiftLayersInProps } from "../../compositions/motionLayers";
import { cloneClip } from "./commands";

export type SplitResult = { clips: Clip[]; focusId: string };

export function computeDuplicateClip(clips: Clip[], id: string, newId = uid()): { clips: Clip[]; newId: string } | null {
  const src = clips.find(c => c.id === id);
  if (!src) return null;
  const copy = cloneClip({
    ...src,
    id: newId,
    startFrame: src.startFrame + src.durationFrames,
    locked: false,
  });
  return { clips: [...clips, copy], newId };
}

export function computeDeleteClips(
  clips: Clip[],
  toRemove: Clip[],
  ripple: boolean,
): Clip[] {
  return removeClipsWithRipple(clips, toRemove, ripple);
}

export function computeSplitClip(
  clips: Clip[],
  id: string,
  atFrame: number,
  retainSide: "both" | "left" | "right" = "both",
  newId = uid(),
): SplitResult | null {
  const src = clips.find(c => c.id === id);
  if (!src || src.locked) return null;
  const rel = atFrame - src.startFrame;
  if (!Number.isSafeInteger(atFrame) || rel < MIN_CLIP_FRAMES || src.durationFrames - rel < MIN_CLIP_FRAMES) return null;
  const media = src.type === "video" || src.type === "audio";
  const rate = src.type === "video" ? Math.min(4, Math.max(0.25, Number(src.props.playbackRate) || 1)) : 1;

  if (retainSide === "left") {
    return {
      clips: clips.map(c => (c.id === id ? { ...c, durationFrames: rel } : c)),
      focusId: id,
    };
  }

  if (retainSide === "right") {
    const startAtOffset = media ? rel / FPS * rate : 0;
    return {
      clips: clips.map(c => {
        if (c.id !== id) return c;
        return {
          ...c,
          startFrame: atFrame,
          durationFrames: src.durationFrames - rel,
          props: {
            ...shiftLayersInProps(c.props, -rel),
            ...(media
              ? { startAt: (Number(c.props.startAt) || 0) + startAtOffset }
              : {}),
          },
          animations: shiftAnimations(c.animations, -rel),
        };
      }),
      focusId: id,
    };
  }

  const a: Clip = { ...src, durationFrames: rel, props: shiftLayersInProps(src.props, 0, rel) };
  const bProps = { ...shiftLayersInProps(src.props, -rel) };
  if (media) {
    bProps.startAt = (Number(src.props.startAt) || 0) + rel / FPS * rate;
  }
  const b = cloneClip({
    ...src,
    id: newId,
    startFrame: atFrame,
    durationFrames: src.durationFrames - rel,
    props: bProps,
    animations: shiftAnimations(src.animations, -rel),
  });
  return {
    clips: clips.map(c => (c.id === id ? a : c)).concat(b),
    focusId: b.id,
  };
}

export function computeAddClip(
  clips: Clip[],
  clip: Clip,
): Clip[] {
  return [...clips, clip];
}
