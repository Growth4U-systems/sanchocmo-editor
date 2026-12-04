import {
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import type { TitleCardProps } from "../../types";
import { TransformBox, scaledFont, textLengthFactor, FILL_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps } from "./typography";

export const TituloAnimado: React.FC<TitleCardProps & TypographyProps & {
  colorTitulo?: string;
  colorSubtitulo?: string;
  colorBarra?: string;
  colorFondo?: string;
  fontSizeTitulo?: number;
  fontSizeSubtitulo?: number;
  fontFamily?: string;
}> = ({
  title,
  subtitle,
  position = "center",
  colorScheme = "dark",
  colorTitulo,
  colorSubtitulo,
  colorBarra,
  colorFondo,
  fontSizeTitulo,
  fontSizeSubtitulo,
  fontFamily,
  escalaTipografia,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const typo = { escalaTipografia, fontSizeTitulo, fontSizeSubtitulo };
  const bodyFont = resolveFontFamily(fontFamily);
  const titleFont = !fontFamily || fontFamily === "figtree"
    ? fonts.display
    : bodyFont;

  const isDark = colorScheme === "dark";

  const slideX = spring({
    frame,
    fps,
    from: -8,
    to: 0,
    config: { damping: 18, stiffness: 100 },
  });

  const opacity = interpolate(frame, [0, 18], [0, 1], {
    extrapolateRight: "clamp",
  });

  const subtitleOpacity = interpolate(frame, [18, 36], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const subtitleY = interpolate(frame, [18, 36], [10, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const bgOpacity = interpolate(frame, [0, 12], [0, 1], {
    extrapolateRight: "clamp",
  });

  // El título/subtítulo de ejemplo del catálogo son cortos; el contenido real
  // del usuario puede ser mucho más largo al mismo tamaño de fuente fijo, así
  // que se reduce según longitud para no desbordar la caja (ver textLengthFactor).
  const titleFactor = textLengthFactor(title, 30);
  const subFactor = textLengthFactor(subtitle, 45);
  const titleSize = scaledFont(2.2, scaleOpts(typo, (fontSizeTitulo ?? 72) * titleFactor, 72));
  const subSize = scaledFont(0.85, scaleOpts(typo, (fontSizeSubtitulo ?? 28) * subFactor, 28));

  return (
    <TransformBox posicion={position}>
      <div
        style={{
          ...FILL_SURFACE,
          display: "flex",
          flexDirection: "column",
          justifyContent: position === "top" ? "flex-start" : position === "bottom" ? "flex-end" : "center",
          alignItems: "center",
          textAlign: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.3em",
            opacity: bgOpacity,
            position: "relative",
            width: "100%",
            maxWidth: "100%",
          }}
        >
        <div
          style={{
            width: "0.15em",
            height: "100%",
            backgroundColor: colorBarra ?? colors.accent,
            position: "absolute",
            left: "-0.5em",
            top: 0,
            borderRadius: 4,
          }}
        />

        <div
          style={{
            position: "absolute",
            inset: "-0.5em -0.8em",
            backgroundColor: colorFondo ?? (isDark ? "rgba(29, 29, 27, 0.85)" : "rgba(248,250,252, 0.90)"),
            borderRadius: 8,
          }}
        />

        <h2
          style={{
            position: "relative",
            fontFamily: titleFont,
            fontSize: titleSize,
            fontWeight: 700,
            lineHeight: 1.1,
            margin: 0,
            color: colorTitulo ?? (isDark ? colors.cream : colors.text),
            transform: `translateX(${slideX}%)`,
            opacity,
            letterSpacing: "-0.01em",
          }}
        >
          {title}
        </h2>

        {subtitle && (
          <p
            style={{
              position: "relative",
              fontFamily: bodyFont,
              fontSize: subSize,
              fontWeight: 400,
              margin: 0,
              color: colorSubtitulo ?? (isDark ? colors.secondary : colors.charcoal),
              opacity: subtitleOpacity,
              transform: `translateY(${subtitleY}%)`,
            }}
          >
            {subtitle}
          </p>
        )}
        </div>
      </div>
    </TransformBox>
  );
};
