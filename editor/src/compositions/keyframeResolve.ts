import type { Clip, ClipTransform } from "./DynamicSequence";
import { segmentProgress, type LayerEase } from "./motionLayers";

export type KeyframeEasing = "linear" | "hold" | "ease-in-out" | "ease-in" | "ease-out";

export type KeyframePoint = {
  frame: number;
  value: number;
  /** Curva del tramo que empieza aquí: con nombre, bezier libre o muelle (como en las capas). */
  easing?: LayerEase;
};

export type KeyframeChannel = {
  keyframes: KeyframePoint[];
};

export type ClipAnimations = Partial<{
  "transform.opacity": KeyframeChannel;
  "transform.x": KeyframeChannel;
  "transform.y": KeyframeChannel;
  "transform.w": KeyframeChannel;
  "transform.h": KeyframeChannel;
  "transform.rotation": KeyframeChannel;
}>;

export type AnimatableTransformPath = keyof ClipAnimations;

export const ANIMATABLE_TRANSFORM_PATHS: AnimatableTransformPath[] = [
  "transform.opacity",
  "transform.x",
  "transform.y",
  "transform.w",
  "transform.h",
  "transform.rotation",
];

function interpolateChannel(channel: KeyframeChannel, localFrame: number, fps: number): number {
  const kfs = [...channel.keyframes].sort((a, b) => a.frame - b.frame);
  if (kfs.length === 0) return NaN;
  if (kfs.length === 1) return kfs[0]!.value;
  if (localFrame <= kfs[0]!.frame) return kfs[0]!.value;
  const last = kfs[kfs.length - 1]!;
  if (localFrame >= last.frame) return last.value;

  for (let i = 0; i < kfs.length - 1; i++) {
    const a = kfs[i]!;
    const b = kfs[i + 1]!;
    if (localFrame >= a.frame && localFrame <= b.frame) {
      if (a.easing === "hold" || b.easing === "hold") return a.value;
      if (b.frame - a.frame <= 0) return b.value;
      return a.value + segmentProgress(a.easing, localFrame, a.frame, b.frame, fps) * (b.value - a.value);
    }
  }
  return last.value;
}

export function resolveTransformAtFrame(
  clip: Clip,
  base: ClipTransform,
  localFrame: number,
  fps = 30,
): ClipTransform {
  const anims = clip.animations;
  if (!anims) return base;
  const at = (channel: KeyframeChannel) => interpolateChannel(channel, localFrame, fps);

  const opacity = anims["transform.opacity"]
    ? at(anims["transform.opacity"])
    : base.opacity;
  const x = anims["transform.x"]
    ? at(anims["transform.x"])
    : base.x;
  const y = anims["transform.y"]
    ? at(anims["transform.y"])
    : base.y;
  const rotation = anims["transform.rotation"]
    ? at(anims["transform.rotation"])
    : base.rotation;
  const w = anims["transform.w"]
    ? at(anims["transform.w"])
    : base.w;
  const h = anims["transform.h"]
    ? at(anims["transform.h"])
    : base.h;

  return {
    ...base,
    opacity: Number.isFinite(opacity) ? opacity : base.opacity,
    x: Number.isFinite(x) ? x : base.x,
    y: Number.isFinite(y) ? y : base.y,
    rotation: Number.isFinite(rotation) ? rotation : base.rotation,
    w: Number.isFinite(w) ? w : base.w,
    h: Number.isFinite(h) ? h : base.h,
  };
}
