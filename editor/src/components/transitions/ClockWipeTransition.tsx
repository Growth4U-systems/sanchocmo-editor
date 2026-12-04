import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

/** Barrido tipo reloj (conic) que cubre y revela. */
export const ClockWipeTransition: React.FC<{
  durationInFrames?: number;
  color?: string;
}> = ({ color = colors.teal }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const mid = durationInFrames / 2;
  const angle =
    frame < mid
      ? interpolate(frame, [0, mid], [0, 360], { extrapolateRight: "clamp" })
      : interpolate(frame, [mid, durationInFrames], [360, 720], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  // 0→360 cover, 360→720 clear (inverse mask)
  const coverAngle = Math.min(angle, 360);
  const clearAngle = Math.max(0, angle - 360);

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: color,
          WebkitMaskImage:
            clearAngle > 0
              ? `conic-gradient(from -90deg, transparent ${clearAngle}deg, black ${clearAngle}deg)`
              : `conic-gradient(from -90deg, black ${coverAngle}deg, transparent ${coverAngle}deg)`,
          maskImage:
            clearAngle > 0
              ? `conic-gradient(from -90deg, transparent ${clearAngle}deg, black ${clearAngle}deg)`
              : `conic-gradient(from -90deg, black ${coverAngle}deg, transparent ${coverAngle}deg)`,
        }}
      />
    </AbsoluteFill>
  );
};
