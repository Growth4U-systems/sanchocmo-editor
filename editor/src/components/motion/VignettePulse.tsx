import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

export type VignettePulseProps = {
  intensidad?: number;
  color?: string;
};

/** Viñeta pulsante — oscurece bordes sin tapar el centro. */
export const VignettePulse: React.FC<VignettePulseProps> = ({
  intensidad = 0.7,
  color = colors.charcoal,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const pulse = 0.55 + Math.sin(frame / 14) * 0.2;
  const fade =
    interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" }) *
    interpolate(frame, [durationInFrames - 10, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
  const strength = intensidad * pulse * fade;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        background: `radial-gradient(ellipse at center, transparent 35%, ${hexAlpha(color, strength)} 100%)`,
      }}
    />
  );
};

function hexAlpha(hex: string, a: number): string {
  const n = Math.max(0, Math.min(1, a));
  if (hex.startsWith("#") && hex.length === 7) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${n})`;
  }
  return `rgba(44,43,43,${n})`;
}
