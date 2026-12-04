import type { Clip } from "../../compositions/DynamicSequence";
import type {
  AnimatableTransformPath,
  ClipAnimations,
  KeyframeChannel,
} from "../../compositions/keyframeResolve";
import { ANIMATABLE_TRANSFORM_PATHS } from "../../compositions/keyframeResolve";
import { readLayers, type LayerEase, type LayerKey } from "../../compositions/motionLayers";

const FRAME_EPS = 0.5;

export function getLocalFrame(clip: Clip, compositionFrame: number): number {
  return compositionFrame - clip.startFrame;
}

export function getChannel(clip: Clip, path: AnimatableTransformPath): KeyframeChannel | undefined {
  return clip.animations?.[path];
}

export function hasKeyframeNear(clip: Clip, path: AnimatableTransformPath, localFrame: number): boolean {
  const ch = getChannel(clip, path);
  if (!ch) return false;
  return ch.keyframes.some(k => Math.abs(k.frame - localFrame) <= FRAME_EPS);
}

export function toggleTransformKeyframe(
  clip: Clip,
  path: AnimatableTransformPath,
  localFrame: number,
  value: number,
): ClipAnimations | undefined {
  return setTransformKeyframe(clip, path, localFrame, value, true);
}

/** Añade o actualiza keyframe; si toggleRemove y existe, lo elimina. */
export function setTransformKeyframe(
  clip: Clip,
  path: AnimatableTransformPath,
  localFrame: number,
  value: number,
  toggleRemove = false,
): ClipAnimations | undefined {
  const prev = clip.animations ?? {};
  const ch = prev[path] ?? { keyframes: [] };
  const idx = ch.keyframes.findIndex(k => Math.abs(k.frame - localFrame) <= FRAME_EPS);
  const keyframes = [...ch.keyframes];

  if (idx >= 0) {
    if (toggleRemove) {
      keyframes.splice(idx, 1);
    } else {
      keyframes[idx] = { ...keyframes[idx]!, frame: keyframes[idx]!.frame, value };
    }
  } else {
    keyframes.push({ frame: Math.max(0, Math.round(localFrame)), value });
  }

  keyframes.sort((a, b) => a.frame - b.frame);
  const next: ClipAnimations = { ...prev };
  if (keyframes.length === 0) {
    delete next[path];
  } else {
    next[path] = { keyframes };
  }
  return Object.keys(next).length > 0 ? next : undefined;
}

/** Actualiza valor en playhead si hay keyframe cercano; si no, no hace nada. */
export function syncTransformKeyframeValue(
  clip: Clip,
  path: AnimatableTransformPath,
  localFrame: number,
  value: number,
): ClipAnimations | undefined {
  if (!hasKeyframeNear(clip, path, localFrame)) return clip.animations;
  return setTransformKeyframe(clip, path, localFrame, value, false);
}

export function listTransformKeyframeFrames(clip: Clip): number[] {
  if (!clip.animations) return [];
  const frames = new Set<number>();
  for (const ch of Object.values(clip.animations)) {
    for (const k of ch?.keyframes ?? []) frames.add(k.frame);
  }
  return [...frames].sort((a, b) => a - b);
}

export function countTransformKeyframes(clip: Clip): number {
  if (!clip.animations) return 0;
  return Object.values(clip.animations).reduce((n, ch) => n + (ch?.keyframes.length ?? 0), 0);
}

export function hasAnyKeyframeNear(clip: Clip, localFrame: number): boolean {
  if (!clip.animations) return false;
  return ANIMATABLE_TRANSFORM_PATHS.some(path => hasKeyframeNear(clip, path, localFrame));
}

export function getKeyframeEasingAt(clip: Clip, localFrame: number): LayerEase {
  if (!clip.animations) return "linear";
  for (const path of ANIMATABLE_TRANSFORM_PATHS) {
    const ch = clip.animations[path];
    if (!ch) continue;
    const kf = ch.keyframes.find(k => Math.abs(k.frame - localFrame) <= FRAME_EPS);
    if (kf) return kf.easing ?? "linear";
  }
  return "linear";
}

