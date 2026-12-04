import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

export type SpotlightRevealProps = {
  color?: string;
  radioFinal?: number;
};

/** Revela el contenido con un iris/spotlight que se abre. */
export const SpotlightReveal: React.FC<SpotlightRevealProps> = ({
  color = colors.charcoal,
  radioFinal = 80,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const radius = interpolate(frame, [0, Math.min(40, durationInFrames - 5)], [0, radioFinal], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const exit = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        backgroundColor: color,
        opacity: exit,
        WebkitMaskImage: `radial-gradient(circle at 50% 50%, transparent ${radius}%, black ${radius + 0.5}%)`,
        maskImage: `radial-gradient(circle at 50% 50%, transparent ${radius}%, black ${radius + 0.5}%)`,
      }}
    />
  );
};
