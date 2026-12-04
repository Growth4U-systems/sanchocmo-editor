import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { TransformBox, scaledFont, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion, type BoxAlineacionH } from "./typography";

export type CustomOverlayProps = TypographyProps & {
  texto?: string;
  color?: string;
  fondo?: string;
  alineacion?: BoxAlineacionH;
  posicion?: BoxPosicion;
  negrita?: boolean;
  bordeColor?: string;
};

export const CustomOverlay: React.FC<CustomOverlayProps> = ({
  texto = "",
  fontSize = 42,
  color = "#F8FAFC",
  fondo = "rgba(22,22,26,0.85)",
  alineacion = "center",
  posicion = "center",
  negrita = true,
  bordeColor = "#22D3EE",
  escalaTipografia,
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const opacity = interpolate(frame, [0, 12, durationInFrames - 10, durationInFrames], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <TransformBox posicion={posicion}>
      <div
        style={{
          ...CARD_SURFACE,
          opacity,
          background: fondo,
          borderLeft: `0.15em solid ${bordeColor}`,
          borderRadius: 10,
          padding: "0.8em 1.2em",
          textAlign: alineacion,
          justifyContent: "center",
        }}
      >
        <p
          style={{
            margin: 0,
            fontFamily: ff,
            fontSize: scaledFont(1, scaleOpts({ escalaTipografia, fontSize }, fontSize, 42)),
            fontWeight: negrita ? 700 : 500,
            color,
            lineHeight: 1.35,
            whiteSpace: "pre-wrap",
          }}
        >
          {texto}
        </p>
      </div>
    </TransformBox>
  );
};
