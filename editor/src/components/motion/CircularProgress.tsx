import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { TransformBox, scaledFont, textLengthFactor, CARD_SURFACE, motionCardBackground } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type CircularProgressProps = TypographyProps & {
  titulo?: string;
  valor?: number;
  sufijo?: string;
  label?: string;
  colorFondo?: string;
  colorTitulo?: string;
  colorTexto?: string;
  colorAnillo?: string;
  colorTrack?: string;
  posicion?: BoxPosicion;
};

export const CircularProgress: React.FC<CircularProgressProps> = ({
  titulo = "Completado",
  valor = 78,
  sufijo = "%",
  label = "del objetivo",
  colorFondo,
  colorTitulo,
  colorTexto,
  colorAnillo,
  colorTrack,
  fontSize = 14,
  fontSizeSecundario = 22,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const target = Math.max(0, Math.min(100, Number(valor) || 0));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const progress = interpolate(frame, [0, Math.min(55, durationInFrames - 12)], [0, target], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const offset = circumference - (progress / 100) * circumference;
  const pulse = 1 + Math.sin(frame / 12) * 0.02;
  const opacity = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const ring = colorAnillo ?? colors.accent;
  const track = colorTrack ?? "rgba(248,250,252,0.12)";
  const labelFactor = textLengthFactor(label, 16);

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div
        style={{
          ...CARD_SURFACE,
          opacity: opacity * exitOpacity,
          background: motionCardBackground(colorFondo, "rgba(15,23,42,0.95)"),
          borderRadius: 16,
          padding: "1.25em",
          alignItems: "center",
          justifyContent: "center",
          transform: `scale(${pulse})`,
        }}
      >
        {titulo ? (
          <div
            style={{
              fontFamily: fonts.display,
              fontSize: scaledFont(0.95, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 22)),
              fontWeight: 700,
              color: colorTitulo ?? colors.cream,
              marginBottom: "0.5em",
              textAlign: "center",
            }}
          >
            {titulo}
          </div>
        ) : null}
        <div style={{ position: "relative", width: "70%", aspectRatio: "1", maxHeight: "70%" }}>
          <svg viewBox="0 0 100 100" style={{ width: "100%", height: "100%", transform: "rotate(-90deg)" }}>
            <defs>
              <linearGradient id="aeRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor={ring} />
                <stop offset="100%" stopColor={colors.primary} />
              </linearGradient>
            </defs>
            <circle cx={50} cy={50} r={radius} fill="none" stroke={track} strokeWidth={8} />
            <circle
              cx={50}
              cy={50}
              r={radius}
              fill="none"
              stroke="url(#aeRingGrad)"
              strokeWidth={8}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
            />
          </svg>
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                fontFamily: fonts.display,
                fontSize: scaledFont(1.6, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 36)),
                fontWeight: 800,
                color: colors.cream,
                lineHeight: 1,
              }}
            >
              {Math.round(progress)}
              {sufijo}
            </div>
            {label ? (
              // maxWidth+textAlign (fix real, T04): el texto no tenía ningún límite de
              // ancho dentro del círculo y se salía por fuera del anillo con etiquetas
              // largas (confirmado con render real); textLengthFactor además reduce el
              // tamaño cuando el texto es largo, mismo patrón ya probado en otros bloques.
              <div
                style={{
                  fontFamily: ff,
                  fontSize: scaledFont(0.5, scaleOpts({ escalaTipografia, fontSize }, fontSize * labelFactor, 14)),
                  fontWeight: 600,
                  color: colorTexto ?? colors.secondary,
                  marginTop: 4,
                  maxWidth: "62%",
                  textAlign: "center",
                  lineHeight: 1.25,
                }}
              >
                {label}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </TransformBox>
  );
};
