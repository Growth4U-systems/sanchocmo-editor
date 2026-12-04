import type { Clip } from "../../compositions/DynamicSequence";
import { uid, FPS, MIN_CLIP_FRAMES } from "./constants";

export type TimelineBookmark = {
  id: string;
  frame: number;
  label?: string;
  color?: string;
  note?: string;
};

export const BOOKMARK_COLORS = ["#00E0C6", "#FFD54A", "#FF6B6B", "#6BCBFF", "#C084FC", "#FF9F43"] as const;

export type TrackFlags = {
  muted?: boolean;
  hidden?: boolean;
};

/** Estado por índice de pista (0 = vídeo, 1 = marca, 2+ = gráficos). */
export type TrackStateMap = Record<number, TrackFlags>;

export function parseTrackState(
  raw?: Record<string, TrackFlags>,
): TrackStateMap {
  const out: TrackStateMap = {};
  if (!raw) return out;
  for (const [k, v] of Object.entries(raw)) {
    const n = Number(k);
    if (Number.isFinite(n) && v && typeof v === "object") {
      out[n] = { muted: !!v.muted, hidden: !!v.hidden };
    }
  }
  return out;
}

export function trackStateToRecord(state: TrackStateMap): Record<string, TrackFlags> {
  const out: Record<string, TrackFlags> = {};
  for (const [k, v] of Object.entries(state)) {
    const n = Number(k);
    if (!Number.isFinite(n)) continue;
    if (v.muted || v.hidden) out[String(n)] = { ...v };
  }
  return out;
}

export function parseBookmarks(raw?: unknown): TimelineBookmark[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((b): b is TimelineBookmark =>
      typeof b === "object"
      && b !== null
      && typeof (b as TimelineBookmark).frame === "number",
    )
    .map(b => ({
      id: typeof b.id === "string" ? b.id : uid(),
      frame: Math.max(0, Math.round(b.frame)),
      label: typeof b.label === "string" ? b.label : undefined,
      color: typeof b.color === "string" ? b.color : undefined,
      note: typeof b.note === "string" ? b.note : undefined,
    }))
    .sort((a, b) => a.frame - b.frame);
}

/** Oculta pistas y silencia audio/vídeo para preview y export. */
export function clipsForRenderWithTrackState(
  clips: Clip[],
  trackState: TrackStateMap,
): Clip[] {
  return clips
    .filter(c => !trackState[c.track]?.hidden)
    .map(c => {
      if (!trackState[c.track]?.muted) return c;
      if (c.type !== "video" && c.type !== "audio") return c;
      return { ...c, props: { ...c.props, muted: true, volume: 0 } };
    });
}

export function toggleBookmarkAtFrame(
  bookmarks: TimelineBookmark[],
  frame: number,
  label?: string,
  color?: string,
): TimelineBookmark[] {
  const idx = bookmarks.findIndex(b => b.frame === frame);
  if (idx >= 0) {
    return bookmarks.filter((_, i) => i !== idx);
  }
  const defaultColor = BOOKMARK_COLORS[bookmarks.length % BOOKMARK_COLORS.length];
  return [...bookmarks, { id: uid(), frame, label, color: color ?? defaultColor }].sort((a, b) => a.frame - b.frame);
}

export function updateBookmark(
  bookmarks: TimelineBookmark[],
  id: string,
  patch: Partial<Pick<TimelineBookmark, "label" | "color" | "note">>,
): TimelineBookmark[] {
  return bookmarks.map(b => (b.id === id ? { ...b, ...patch } : b));
}

export function toggleTrackFlag(
  state: TrackStateMap,
  track: number,
  key: "muted" | "hidden",
): TrackStateMap {
  const prev = state[track] ?? {};
  const next: TrackFlags = { ...prev };
  if (prev[key]) {
    delete next[key];
  } else {
    next[key] = true;
  }
  if (!next.muted && !next.hidden) {
    const copy = { ...state };
    delete copy[track];
    return copy;
  }
  return { ...state, [track]: next };
}

const RIPPLE_PREF_KEY = "aieditor-ripple-editing";

