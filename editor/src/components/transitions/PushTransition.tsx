import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

/** Panel que empuja de lado a lado (cubre y sale). */
export const PushTransition: React.FC<{
  durationInFrames?: number;
  color?: string;
  direction?: "left" | "right" | "top" | "bottom";
}> = ({ color = colors.primary, direction = "left" }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const mid = durationInFrames / 2;
  const progress =
    frame < mid
      ? interpolate(frame, [0, mid], [0, 1], { extrapolateRight: "clamp" })
      : interpolate(frame, [mid, durationInFrames], [1, 2], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

  // 0→1 enter to cover, 1→2 exit off-screen
  const t = progress <= 1 ? progress * 100 - 100 : (progress - 1) * 100;
  const horizontal = direction === "left" || direction === "right";
  const reverse = direction === "right" || direction === "bottom";
  const axis = horizontal ? "X" : "Y";
  const sign = reverse ? -1 : 1;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: color,
          transform: `translate${axis}(${sign * t}%)`,
        }}
      />
    </AbsoluteFill>
  );
};
