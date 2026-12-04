import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export const WipeTransition: React.FC<{
  durationInFrames?: number;
  color?: string;
  direction?: "left" | "right" | "top" | "bottom";
}> = ({ color = "#000000", direction = "left" }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const mid = durationInFrames / 2;

  // Phase 1: wipe IN (cover screen), Phase 2: wipe OUT (reveal screen)
  const pos1 = interpolate(frame, [0, mid], ["-100%", "0%"], { extrapolateRight: "clamp" });
  const pos2 = interpolate(frame, [mid, durationInFrames], ["0%", "100%"], { extrapolateLeft: "clamp" });
  const pos = frame < mid ? pos1 : pos2;

  const isHorizontal = direction === "left" || direction === "right";
  const isReverse = direction === "right" || direction === "bottom";

  const style: React.CSSProperties = {
    position: "absolute",
    background: color,
    ...(isHorizontal
      ? { top: 0, bottom: 0, left: 0, right: 0, transform: `translateX(${isReverse ? pos.replace("-", "") : pos})` }
      : { left: 0, right: 0, top: 0, bottom: 0, transform: `translateY(${isReverse ? pos.replace("-", "") : pos})` }
    ),
  };

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <div style={style} />
    </AbsoluteFill>
  );
};