export function loadRipplePreference(): boolean {
  try {
    return localStorage.getItem(RIPPLE_PREF_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveRipplePreference(enabled: boolean): void {
  try {
    localStorage.setItem(RIPPLE_PREF_KEY, enabled ? "1" : "0");
  } catch { /* ignore */ }
}

/** Elimina clips y, si ripple, cierra huecos en la misma pista. */
export function removeClipsWithRipple(
  clips: Clip[],
  toRemove: Clip[],
  ripple: boolean,
): Clip[] {
  const sorted = [...toRemove].sort((a, b) => a.track - b.track || a.startFrame - b.startFrame);
  let result = clips;
  for (const r of sorted) {
    if (!ripple) {
      result = result.filter(c => c.id !== r.id);
      continue;
    }
    const gapEnd = r.startFrame + r.durationFrames;
    const track = r.track;
    const dur = r.durationFrames;
    result = result
      .filter(c => c.id !== r.id)
      // Un clip bloqueado nunca se desplaza automáticamente por ripple, ni siquiera
      // al borrar un clip anterior en la misma pista (auditoría de bloqueados, T01).
      .map(c => (c.track === track && c.startFrame >= gapEnd && !c.locked)
        ? { ...c, startFrame: Math.max(0, c.startFrame - dur) }
        : c);
  }
  return result;
}

function mergeClipPatch(c: Clip, patch: Partial<Clip>): Clip {
  const merged: Clip = { ...c, ...patch };
  if (patch.props) merged.props = { ...c.props, ...patch.props };
  return merged;
}

/** Aplica parches desde snapshot base; con ripple desplaza clips posteriores en la misma pista. */
export function applyClipPatchesWithRipple(
  baseClips: Clip[],
  patches: Record<string, Partial<Clip>>,
  ripple: boolean,
): Clip[] {
  const movedIds = new Set(Object.keys(patches));
  let result = baseClips.map(c => (patches[c.id] ? mergeClipPatch(c, patches[c.id]!) : c));

  if (!ripple || movedIds.size === 0) return result;

  const byTrack = new Map<number, { skip: Set<string>; maxOrigEnd: number; delta: number }>();

  for (const id of movedIds) {
    const orig = baseClips.find(c => c.id === id);
    const next = result.find(c => c.id === id);
    if (!orig || !next || orig.track !== next.track) continue;
    const delta = next.startFrame - orig.startFrame;
    if (delta === 0) continue;
    const entry = byTrack.get(orig.track) ?? { skip: new Set<string>(), maxOrigEnd: 0, delta };
    entry.skip.add(id);
    entry.maxOrigEnd = Math.max(entry.maxOrigEnd, orig.startFrame + orig.durationFrames);
    entry.delta = delta;
    byTrack.set(orig.track, entry);
  }

  for (const [track, { skip, maxOrigEnd, delta }] of byTrack) {
    if (delta === 0) continue;
    result = result.map(c => {
      if (movedIds.has(c.id) || skip.has(c.id) || c.locked) return c;
      if (c.track === track && c.startFrame >= maxOrigEnd) {
        return { ...c, startFrame: Math.max(0, c.startFrame + delta) };
      }
      return c;
    });
  }

  // Cambio de pista: cierra hueco en pista origen
  for (const id of movedIds) {
    const orig = baseClips.find(c => c.id === id);
    const next = result.find(c => c.id === id);
    if (!orig || !next || orig.track === next.track) continue;
    const origEnd = orig.startFrame + orig.durationFrames;
    const gap = orig.durationFrames;
    result = result.map(c => {
      if (movedIds.has(c.id) || c.locked) return c;
      if (c.track === orig.track && c.startFrame >= origEnd) {
        return { ...c, startFrame: Math.max(0, c.startFrame - gap) };
      }
      return c;
    });
  }

  return result;
}

/** Recorte con ripple: al alargar/acortar el final, empuja clips posteriores en la pista. */
export function applyTrimWithRipple(
  baseClips: Clip[],
  clipId: string,
  patch: Partial<Clip>,
  ripple: boolean,
): Clip[] {
  const orig = baseClips.find(c => c.id === clipId);
  if (!orig) return baseClips;
  const result = applyClipPatchesWithRipple(baseClips, { [clipId]: patch }, false);
  if (!ripple) return result;

  const next = result.find(c => c.id === clipId)!;
  const origEnd = orig.startFrame + orig.durationFrames;
  const nextEnd = next.startFrame + next.durationFrames;
  const delta = nextEnd - origEnd;
  if (delta === 0) return result;

  const track = next.track;
  return result.map(c => {
    if (c.id === clipId || c.locked) return c;
    if (c.track === track && c.startFrame >= origEnd) {
      return { ...c, startFrame: Math.max(0, c.startFrame + delta) };
    }
    return c;
  });
}

/** Crea clip de audio independiente a partir de un clip de vídeo. */
export function buildSeparatedAudioClip(video: Clip, audioTrack: number): { video: Clip; audio: Clip } | null {
  if (video.type !== "video") return null;
  const src = String(video.props.serverSrc || video.props.src || "");
  if (!src) return null;
  if (video.props._linkedAudioId) return null;

  const audioId = uid();
  const startAt = Number(video.props.startAt) || 0;
  const rate = Math.min(4, Math.max(0.25, Number(video.props.playbackRate) || 1));
  const audio: Clip = {
    id: audioId,
    type: "audio",
    track: audioTrack,
    startFrame: video.startFrame,
    durationFrames: video.durationFrames,
    props: {
      src,
      volume: video.props.muted ? 0 : (video.props.volume ?? 1),
      fadeIn: video.props.fadeIn ?? 0,
      fadeOut: video.props.fadeOut ?? 0,
      startAt,
      _fromVideoId: video.id,
      // Segundos del ARCHIVO fuente (no de la timeline) que cubre este audio en el
      // momento de separarlo — permiten que resyncSeparatedAudio() lo recoloque si el
      // vídeo se mueve/recorta/cambia de velocidad después (T08, mismo patrón que
      // _captionSourceStart/End en captions.ts).
      _audioSourceStart: startAt,
      _audioSourceEnd: startAt + (video.durationFrames / FPS) * rate,
    },
  };
  const updatedVideo: Clip = {
    ...video,
    props: {
      ...video.props,
      muted: true,
      volume: 0,
      _linkedAudioId: audioId,
    },
  };
  return { video: updatedVideo, audio };
}

/**
 * Reubica cada audio separado (`_fromVideoId`) según la posición/recorte/velocidad
 * ACTUALES de su vídeo de origen — sin esto, "Separar audio del vídeo" desincroniza
 * en cuanto se mueve o recorta cualquiera de los dos después de separarlos (gap
 * documentado y dejado sin corregir en T08). Mismo patrón exacto que
 * `resyncCaptions`/`resyncTransitions`: el vídeo es la fuente de verdad, el audio
 * NUNCA se autoborra si el vídeo vinculado desaparece.
 *
 * Límite conocido y asumido (igual que captions): si el usuario arrastra el audio
 * separado manualmente para desincronizarlo a propósito, la siguiente edición que
 * dispare un resync lo recoloca a la posición "correcta" — no se distingue un
 * desplazamiento intencional de uno accidental. Mismo trade-off ya aceptado para
 * subtítulos y transiciones en esta base de código.
 */
export function resyncSeparatedAudio(clips: Clip[]): Clip[] {
  const byId = new Map(clips.map(c => [c.id, c]));
  let changed = false;
  const next = clips.map(c => {
    const videoId = c.props._fromVideoId;
    if (typeof videoId !== "string") return c;
    const video = byId.get(videoId);
    if (!video) return c;
    const sourceStart = c.props._audioSourceStart;
    const sourceEnd = c.props._audioSourceEnd;
    if (typeof sourceStart !== "number" || typeof sourceEnd !== "number") return c;
    const startAt = Number(video.props.startAt) || 0;
    const rate = video.type === "video" ? Math.min(4, Math.max(0.25, Number(video.props.playbackRate) || 1)) : 1;
    const startFrame = Math.max(0, video.startFrame + Math.round((sourceStart - startAt) / rate * FPS));
    const endFrame = video.startFrame + Math.round((sourceEnd - startAt) / rate * FPS);
    const durationFrames = Math.max(MIN_CLIP_FRAMES, endFrame - startFrame);
    if (startFrame === c.startFrame && durationFrames === c.durationFrames) return c;
    changed = true;
    return { ...c, startFrame, durationFrames };
  });
  return changed ? next : clips;
}

export function pickSeparatedAudioTrack(clips: { track: number; type: string }[]): number {
  const used = new Set(clips.map(c => c.track));
  if (!used.has(6)) return 6;
  return Math.max(2, ...clips.map(c => c.track)) + 1;
}
