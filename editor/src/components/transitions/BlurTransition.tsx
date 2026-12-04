import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

export const BlurTransition: React.FC<{
  durationInFrames?: number;
  color?: string;
}> = ({ color = "#000000" }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const mid = durationInFrames / 2;
  const blur = frame < mid
    ? interpolate(frame, [0, mid], [0, 24], { extrapolateRight: "clamp" })
    : interpolate(frame, [mid, durationInFrames], [24, 0], { extrapolateRight: "clamp" });

  const dimOpacity = interpolate(
    frame,
    [0, mid * 0.6, mid, mid * 1.4, durationInFrames],
    [0, 0.5, 0.85, 0.5, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill style={{ backdropFilter: `blur(${blur}px)`, WebkitBackdropFilter: `blur(${blur}px)` }} />
      <AbsoluteFill style={{ background: color, opacity: dimOpacity }} />
    </AbsoluteFill>
  );
};
