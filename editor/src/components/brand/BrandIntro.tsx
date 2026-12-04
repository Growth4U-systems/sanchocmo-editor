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

export const introSchema = z.object({
  mostrarTagline: z.boolean().describe("Mostrar el eslogan de la marca (Ajustes → Marca)"),
});

export type IntroProps = z.infer<typeof introSchema>;

export const BrandIntro: React.FC<IntroProps> = ({ mostrarTagline = true }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { colors, logoSrc, tagline, name } = useBrand();
  const showTagline = Boolean(mostrarTagline && (tagline || name));

  const logoScale = spring({
    frame,
    fps,
    from: 0.75,
    to: 1,
    config: { damping: 14, stiffness: 80 },
  });

  const logoOpacity = interpolate(frame, [0, 20], [0, 1], {
    extrapolateRight: "clamp",
  });

  const taglineOpacity = interpolate(frame, [35, 55], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const taglineY = interpolate(frame, [35, 55], [16, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const accentScaleX = interpolate(frame, [50, 70], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: colors.charcoal,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
      }}
    >
      <div style={{ opacity: logoOpacity, transform: `scale(${logoScale})` }}>
        <Img
          src={logoSrc}
          style={{ width: 320, height: "auto" }}
        />
      </div>

      <div
        style={{
          width: 200,
          height: 3,
          backgroundColor: colors.accent,
          transformOrigin: "left center",
          transform: `scaleX(${accentScaleX})`,
          borderRadius: 2,
        }}
      />

      {showTagline && (
        <p
          style={{
            fontFamily,
            fontSize: 22,
            fontWeight: 400,
            color: colors.cream,
            letterSpacing: "0.18em",
            textTransform: "uppercase",
            margin: 0,
            opacity: taglineOpacity,
            transform: `translateY(${taglineY}px)`,
          }}
        >
          {tagline || name}
        </p>
      )}
    </AbsoluteFill>
  );
};