/**
 * Desplaza el `frame` (local, relativo al inicio del clip) de todos los
 * keyframes de todos los canales. Usado al partir un clip (T01): la mitad
 * derecha empieza en un `startFrame` nuevo, así que sus keyframes deben
 * restarse el desplazamiento para seguir cayendo en el mismo instante
 * VISUAL de la animación — sin esto, partir un clip animado hacía que la
 * mitad derecha reiniciara o desincronizara su animación desde cero.
 */
export function shiftAnimations(animations: ClipAnimations | undefined, deltaFrames: number): ClipAnimations | undefined {
  if (!animations || deltaFrames === 0) return animations;
  const next: ClipAnimations = {};
  for (const path of ANIMATABLE_TRANSFORM_PATHS) {
    const ch = animations[path];
    if (!ch) continue;
    next[path] = { keyframes: ch.keyframes.map(k => ({ ...k, frame: k.frame + deltaFrames })) };
  }
  return next;
}

export function setKeyframeEasingAt(
  clip: Clip,
  localFrame: number,
  easing: LayerEase,
): ClipAnimations | undefined {
  if (!clip.animations) return undefined;
  const next: ClipAnimations = { ...clip.animations };
  let changed = false;
  for (const path of ANIMATABLE_TRANSFORM_PATHS) {
    const ch = next[path];
    if (!ch) continue;
    const idx = ch.keyframes.findIndex(k => Math.abs(k.frame - localFrame) <= FRAME_EPS);
    if (idx < 0) continue;
    const keyframes = [...ch.keyframes];
    keyframes[idx] = { ...keyframes[idx]!, easing };
    next[path] = { keyframes };
    changed = true;
  }
  return changed ? next : clip.animations;
}

export type KeyframeMarker = { frame: number; kind: "box" | "layer" | "both" };

/** Instantes del clip con algún keyframe: de la caja, de sus capas animadas o de ambos. */
export function listKeyframeMarkers(clip: Clip): KeyframeMarker[] {
  const box = new Set(listTransformKeyframeFrames(clip));
  const layer = new Set<number>();
  for (const l of readLayers(clip.props.layers)) {
    for (const keys of Object.values(l.tracks)) for (const k of keys ?? []) layer.add(k.frame);
  }
  return [...new Set([...box, ...layer])]
    .filter(frame => frame >= 0 && frame <= clip.durationFrames)
    .sort((a, b) => a - b)
    .map(frame => ({ frame, kind: box.has(frame) ? (layer.has(frame) ? "both" : "box") : "layer" }));
}

/**
 * Mueve en el tiempo TODOS los keyframes que hay en `from` (caja y capas) a `to`.
 * Si en el destino ya había uno de la misma pista, lo sustituye el que llega.
 */
export function moveKeyframesAt(clip: Clip, from: number, to: number): Pick<Clip, "animations" | "props"> {
  const target = Math.max(0, Math.min(clip.durationFrames, Math.round(to)));
  const move = <K extends { frame: number }>(keys: K[]): K[] => {
    if (target === from || !keys.some(k => k.frame === from)) return keys;
    return keys.filter(k => k.frame !== target).map(k => (k.frame === from ? { ...k, frame: target } : k)).sort((a, b) => a.frame - b.frame);
  };
  let animations = clip.animations;
  if (animations) {
    animations = {};
    for (const path of ANIMATABLE_TRANSFORM_PATHS) {
      const ch = clip.animations![path];
      if (ch) animations[path] = { keyframes: move(ch.keyframes) };
    }
  }
  const layers = readLayers(clip.props.layers);
  const props = layers.length
    ? { ...clip.props, layers: layers.map(l => ({ ...l, tracks: Object.fromEntries(Object.entries(l.tracks).map(([prop, keys]) => [prop, move<LayerKey>(keys ?? [])])) })) }
    : clip.props;
  return { animations, props };
}
