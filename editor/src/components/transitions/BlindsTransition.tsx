import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

/** Persianas horizontales que cubren y abren. */
export const BlindsTransition: React.FC<{
  durationInFrames?: number;
  color?: string;
}> = ({ color = colors.primary }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const blindCount = 10;
  const mid = durationInFrames / 2;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      {Array.from({ length: blindCount }).map((_, i) => {
        const delay = i * 1.2;
        const close = interpolate(frame, [delay, mid * 0.85], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        const open = interpolate(frame, [mid + delay, durationInFrames], [1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
        const scaleY = frame < mid ? close : open;
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: `${(i / blindCount) * 100}%`,
              height: `${100 / blindCount}%`,
              backgroundColor: color,
              transformOrigin: "center center",
              transform: `scaleY(${scaleY})`,
            }}
          />
        );
      })}
    </AbsoluteFill>
  );
};
