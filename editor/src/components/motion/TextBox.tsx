import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { TransformBox, scaledFont, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, boxAlignFromHorizontal, type BoxPosicion, type BoxAlineacionH } from "./typography";

export type TextBoxProps = TypographyProps & {
  texto?: string;
  color?: string;
  colorFondo?: string;
  alineacion?: "left" | "center" | "right";
  negrita?: boolean;
  cursiva?: boolean;
  bordeColor?: string;
  bordeGrosor?: number;
  bordeRadio?: number;
  paddingH?: number;
  paddingV?: number;
  letterSpacing?: number;
  lineHeight?: number;
  posicion?: BoxPosicion;
  posicionH?: BoxAlineacionH;
  fadeIn?: boolean;
  sombra?: boolean;
  fontFamily?: string;
};

export const TextBox: React.FC<TextBoxProps> = ({
  texto = "Escribe aquí…",
  fontSize,
  color = "#F8FAFC",
  colorFondo = "rgba(0,0,0,0)",
  alineacion = "center",
  negrita = false,
  cursiva = false,
  bordeColor = "transparent",
  bordeGrosor = 0,
  bordeRadio = 8,
  paddingH = 4,
  paddingV = 3,
  letterSpacing = 0,
  lineHeight = 1.4,
  posicion = "center",
  posicionH = "center",
  fadeIn = true,
  sombra = false,
  fontFamily,
  escalaTipografia,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const opacity = fadeIn
    ? interpolate(frame, [0, 10, durationInFrames - 8, durationInFrames], [0, 1, 1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 1;

  return (
    <TransformBox posicion={posicion} align={boxAlignFromHorizontal(posicionH)}>
      <div
        style={{
          ...CARD_SURFACE,
          opacity,
          background: colorFondo,
          border: bordeGrosor > 0 ? `${bordeGrosor}px solid ${bordeColor}` : "none",
          borderRadius: bordeRadio,
          padding: `${paddingV}% ${paddingH}%`,
          textAlign: alineacion,
          boxShadow: sombra ? "0 4px 24px rgba(0,0,0,0.4)" : "none",
          justifyContent: "center",
        }}
      >
        <p
          style={{
            margin: 0,
            fontFamily: ff,
            fontSize: scaledFont(1.2, scaleOpts({ escalaTipografia, fontSize }, fontSize, 36)),
            fontWeight: negrita ? 700 : 400,
            fontStyle: cursiva ? "italic" : "normal",
            color,
            lineHeight,
            letterSpacing: `${letterSpacing}em`,
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
          }}
        >
          {texto}
        </p>
      </div>
    </TransformBox>
  );
};
