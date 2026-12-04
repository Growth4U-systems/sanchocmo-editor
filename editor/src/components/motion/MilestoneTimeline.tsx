import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseMilestones } from "../../utils/parseStructuredData";
import { TransformBox, scaledFont, scaledSize, CARD_SURFACE, motionCardBackground } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type MilestoneTimelineProps = TypographyProps & {
  titulo?: string;
  hitos?: unknown;
  activo?: number;
  colorFondo?: string;
  colorTitulo?: string;
  colorTexto?: string;
  colorLinea?: string;
  colorActivo?: string;
  colorInactivo?: string;
  posicion?: BoxPosicion;
};

export const MilestoneTimeline: React.FC<MilestoneTimelineProps> = ({
  titulo = "Tu recorrido",
  hitos = "Inicio|Bienvenida\nFundamentos|Técnicas base\nPráctica|Casos reales\nCertificación|Examen final",
  activo = 2,
  colorFondo,
  colorTitulo,
  colorTexto,
  colorLinea,
  colorActivo,
  colorInactivo,
  fontSize = 13,
  fontSizeSecundario = 22,
  iconSize = 28,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const items = parseMilestones(hitos);
  const activeIdx = Math.min(Math.max(0, activo - 1), Math.max(0, items.length - 1));

  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  const lineProgress = spring({
    frame: Math.max(0, frame - 8),
    fps, from: 0,
    to: items.length > 1 ? activeIdx / (items.length - 1) : 1,
    config: { damping: 22, stiffness: 60 },
  });

  const activeColor = colorActivo ?? colors.accent;
  const inactiveColor = colorInactivo ?? "rgba(255,255,255,0.25)";
  const lineColor = colorLinea ?? "rgba(255,255,255,0.15)";

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{
        ...CARD_SURFACE,
        opacity: opacity * exitOpacity,
        background: motionCardBackground(colorFondo),
        borderRadius: 16,
        padding: "1.5em 1.75em",
        justifyContent: "center",
      }}>
        {titulo && (
          <div style={{
            fontFamily: fonts.display,
            fontSize: scaledFont(0.95, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 22)),
            fontWeight: 700, textAlign: "center",
            color: colorTitulo ?? colors.cream, marginBottom: "1em",
          }}>{titulo}</div>
        )}
        <div style={{ position: "relative", padding: "0 0.4em" }}>
          <div style={{
            position: "absolute", top: "0.7em", left: "1.2em", right: "1.2em", height: "0.12em",
            background: lineColor, borderRadius: 2,
          }} />
          <div style={{
            position: "absolute", top: "0.7em", left: "1.2em", height: "0.12em",
            width: `calc((100% - 2.4em) * ${lineProgress})`,
            background: activeColor, borderRadius: 2,
          }} />
          <div style={{ display: "flex", justifyContent: "space-between", position: "relative" }}>
            {items.map((item, i) => {
              const delay = i * 7;
              const dotScale = spring({
                frame: Math.max(0, frame - delay),
                fps, from: 0, to: 1,
                config: { damping: 14, stiffness: 160 },
              });
              const isActive = i <= activeIdx;
              const isCurrent = i === activeIdx;
              const dotColor = isActive ? activeColor : inactiveColor;
              const dotSize = scaledSize(isCurrent ? 0.9 : 0.75, scaleOpts({ escalaTipografia, iconSize }, isCurrent ? iconSize : iconSize * 0.85, 28));

              return (
                <div key={i} style={{
                  display: "flex", flexDirection: "column", alignItems: "center",
                  flex: 1, minWidth: 0, padding: "0 0.2em",
                }}>
                  <div style={{
                    width: dotSize, height: dotSize, borderRadius: 99,
                    background: dotColor,
                    border: isCurrent ? `0.12em solid ${colors.cream}` : "none",
                    transform: `scale(${dotScale})`,
                    boxShadow: isCurrent ? `0 0 16px ${activeColor}88` : "none",
                    marginBottom: "0.5em", zIndex: 1,
                  }} />
                  <div style={{
                    fontFamily: ff, fontSize: scaledFont(0.5, scaleOpts({ escalaTipografia, fontSize }, fontSize, 13)),
                    fontWeight: isCurrent ? 700 : 600,
                    color: isActive ? (colorTexto ?? colors.cream) : colors.secondary,
                    textAlign: "center", lineHeight: 1.2,
                    opacity: spring({ frame: Math.max(0, frame - delay - 2), fps, from: 0, to: 1, config: { damping: 18, stiffness: 120 } }),
                  }}>{item.label}</div>
                  {item.sub && (
                    <div style={{
                      fontFamily: ff, fontSize: scaledFont(0.4, scaleOpts({ escalaTipografia })),
                      fontWeight: 500, color: colors.secondary,
                      textAlign: "center", marginTop: "0.2em",
                      opacity: isActive ? 0.9 : 0.5,
                    }}>{item.sub}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </TransformBox>
  );
};
