import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

/** Fundido con hold en negro (dip to black). */
export const DipBlackTransition: React.FC<{
  durationInFrames?: number;
  color?: string;
}> = ({ color = colors.charcoal }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const opacity = interpolate(
    frame,
    [0, durationInFrames * 0.3, durationInFrames * 0.5, durationInFrames * 0.7, durationInFrames],
    [0, 1, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: color,
        opacity,
        pointerEvents: "none",
      }}
    />
  );
};
