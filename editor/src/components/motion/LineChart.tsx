import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseBars } from "../../utils/parseStructuredData";
import { TransformBox, scaledFont, CARD_SURFACE, motionCardBackground } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";
import { chartColorAt } from "./chartPalette";

export type LineChartProps = TypographyProps & {
  titulo?: string;
  datos?: unknown;
  sufijo?: string;
  colorFondo?: string;
  colorTitulo?: string;
  colorTexto?: string;
  colorLinea?: string;
  mostrarPuntos?: boolean;
  posicion?: BoxPosicion;
};

export const LineChart: React.FC<LineChartProps> = ({
  titulo = "Evolución mensual",
  datos = "Ene|25\nFeb|40\nMar|35\nAbr|55\nMay|50\nJun|70\nJul|65\nAgo|80",
  sufijo = "",
  colorFondo,
  colorTitulo,
  colorTexto,
  colorLinea,
  mostrarPuntos = true,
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

  const coords = points.map((p, i) => {
    const x = pad + (i / Math.max(points.length - 1, 1)) * (w - pad * 2);
    const y = h - pad - (p.value / maxVal) * (h - pad * 2);
    return { x, y, ...p };
  });

  let totalLength = 0;
  for (let i = 1; i < coords.length; i++) {
    const dx = coords[i].x - coords[i - 1].x;
    const dy = coords[i].y - coords[i - 1].y;
    totalLength += Math.sqrt(dx * dx + dy * dy);
  }

  const draw = interpolate(frame, [0, Math.min(50, durationInFrames - 15)], [totalLength, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const lineColor = colorLinea ?? colors.accent;
  const poly = coords.map((c) => `${c.x},${c.y}`).join(" ");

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
              marginBottom: "0.6em",
              textAlign: "center",
            }}
          >
            {titulo}
          </div>
        ) : null}
        <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", flex: 1, minHeight: 0 }} preserveAspectRatio="none">
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = h - pad - t * (h - pad * 2);
            return (
              <line
                key={t}
                x1={pad}
                y1={y}
                x2={w - pad}
                y2={y}
                stroke="rgba(248,250,252,0.12)"
                strokeWidth={0.3}
              />
            );
          })}
          <polyline
            points={poly}
            fill="none"
            stroke={lineColor}
            strokeWidth={1.2}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={totalLength}
            strokeDashoffset={draw}
          />
          {mostrarPuntos
            ? coords.map((c, i) => {
                const appear = interpolate(frame, [8 + i * 4, 16 + i * 4], [0, 1], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                });
                return (
                  <circle
                    key={i}
                    cx={c.x}
                    cy={c.y}
                    r={1.4 * appear}
                    fill={c.color ?? chartColorAt(i, colorLinea)}
                    opacity={appear}
                  />
                );
              })
            : null}
        </svg>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.4em", gap: 4 }}>
          {points.map((p, i) => (
            <span
              key={i}
              // minWidth:0 (fix real, T04): sin esto una etiqueta larga en la última
              // columna se salía por el borde derecho de la tarjeta, recortada
              // (confirmado con render real, ocho meses con nombre completo).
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
              {sufijo ? ` ${p.value}${sufijo}` : ""}
            </span>
          ))}
        </div>
      </div>
    </TransformBox>
  );
};
