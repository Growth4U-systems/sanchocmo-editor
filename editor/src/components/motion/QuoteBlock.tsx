import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { TransformBox, scaledFont, textLengthFactor, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type QuoteBlockProps = TypographyProps & {
  texto?: string;
  autor?: string;
  colorTexto?: string;
  colorAutor?: string;
  colorComillas?: string;
  colorFondo?: string;
  colorBorde?: string;
  posicion?: BoxPosicion;
};

export const QuoteBlock: React.FC<QuoteBlockProps> = ({
  texto = "La formación correcta cambia cómo vendes.",
  autor = "",
  fontSize = 36,
  colorTexto,
  colorAutor,
  colorComillas,
  colorFondo,
  colorBorde,
  escalaTipografia,
  fontSizeSecundario,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const slideY = spring({ frame, fps, from: 4, to: 0, config: { damping: 20, stiffness: 100 } });
  const scale = spring({ frame, fps, from: 0.92, to: 1, config: { damping: 16, stiffness: 140 } });
  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 14, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  // Cita de ejemplo corta; una cita real más larga al mismo tamaño fijo
  // puede desbordar la tarjeta (altura fija, sin autoescalado por texto).
  const textFactor = textLengthFactor(texto, 45);

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{
        ...CARD_SURFACE,
        opacity: opacity * exitOpacity,
        transform: `translateY(${slideY}%) scale(${scale})`,
        background: colorFondo ?? "rgba(15,23,42,0.9)",
        borderRadius: 16,
        borderLeft: `0.2em solid ${colorBorde ?? colors.accent}`,
        padding: "1em 1.4em",
        position: "relative",
        justifyContent: "center",
      }}>
        <span style={{
          position: "absolute", top: "-0.2em", left: "0.6em",
          fontFamily: fonts.display,
          fontSize: scaledFont(2.2, scaleOpts({ escalaTipografia, fontSize }, fontSize ? fontSize * 2.2 : undefined, 36)),
          fontWeight: 700, lineHeight: 1,
          color: colorComillas ?? colors.accent, opacity: 0.85,
        }}>"</span>
        <p style={{
          fontFamily: ff, fontSize: scaledFont(1, scaleOpts({ escalaTipografia, fontSize }, (fontSize ?? 36) * textFactor, 36)),
          fontWeight: 600, fontStyle: "italic",
          color: colorTexto ?? colors.cream, margin: 0, lineHeight: 1.35,
          paddingTop: "0.4em",
          wordBreak: "break-word",
        }}>{texto}</p>
        {autor && (
          <p style={{
            fontFamily: ff, fontSize: scaledFont(0.65, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 18)),
            fontWeight: 500,
            color: colorAutor ?? colors.secondary, margin: "0.6em 0 0", textAlign: "right",
          }}>— {autor}</p>
        )}
      </div>
    </TransformBox>
  );
};
