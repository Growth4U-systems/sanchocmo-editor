import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { colors } from "../../brand";

type FadeTransitionProps = {
  durationInFrames?: number;
  color?: string;
};

export const FadeTransition: React.FC<FadeTransitionProps> = ({
  durationInFrames = 20,
  color = colors.charcoal,
}) => {
  const frame = useCurrentFrame();
  const half = durationInFrames / 2;

  const opacity = interpolate(
    frame,
    [0, half, durationInFrames],
    [0, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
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
