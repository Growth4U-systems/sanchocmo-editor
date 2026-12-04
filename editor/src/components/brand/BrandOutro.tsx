import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { z } from "zod";
import { resolveFontFamily } from "../../brand/googleFonts";
import { useBrand } from "../../brand";

const fontFamily = resolveFontFamily();

export const outroSchema = z.object({
  urlWeb: z.string().describe("URL que aparece en pantalla"),
  textoCta: z.string().describe("Texto del botón de llamada a la acción"),
});

export type OutroProps = z.infer<typeof outroSchema>;

export const BrandOutro: React.FC<Partial<OutroProps>> = ({
  urlWeb,
  textoCta = "Suscríbete",
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { colors, logoSrc, web, name } = useBrand();
  const webText = (urlWeb ?? "").trim() || web || name;

  const logoOpacity = interpolate(frame, [0, 25], [0, 1], {
    extrapolateRight: "clamp",
  });

  const logoScale = spring({
    frame,
    fps,
    from: 0.85,
    to: 1,
    config: { damping: 16, stiffness: 90 },
  });

  const ctaOpacity = interpolate(frame, [30, 50], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const ctaY = interpolate(frame, [30, 50], [20, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const pillOpacity = interpolate(frame, [50, 65], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const pillScale = spring({
    frame: Math.max(0, frame - 50),
    fps,
    from: 0.9,
    to: 1,
    config: { damping: 20, stiffness: 120 },
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: colors.charcoal,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 36,
      }}
    >
      <div style={{ opacity: logoOpacity, transform: `scale(${logoScale})` }}>
        <Img
          src={logoSrc}
          style={{ width: 280, height: "auto" }}
        />
      </div>

      <div
        style={{
          width: 60,
          height: 2,
          backgroundColor: colors.accent,
          borderRadius: 2,
          opacity: ctaOpacity,
        }}
      />

      <p
        style={{
          fontFamily,
          fontSize: 28,
          fontWeight: 500,
          color: colors.cream,
          letterSpacing: "0.06em",
          margin: 0,
          opacity: ctaOpacity,
          transform: `translateY(${ctaY}px)`,
        }}
      >
        {webText}
      </p>

      <div
        style={{
          opacity: pillOpacity,
          transform: `scale(${pillScale})`,
          backgroundColor: colors.accent,
          paddingInline: 40,
          paddingBlock: 16,
          borderRadius: 100,
        }}
      >
        <span
          style={{
            fontFamily,
            fontSize: 22,
            fontWeight: 700,
            color: colors.text,
            letterSpacing: "0.04em",
          }}
        >
          {textoCta}
        </span>
      </div>
    </AbsoluteFill>
  );
};
