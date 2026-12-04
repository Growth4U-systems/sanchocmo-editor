import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors } from "../../brand";
import { TransformBox, scaledFont, scaledSize, FILL_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type BadgeProps = TypographyProps & {
  texto?: string;
  emoji?: string;
  estilo?: "solid" | "outline" | "ghost";
  tamano?: "sm" | "md" | "lg";
  posicion?: BoxPosicion;
  colorFondo?: string;
  colorTexto?: string;
  colorBorde?: string;
};

const SIZE_MULT = { sm: 0.85, md: 1, lg: 1.25 };

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex.trim());
  if (!m) return null;
  return { r: parseInt(m[1], 16), g: parseInt(m[2], 16), b: parseInt(m[3], 16) };
}

function withAlpha(color: string, alpha: number): string {
  const rgb = hexToRgb(color);
  if (!rgb) return color;
  return `rgba(${rgb.r},${rgb.g},${rgb.b},${alpha})`;
}

function neonGlow(color: string, intensity: number) {
  const i = intensity;
  return {
    textShadow: `0 0 ${4 * i}px ${color}, 0 0 ${12 * i}px ${color}, 0 0 ${26 * i}px ${withAlpha(color, 0.55)}`,
    boxShadow: [
      `0 0 ${3 * i}px ${color}`,
      `0 0 ${10 * i}px ${withAlpha(color, 0.8)}`,
      `0 0 ${24 * i}px ${withAlpha(color, 0.45)}`,
      `inset 0 0 ${10 * i}px ${withAlpha(color, 0.14)}`,
    ].join(", "),
  };
}

export const Badge: React.FC<BadgeProps> = ({
  texto = "NUEVO",
  emoji = "✨",
  estilo = "solid",
  tamano = "md",
  colorFondo,
  colorTexto,
  colorBorde,
  fontSize,
  iconSize,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const pop = spring({ frame, fps, from: 0.5, to: 1, config: { damping: 12, stiffness: 200 } });
  const opacity = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 10, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  const pulse = 0.82 + 0.18 * Math.sin(frame * 0.2);
  const flicker = frame % 47 === 0 ? 0.9 : frame % 113 === 0 ? 0.85 : 1;
  const glowIntensity = pulse * flicker;

  const neon = colorBorde ?? colors.accent;
  const text = colorTexto ?? neon;
  const glow = neonGlow(neon, glowIntensity);
  const presetMult = SIZE_MULT[tamano];
  const textSize = scaledFont(presetMult, scaleOpts({ escalaTipografia, fontSize }, fontSize, 16));
  const emojiSz = scaledSize(1.1, scaleOpts({ escalaTipografia, iconSize }, iconSize, 20));

  const pillStyle: React.CSSProperties = estilo === "outline"
    ? {
      background: colorFondo ?? "rgba(0,0,0,0.6)",
      border: `0.14em solid ${neon}`,
      color: text,
      ...glow,
    }
    : estilo === "ghost"
      ? {
        background: colorFondo ?? withAlpha(neon, 0.08),
        border: `0.1em solid ${withAlpha(neon, 0.45)}`,
        color: text,
        textShadow: glow.textShadow,
        boxShadow: `0 0 ${14 * glowIntensity}px ${withAlpha(neon, 0.35)}, inset 0 0 ${8 * glowIntensity}px ${withAlpha(neon, 0.1)}`,
      }
      : {
        background: colorFondo ?? "rgba(0,0,0,0.82)",
        border: `0.12em solid ${neon}`,
        color: text,
        ...glow,
      };

  return (
    <TransformBox posicion={posicion}>
      <div style={{
        ...FILL_SURFACE,
        opacity: opacity * exitOpacity,
        transform: `scale(${pop})`,
        display: "flex", alignItems: "center", justifyContent: "center",
        gap: "0.4em",
        fontFamily: ff, fontSize: textSize, fontWeight: 800, letterSpacing: "0.1em",
        textTransform: "uppercase", borderRadius: 999,
        padding: "10% 14%",
        backdropFilter: "blur(6px)",
        WebkitBackdropFilter: "blur(6px)",
        ...pillStyle,
      }}>
        {emoji && (
          <span style={{
            fontSize: emojiSz,
            lineHeight: 1,
            flexShrink: 0,
            filter: `drop-shadow(0 0 ${6 * glowIntensity}px ${neon})`,
          }}>
            {emoji}
          </span>
        )}
        <span style={{
          whiteSpace: "normal",
          overflow: "hidden",
          textOverflow: "ellipsis",
          textAlign: "center",
          wordBreak: "break-word",
          lineHeight: 1.2,
        }}>{texto}</span>
      </div>
    </TransformBox>
  );
};
