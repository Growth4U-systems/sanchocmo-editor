import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { colors } from "../../brand";

type ZoomTransitionProps = {
  durationInFrames?: number;
  color?: string;
};

export const ZoomTransition: React.FC<ZoomTransitionProps> = ({
  durationInFrames = 20,
  color = colors.charcoal,
}) => {
  const frame = useCurrentFrame();
  const half = durationInFrames / 2;

  const scale = interpolate(
    frame,
    [0, half, durationInFrames],
    [1, 6, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const opacity = interpolate(
    frame,
    [0, half * 0.6, half * 0.8, durationInFrames * 0.8, durationInFrames],
    [0, 1, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: color,
        opacity,
        transform: `scale(${scale})`,
        pointerEvents: "none",
      }}
    />
  );
};
