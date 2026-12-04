import type { Clip } from "./DynamicSequence";

/** "efecto" = efecto de sonido: no cuenta como voz, así que no hace bajar la música. */
export type AudioRole = "normal" | "musica" | "voz" | "efecto";

export function getAudioRole(props: Record<string, unknown>): AudioRole {
  const r = props.rolAudio;
  if (r === "musica" || r === "voz" || r === "normal" || r === "efecto") return r;
  return "normal";
}

/** Hay voz activa (vídeo no mudo o pista de voz) en este frame de composición. */
export function isVoiceActiveAtFrame(clips: Clip[], compositionFrame: number): boolean {
  return clips.some(c => {
    if (compositionFrame < c.startFrame || compositionFrame >= c.startFrame + c.durationFrames) {
      return false;
    }
    if (c.type === "video") {
      if (c.props.muted || (c.props.volume ?? 1) <= 0) return false;
      return Boolean(c.props.src || c.props.serverSrc);
    }
    if (c.type === "audio") {
      if (c.props.muted || (c.props.volume ?? 1) <= 0) return false;
      const role = getAudioRole(c.props);
      return role === "voz" || role === "normal";
    }
    return false;
  });
}

export function effectiveMusicVolume(
  baseVolume: number,
  clips: Clip[],
  compositionFrame: number,
  duckLevel: number,
): number {
  if (!isVoiceActiveAtFrame(clips, compositionFrame)) return baseVolume;
  return baseVolume * Math.min(1, Math.max(0, duckLevel));
}
