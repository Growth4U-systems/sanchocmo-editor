import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";

export type StarfieldProps = {
  colorFondo?: string;
  colorEstrellas?: string;
  cantidad?: number;
};

/** Fondo de estrellas en movimiento (marca: charcoal + cream/accent). */
export const Starfield: React.FC<StarfieldProps> = ({
  colorFondo = colors.charcoal,
  colorEstrellas = colors.cream,
  cantidad = 70,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames, width, height } = useVideoConfig();
  const cx = width / 2;
  const cy = height / 2;
  const n = Math.max(20, Math.min(120, Number(cantidad) || 70));
  const fade =
    interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" }) *
    interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });

  const stars = Array.from({ length: n }, (_, i) => {
    const seedAngle = ((i * 137.508) % 360) * (Math.PI / 180);
    const seedRadius = ((i * 31 + 17) % 50) / 50;
    const speed = 0.5 + ((i * 7 + 3) % 10) / 10;
    const baseSize = 1 + ((i * 13 + 5) % 3);
    const cycleLength = fps * 5;
    const progress = ((frame * speed + i * 15) % cycleLength) / cycleLength;
    const maxRadius = Math.max(cx, cy) * 1.25;
    const radius = seedRadius * 20 + progress * maxRadius;
    const x = cx + Math.cos(seedAngle) * radius;
    const y = cy + Math.sin(seedAngle) * radius;
    const size = baseSize * (1 + progress * 2);
    const opacity = Math.min(progress * 4, 1) * Math.max(1 - progress * 0.8, 0.15);
    const tint = i % 7 === 0 ? colors.accent : colorEstrellas;
    return { x, y, size, opacity, tint, key: i };
  });

  return (
    <AbsoluteFill style={{ backgroundColor: colorFondo, opacity: fade, overflow: "hidden" }}>
      {stars.map((star) => (
        <div
          key={star.key}
          style={{
            position: "absolute",
            left: star.x,
            top: star.y,
            width: star.size,
            height: star.size,
            borderRadius: "50%",
            backgroundColor: star.tint,
            opacity: star.opacity,
            transform: "translate(-50%, -50%)",
          }}
        />
      ))}
    </AbsoluteFill>
  );
};
