import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

export type NoiseGrainProps = {
  intensidad?: number;
  color?: string;
};

/** Overlay de grano cinematográfico (sin fondo demo). */
export const NoiseGrain: React.FC<NoiseGrainProps> = ({
  intensidad = 0.35,
  color = colors.cream,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const opacity = interpolate(frame, [0, 6], [0, intensidad], { extrapolateRight: "clamp" }) *
    interpolate(frame, [durationInFrames - 10, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  const seed = (frame % 40) + 1;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "overlay", opacity }}>
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
        <filter id="aeNoise">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.85"
            numOctaves={3}
            seed={seed}
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#aeNoise)" fill={color} />
      </svg>
    </AbsoluteFill>
  );
};
