import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseBars } from "../../utils/parseStructuredData";
import { TransformBox, scaledFont, textLengthFactor, CARD_SURFACE, motionCardBackground } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";
import { chartColorAt } from "./chartPalette";

export type DonutChartProps = TypographyProps & {
  titulo?: string;
  datos?: unknown;
  metricaCentro?: string;
  labelCentro?: string;
  colorFondo?: string;
  colorTitulo?: string;
  colorTexto?: string;
  colorAnillo?: string;
  posicion?: BoxPosicion;
};

export const DonutChart: React.FC<DonutChartProps> = ({
  titulo = "KPIs del mes",
  datos = "Completado|62\nEn curso|23\nPendiente|15",
  metricaCentro,
  labelCentro = "Total",
  colorFondo,
  colorTitulo,
  colorTexto,
  colorAnillo,
  fontSize = 12,
  fontSizeSecundario = 24,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const segs = parseBars(datos);
  const total = segs.reduce((s, x) => s + x.value, 0) || 1;
  const centerValue = metricaCentro ?? String(Math.round(total));
  const labelFactor = textLengthFactor(labelCentro, 10, 0.45);
  const cx = 50;
  const cy = 48;
  const radius = 30;
  const circumference = 2 * Math.PI * radius;

  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const centerScale = interpolate(frame, [20, 36], [0.85, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  let offset = 0;

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div
        style={{
          ...CARD_SURFACE,
          opacity: opacity * exitOpacity,
          background: motionCardBackground(colorFondo, "rgba(15,23,42,0.95)"),
          borderRadius: 16,
          padding: "1.25em 1.5em",
        }}
      >
        {titulo ? (
          <div
            style={{
              fontFamily: fonts.display,
              fontSize: scaledFont(1, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 24)),
              fontWeight: 700,
              color: colorTitulo ?? colors.cream,
              textAlign: "center",
              marginBottom: "0.3em",
            }}
          >
            {titulo}
          </div>
        ) : null}
        <div style={{ position: "relative", flex: 1, minHeight: 0 }}>
          <svg viewBox="0 0 100 96" style={{ width: "100%", height: "100%" }}>
            <circle
              cx={cx}
              cy={cy}
              r={radius}
              fill="none"
              stroke="rgba(248,250,252,0.1)"
              strokeWidth={12}
            />
            {segs.map((seg, i) => {
              const segLen = (seg.value / total) * circumference;
              const current = offset;
              offset += segLen;
              const progress = interpolate(frame, [i * 7, 12 + i * 7], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              });
              return (
                <circle
                  key={i}
                  cx={cx}
                  cy={cy}
                  r={radius}
                  fill="none"
                  stroke={seg.color ?? chartColorAt(i, colorAnillo)}
                  strokeWidth={12}
                  strokeLinecap="round"
                  strokeDasharray={`${segLen * progress} ${circumference}`}
                  strokeDashoffset={-current}
                  transform={`rotate(-90 ${cx} ${cy})`}
                />
              );
            })}
          </svg>
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              transform: `scale(${centerScale})`,
              pointerEvents: "none",
              paddingBottom: "8%",
            }}
          >
            <div
              style={{
                fontFamily: fonts.display,
                fontSize: scaledFont(1.35, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 28)),
                fontWeight: 800,
                color: colors.accent,
                lineHeight: 1,
              }}
            >
              {centerValue}
            </div>
            {/* maxWidth+textLengthFactor (fix real, T04): igual que en CircularProgress,
                el label del centro no tenía límite de ancho y se salía del anillo con
                texto largo (confirmado con render real). */}
            <div
              style={{
                fontFamily: ff,
                fontSize: scaledFont(0.45, scaleOpts({ escalaTipografia, fontSize }, fontSize * labelFactor, 12)),
                fontWeight: 600,
                color: colorTexto ?? colors.secondary,
                marginTop: 4,
                maxWidth: "45%",
                textAlign: "center",
                lineHeight: 1.25,
              }}
            >
              {labelCentro}
            </div>
          </div>
        </div>
      </div>
    </TransformBox>
  );
};
