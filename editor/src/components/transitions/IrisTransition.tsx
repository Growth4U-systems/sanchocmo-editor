import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

/** Iris circular: cierra y abre sobre color de marca. */
export const IrisTransition: React.FC<{
  durationInFrames?: number;
  color?: string;
}> = ({ color = colors.charcoal }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const mid = durationInFrames / 2;
  // hole radius: 100% open → 0 closed → 100% open
  const hole =
    frame <= mid
      ? interpolate(frame, [0, mid], [100, 0], { extrapolateRight: "clamp" })
      : interpolate(frame, [mid, durationInFrames], [0, 100], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        backgroundColor: color,
        WebkitMaskImage: `radial-gradient(circle at 50% 50%, transparent ${hole}%, black ${hole + 0.5}%)`,
        maskImage: `radial-gradient(circle at 50% 50%, transparent ${hole}%, black ${hole + 0.5}%)`,
      }}
    />
  );
};
