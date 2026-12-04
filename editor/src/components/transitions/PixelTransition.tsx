import { AbsoluteFill, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

const PIXEL_COLORS = [colors.primary, colors.accent, colors.teal, colors.secondary, colors.charcoal];

/** Transición mosaico: píxeles de marca cubren y luego revelan. */
export const PixelTransition: React.FC<{
  durationInFrames?: number;
  color?: string;
}> = ({ color }) => {
  const frame = useCurrentFrame();
  const { width, height, durationInFrames } = useVideoConfig();
  const pixelSize = 48;
  const cols = Math.ceil(width / pixelSize);
  const rows = Math.ceil(height / pixelSize);
  const mid = durationInFrames / 2;
  const coverPhase = frame < mid;

  const cells: { x: number; y: number; color: string; key: string }[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const seed = `${x}-${y}`;
      const delay = Math.floor(random(seed) * (mid * 0.85));
      const visible = coverPhase ? frame > delay : frame < mid + (mid - delay);
      if (!visible) continue;
      const paletteIdx = Math.floor(random(`${seed}-c`) * PIXEL_COLORS.length);
      cells.push({
        x: x * pixelSize,
        y: y * pixelSize,
        color: color || PIXEL_COLORS[paletteIdx],
        key: seed,
      });
    }
  }

  const globalOp = interpolate(frame, [durationInFrames - 4, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden", opacity: globalOp }}>
      {cells.map((c) => (
        <div
          key={c.key}
          style={{
            position: "absolute",
            left: c.x,
            top: c.y,
            width: pixelSize,
            height: pixelSize,
            backgroundColor: c.color,
          }}
        />
      ))}
    </AbsoluteFill>
  );
};
