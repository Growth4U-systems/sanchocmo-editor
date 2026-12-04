import { AbsoluteFill, Easing, Freeze, OffthreadVideo, Sequence, interpolate, useCurrentFrame } from "remotion";
import type { Clip } from "../../compositions/DynamicSequence";
import { readZooms, zoomAt } from "../../compositions/videoZoom";
import { EffectLayer } from "../../effects/EffectLayer";
import { readClipEffects } from "../../effects/registry";

/** Transiciones que mezclan de verdad los dos planos (las demás son cortinillas sobre el corte). */
export const REAL_TRANSITIONS = ["crossfade", "slideover", "zoomthrough"] as const;
export type RealTransitionKind = (typeof REAL_TRANSITIONS)[number];

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const fill = { width: "100%", height: "100%" } as const;

/**
 * Un plano de vídeo pintado por la transición, en el instante que le toca.
 * `offset` = frame local del clip cuando la transición está en su frame 0:
 * positivo para el plano que sale, negativo para el que entra (aún no ha empezado).
 */
function VideoGhost({ clip, offset }: { clip: Clip; offset: number }) {
  const frame = useCurrentFrame();
  const p = clip.props;
  const src = String(p.src || p.serverSrc || "");
  if (!src) return null;
  const rate = Math.min(4, Math.max(0.25, Number(p.playbackRate) || 1));
  const sourceStart = (Number(p.startAt) || 0) * 30;
  const zoom = zoomAt(readZooms(p.zooms), Math.max(0, frame + offset));
  // Mudo: el sonido lo ponen los clips de verdad, que cortan en seco.
  const video = (startFrom: number) => (
    <OffthreadVideo src={src} startFrom={Math.round(startFrom)} playbackRate={rate} muted volume={0} style={{ ...fill, objectFit: "cover" }} />
  );
  const preroll = sourceStart + offset * rate;
  const lead = -offset;
  return (
    <EffectLayer {...readClipEffects(p)}>
      <div style={{ ...fill, overflow: "hidden" }}>
        <div style={{ ...fill, transform: `scale(${zoom.scale.toFixed(4)})`, transformOrigin: `${zoom.x}% ${zoom.y}%` }}>
          {preroll >= 0 ? video(preroll) : (
            // El plano que entra no tiene metraje antes de su inicio: se queda en su primer fotograma hasta el corte.
            <Freeze frame={lead} active={frame < lead}>
              <Sequence from={lead} layout="none">{video(sourceStart)}</Sequence>
            </Freeze>
          )}
        </div>
      </div>
    </EffectLayer>
  );
}

/**
 * Transición entre dos clips de vídeo contiguos: durante su ventana pinta ambos
 * planos (el que sale sigue más allá de su corte, el que entra empieza antes) y
 * los mezcla. `outgoing`/`incoming` son los clips vinculados al corte.
 */
export const RealTransition: React.FC<{ kind: RealTransitionKind; start: number; durationInFrames: number; outgoing: Clip; incoming: Clip }> = ({
  kind, start, durationInFrames, outgoing, incoming,
}) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame, [0, durationInFrames], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  const out = <VideoGhost clip={outgoing} offset={start - outgoing.startFrame} />;
  const into = <VideoGhost clip={incoming} offset={start - incoming.startFrame} />;

  if (kind === "slideover") {
    return (
      <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: `translateX(${(-p * 14).toFixed(3)}%)`, filter: `brightness(${(1 - p * 0.35).toFixed(3)})` }}>{out}</AbsoluteFill>
        <AbsoluteFill style={{ transform: `translateX(${((1 - p) * 100).toFixed(3)}%)`, boxShadow: "-2vw 0 6vw rgba(0,0,0,0.45)" }}>{into}</AbsoluteFill>
      </AbsoluteFill>
    );
  }
  if (kind === "zoomthrough") {
    return (
      <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
        <AbsoluteFill style={{ transform: `scale(${(0.86 + p * 0.14).toFixed(4)})`, opacity: p }}>{into}</AbsoluteFill>
        <AbsoluteFill style={{ transform: `scale(${(1 + p * 0.4).toFixed(4)})`, opacity: 1 - p }}>{out}</AbsoluteFill>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill>{out}</AbsoluteFill>
      <AbsoluteFill style={{ opacity: p }}>{into}</AbsoluteFill>
    </AbsoluteFill>
  );
};
