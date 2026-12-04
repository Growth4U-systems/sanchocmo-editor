import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseBars } from "../../utils/parseStructuredData";
import { TransformBox, scaledFont, CARD_SURFACE, motionCardBackground } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type AreaChartProps = TypographyProps & {
  titulo?: string;
  datos?: unknown;
  colorFondo?: string;
  colorTitulo?: string;
  colorTexto?: string;
  colorArea?: string;
  posicion?: BoxPosicion;
};

export const AreaChart: React.FC<AreaChartProps> = ({
  titulo = "Crecimiento",
  datos = "Ene|20\nFeb|32\nMar|28\nAbr|45\nMay|52\nJun|68\nJul|74\nAgo|88",
  colorFondo,
  colorTitulo,
  colorTexto,
  colorArea,
  fontSize = 11,
  fontSizeSecundario = 24,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const points = parseBars(datos);
  const maxVal = Math.max(...points.map((p) => p.value), 1);
  const w = 100;
  const h = 56;
  const pad = 8;
  const fill = colorArea ?? colors.primary;

  const coords = points.map((p, i) => {
    const x = pad + (i / Math.max(points.length - 1, 1)) * (w - pad * 2);
    const y = h - pad - (p.value / maxVal) * (h - pad * 2);
    return { x, y, label: p.label };
  });

  const linePts = coords.map((c) => `${c.x},${c.y}`).join(" ");
  const areaPts = [
    `${pad},${h - pad}`,
    ...coords.map((c) => `${c.x},${c.y}`),
    `${w - pad},${h - pad}`,
  ].join(" ");

  const reveal = interpolate(frame, [0, Math.min(45, durationInFrames - 15)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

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
              marginBottom: "0.5em",
              textAlign: "center",
            }}
          >
            {titulo}
          </div>
        ) : null}
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", flex: 1, minHeight: 0 }} preserveAspectRatio="none">
          <defs>
            <linearGradient id="aeAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={fill} stopOpacity={0.75} />
              <stop offset="100%" stopColor={fill} stopOpacity={0.05} />
            </linearGradient>
            <clipPath id="aeAreaClip">
              <rect x={0} y={0} width={w * reveal} height={h} />
            </clipPath>
          </defs>
          <g clipPath="url(#aeAreaClip)">
            <polygon points={areaPts} fill="url(#aeAreaGrad)" />
            <polyline
              points={linePts}
              fill="none"
              stroke={colors.accent}
              strokeWidth={1.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        </svg>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.35em" }}>
          {points.map((p, i) => (
            <span
              key={i}
              // minWidth:0 (fix real, T04): mismo bug que LineChart — sin esto la
              // última etiqueta se salía por el borde derecho de la tarjeta.
              style={{
                flex: 1,
                minWidth: 0,
                textAlign: "center",
                fontFamily: ff,
                fontSize: scaledFont(0.4, scaleOpts({ escalaTipografia, fontSize }, fontSize, 11)),
                fontWeight: 600,
                color: colorTexto ?? colors.secondary,
              }}
            >
              {p.label}
            </span>
          ))}
        </div>
      </div>
    </TransformBox>
  );
};
