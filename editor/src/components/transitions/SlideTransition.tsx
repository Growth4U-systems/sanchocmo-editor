import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { colors } from "../../brand";

type SlideTransitionProps = {
  durationInFrames?: number;
  direction?: "left" | "right" | "up" | "down";
  color?: string;
};

export const SlideTransition: React.FC<SlideTransitionProps> = ({
  durationInFrames = 24,
  direction = "left",
  color = colors.primary,
}) => {
  const frame = useCurrentFrame();
  const half = durationInFrames / 2;

  const isHorizontal = direction === "left" || direction === "right";
  const isNegative = direction === "right" || direction === "down";

  const translate = interpolate(
    frame,
    [0, half, durationInFrames],
    isNegative ? [100, 0, -100] : [-100, 0, 100],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const transform = isHorizontal
    ? `translateX(${translate}%)`
    : `translateY(${translate}%)`;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: color,
        transform,
        pointerEvents: "none",
      }}
    />
  );
};
