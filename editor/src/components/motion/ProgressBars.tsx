import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseBars } from "../../utils/parseStructuredData";
import { TransformBox, scaledFont, CARD_SURFACE, motionCardBackground } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";
import { chartColorAt } from "./chartPalette";

export type ProgressBarsProps = TypographyProps & {
  titulo?: string;
  datos?: unknown;
  sufijo?: string;
  colorFondo?: string;
  colorTitulo?: string;
  colorTexto?: string;
  colorBarras?: string;
  posicion?: BoxPosicion;
};

export const ProgressBars: React.FC<ProgressBarsProps> = ({
  titulo = "Habilidades del equipo",
  datos = "React|92\nTypeScript|88\nNode.js|76\nDiseño|64\nIA|81",
  sufijo = "%",
  colorFondo,
  colorTitulo,
  colorTexto,
  colorBarras,
  fontSize = 13,
  fontSizeSecundario = 24,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const bars = parseBars(datos);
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
          padding: "1.35em 1.6em",
          gap: "0.7em",
          justifyContent: "center",
        }}
      >
        {titulo ? (
          <div
            style={{
              fontFamily: fonts.display,
              fontSize: scaledFont(1, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 24)),
              fontWeight: 700,
              color: colorTitulo ?? colors.cream,
              marginBottom: "0.3em",
            }}
          >
            {titulo}
          </div>
        ) : null}
        {bars.map((bar, i) => {
          const delay = i * 5;
          const grow = spring({
            frame: Math.max(0, frame - delay),
            fps,
            from: 0,
            to: Math.max(0, Math.min(100, bar.value)) / 100,
            config: { damping: 18, stiffness: 80 },
          });
          const barColor = bar.color ?? chartColorAt(i, colorBarras);
          return (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span
                  style={{
                    fontFamily: ff,
                    fontSize: scaledFont(0.55, scaleOpts({ escalaTipografia, fontSize }, fontSize, 13)),
                    fontWeight: 700,
                    color: colorTexto ?? colors.cream,
                  }}
                >
                  {bar.label}
                </span>
                <span
                  style={{
                    fontFamily: ff,
                    fontSize: scaledFont(0.5, scaleOpts({ escalaTipografia, fontSize }, fontSize, 12)),
                    fontWeight: 700,
                    color: barColor,
                  }}
                >
                  {Math.round(grow * bar.value)}
                  {sufijo}
                </span>
              </div>
              <div
                style={{
                  height: "0.55em",
                  borderRadius: 999,
                  background: "rgba(248,250,252,0.12)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${grow * 100}%`,
                    height: "100%",
                    borderRadius: 999,
                    background: `linear-gradient(90deg, ${barColor}, ${colors.primary})`,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </TransformBox>
  );
};
