import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseBars } from "../../utils/parseStructuredData";
import { TransformBox, scaledFont, CARD_SURFACE, motionCardBackground } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";
import { chartColorAt } from "./chartPalette";

export type PieChartProps = TypographyProps & {
  titulo?: string;
  datos?: unknown;
  colorFondo?: string;
  colorTitulo?: string;
  colorTexto?: string;
  mostrarLeyenda?: boolean;
  posicion?: BoxPosicion;
};

export const PieChart: React.FC<PieChartProps> = ({
  titulo = "Distribución",
  datos = "Producto A|35\nProducto B|25\nProducto C|20\nProducto D|12\nProducto E|8",
  colorFondo,
  colorTitulo,
  colorTexto,
  mostrarLeyenda = true,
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
  const cx = 50;
  const cy = 42;
  const radius = 28;
  const circumference = 2 * Math.PI * radius;

  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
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
              marginBottom: "0.4em",
              textAlign: "center",
            }}
          >
            {titulo}
          </div>
        ) : null}
        <svg viewBox="0 0 100 78" style={{ width: "100%", flex: 1, minHeight: 0 }}>
          {segs.map((seg, i) => {
            const segLen = (seg.value / total) * circumference;
            const current = offset;
            offset += segLen;
            const progress = interpolate(frame, [i * 8, 14 + i * 8], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const animated = segLen * progress;
            return (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={radius}
                fill="none"
                stroke={seg.color ?? chartColorAt(i)}
                strokeWidth={18}
                strokeDasharray={`${animated} ${circumference - animated}`}
                strokeDashoffset={-current}
                transform={`rotate(-90 ${cx} ${cy})`}
              />
            );
          })}
          <circle cx={cx} cy={cy} r={14} fill={colorFondo ?? colors.teal} />
        </svg>
        {mostrarLeyenda ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45em 0.9em", justifyContent: "center" }}>
            {segs.map((seg, i) => {
              const legOp = interpolate(frame, [6 + i * 8, 14 + i * 8], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              });
              return (
                <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 6, opacity: legOp }}>
                  {/* flex-start, no center (fix real, T04): con una etiqueta larga que
                      envuelve a 2 líneas, el punto de color quedaba flotando entre
                      ambas líneas en vez de anclado a la primera — mismo bug ya
                      confirmado y corregido en AlertBanner/ProfileCard. */}
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: "50%",
                      background: seg.color ?? chartColorAt(i),
                      flexShrink: 0,
                      marginTop: "0.4em",
                    }}
                  />
                  <span
                    style={{
                      fontFamily: ff,
                      fontSize: scaledFont(0.45, scaleOpts({ escalaTipografia, fontSize }, fontSize, 12)),
                      fontWeight: 600,
                      color: colorTexto ?? colors.secondary,
                    }}
                  >
                    {seg.label} ({Math.round((seg.value / total) * 100)}%)
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </TransformBox>
  );
};
