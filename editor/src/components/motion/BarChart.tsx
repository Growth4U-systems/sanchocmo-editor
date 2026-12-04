import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseBars } from "../../utils/parseStructuredData";
import { TransformBox, scaledFont, CARD_SURFACE, motionCardBackground } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

const BAR_COLORS = [colors.accent, colors.primary, colors.secondary, colors.amber, colors.coral];

export type BarChartProps = TypographyProps & {
  titulo?: string;
  datos?: unknown;
  sufijo?: string;
  colorFondo?: string;
  colorTitulo?: string;
  colorTexto?: string;
  colorBarras?: string;
  mostrarValores?: boolean;
  posicion?: BoxPosicion;
};

export const BarChart: React.FC<BarChartProps> = ({
  titulo = "Resultados del equipo",
  datos = "Enero|45\nFebrero|62\nMarzo|78\nAbril|91",
  sufijo = "%",
  colorFondo,
  colorTitulo,
  colorTexto,
  colorBarras,
  mostrarValores = true,
  fontSize = 11,
  fontSizeSecundario = 24,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const bars = parseBars(datos);
  const maxVal = Math.max(...bars.map(b => b.value), 1);

  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{
        ...CARD_SURFACE,
        opacity: opacity * exitOpacity,
        background: motionCardBackground(colorFondo, "rgba(15,23,42,0.95)"),
        borderRadius: 16,
        padding: "1.5em 1.75em",
      }}>
        {titulo && (
          <div style={{
            fontFamily: fonts.display,
            fontSize: scaledFont(1, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 24)),
            fontWeight: 700, color: colorTitulo ?? colors.cream,
            marginBottom: "0.8em", textAlign: "center",
          }}>{titulo}</div>
        )}
        <div style={{ display: "flex", alignItems: "flex-end", gap: "0.6em", flex: 1, minHeight: "40%" }}>
          {bars.map((bar, i) => {
            const delay = i * 6;
            const grow = spring({
              frame: Math.max(0, frame - delay),
              fps, from: 0, to: bar.value / maxVal,
              config: { damping: 20, stiffness: 70 },
            });
            const barColor = bar.color ?? colorBarras ?? BAR_COLORS[i % BAR_COLORS.length];
            const displayVal = Math.round(grow * bar.value);
            return (
              <div key={i} style={{
                flex: 1, minWidth: 0, display: "flex", flexDirection: "column",
                alignItems: "center", gap: "0.3em", height: "100%",
                justifyContent: "flex-end",
              }}>
                {/* minWidth:0 (fix real, T04): sin esto, una etiqueta con una palabra
                    larga forzaba a su columna a ser más ancha que su 1/N de espacio
                    justo, y como las columnas no envuelven a otra fila, la barra final
                    quedaba recortada fuera de la tarjeta (confirmado con render real). */}
                {mostrarValores && (
                  <span style={{
                    fontFamily: ff, fontSize: scaledFont(0.5, scaleOpts({ escalaTipografia, fontSize }, fontSize, 13)),
                    fontWeight: 700, color: barColor,
                    opacity: spring({ frame: Math.max(0, frame - delay - 4), fps, from: 0, to: 1, config: { damping: 18, stiffness: 120 } }),
                  }}>{displayVal}{sufijo}</span>
                )}
                <div style={{
                  width: "100%", height: `${grow * 100}%`,
                  minHeight: grow > 0 ? 4 : 0,
                  background: barColor,
                  borderRadius: "6px 6px 2px 2px",
                }} />
                <span style={{
                  fontFamily: ff, fontSize: scaledFont(0.45, scaleOpts({ escalaTipografia, fontSize }, fontSize, 11)),
                  fontWeight: 600,
                  color: colorTexto ?? colors.secondary,
                  textAlign: "center", lineHeight: 1.2,
                }}>{bar.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </TransformBox>
  );
};
