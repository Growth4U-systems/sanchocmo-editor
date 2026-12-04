import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

export type FilmBurnProps = {
  intensidad?: number;
  colorCalido?: string;
  colorClaro?: string;
};

/** Light-leak / film burn overlay con colores de marca. */
export const FilmBurn: React.FC<FilmBurnProps> = ({
  intensidad = 0.75,
  colorCalido = colors.amber,
  colorClaro = colors.coral,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const peak = interpolate(
    frame,
    [0, durationInFrames * 0.45, durationInFrames],
    [0, intensidad, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  const x1 = 50 + Math.sin(frame * 0.05) * 28;
  const y1 = 50 + Math.cos(frame * 0.04) * 18;
  const x2 = 50 + Math.sin(frame * 0.07 + 2) * 22;
  const y2 = 50 + Math.cos(frame * 0.06 + 1) * 26;
  const x3 = 50 + Math.sin(frame * 0.03 + 4) * 18;
  const y3 = 50 + Math.cos(frame * 0.08 + 3) * 14;

  return (
    <AbsoluteFill style={{ pointerEvents: "none", mixBlendMode: "screen" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(circle at ${x1}% ${y1}%, ${hexAlpha(colorClaro, peak * 0.7)}, transparent 60%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(circle at ${x2}% ${y2}%, ${hexAlpha(colorCalido, peak * 0.55)}, transparent 50%)`,
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(circle at ${x3}% ${y3}%, ${hexAlpha(colors.cream, peak * 0.28)}, transparent 40%)`,
        }}
      />
    </AbsoluteFill>
  );
};

function hexAlpha(hex: string, a: number): string {
  const n = Math.max(0, Math.min(1, a));
  if (hex.startsWith("#") && (hex.length === 7 || hex.length === 4)) {
    const full =
      hex.length === 4
        ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`
        : hex;
    const r = parseInt(full.slice(1, 3), 16);
    const g = parseInt(full.slice(3, 5), 16);
    const b = parseInt(full.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${n})`;
  }
  return hex;
}
