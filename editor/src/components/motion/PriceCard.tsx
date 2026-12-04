import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseLines } from "../../utils/parseLines";
import { TransformBox, scaledFont, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type PriceCardProps = TypographyProps & {
  titulo?: string;
  precio?: string;
  periodo?: string;
  subtitulo?: string;
  items?: string;
  boton?: string;
  destacado?: boolean;
  colorFondo?: string;
  colorPrecio?: string;
  colorTitulo?: string;
  colorBorde?: string;
  colorBoton?: string;
  posicion?: BoxPosicion;
};

export const PriceCard: React.FC<PriceCardProps> = ({
  titulo = "Plan Pro",
  precio = "497",
  periodo = "€",
  subtitulo = "Acceso completo al curso",
  items = "Acceso completo\nSoporte prioritario\nActualizaciones incluidas",
  boton = "Reservar plaza →",
  destacado = true,
  colorFondo,
  colorPrecio,
  colorTitulo,
  colorBorde,
  colorBoton,
  fontSize = 72,
  fontSizeSecundario = 28,
  fontSizeBoton = 17,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const features = parseLines(items);

  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 14, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  const scale = spring({ frame, fps, from: 0.88, to: 1, config: { damping: 16, stiffness: 120 } });
  const priceY = spring({ frame: Math.max(0, frame - 4), fps, from: 3, to: 0, config: { damping: 18, stiffness: 100 } });

  const border = colorBorde ?? (destacado ? colors.accent : "rgba(255,255,255,0.12)");
  const priceColor = colorPrecio ?? colors.accent;

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{
        ...CARD_SURFACE,
        opacity: opacity * exitOpacity,
        transform: `scale(${scale})`,
        background: colorFondo ?? "rgba(15,23,42,0.94)",
        borderRadius: 20,
        padding: "1.4em 1.6em",
        border: `0.12em solid ${border}`,
        boxShadow: destacado ? `0 0 40px ${border}33` : "none",
        textAlign: "center",
        justifyContent: "center",
      }}>
        {destacado && (
          <div style={{
            display: "inline-block", marginBottom: "0.6em",
            padding: "0.25em 0.7em", borderRadius: 99,
            background: colors.accent, color: colors.text,
            fontFamily: ff, fontSize: scaledFont(0.45, scaleOpts({ escalaTipografia })),
            fontWeight: 800, letterSpacing: "0.06em",
          }}>MÁS ELEGIDO</div>
        )}
        <div style={{
          fontFamily: fonts.display,
          fontSize: scaledFont(1.1, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 28)),
          fontWeight: 700, color: colorTitulo ?? colors.cream, marginBottom: "0.3em",
        }}>{titulo}</div>
        {subtitulo && (
          <div style={{
            fontFamily: ff, fontSize: scaledFont(0.6, scaleOpts({ escalaTipografia })),
            color: colors.secondary, marginBottom: "0.8em",
          }}>{subtitulo}</div>
        )}
        <div style={{
          transform: `translateY(${priceY}%)`,
          display: "flex", alignItems: "flex-start", justifyContent: "center",
          gap: "0.2em", marginBottom: "0.8em",
        }}>
          <span style={{
            fontFamily: fonts.display,
            fontSize: scaledFont(2.8, scaleOpts({ escalaTipografia, fontSize }, fontSize, 72)),
            fontWeight: 800, lineHeight: 1, color: priceColor,
          }}>{precio}</span>
          <span style={{
            fontFamily: ff, fontSize: scaledFont(0.85, scaleOpts({ escalaTipografia })),
            fontWeight: 600, color: colors.secondary, marginTop: "0.4em",
          }}>{periodo}</span>
        </div>
        <ul style={{
          listStyle: "none", margin: "0 0 0.8em", padding: 0,
          textAlign: "left", display: "flex", flexDirection: "column", gap: "0.4em",
        }}>
          {features.map((f, i) => {
            const delay = i * 5;
            const itemOp = spring({
              frame: Math.max(0, frame - 8 - delay),
              fps, from: 0, to: 1,
              config: { damping: 18, stiffness: 120 },
            });
            return (
              <li key={i} style={{
                opacity: itemOp,
                display: "flex", alignItems: "center", gap: "0.5em",
                fontFamily: ff, fontSize: scaledFont(0.65, scaleOpts({ escalaTipografia, fontSizeBoton }, fontSizeBoton, 16)),
                color: colors.cream,
              }}>
                <span style={{ color: colors.accent, fontWeight: 800 }}>✓</span>
                {f}
              </li>
            );
          })}
        </ul>
        {boton && (
          <div style={{
            fontFamily: ff, fontSize: scaledFont(0.7, scaleOpts({ escalaTipografia, fontSizeBoton }, fontSizeBoton, 17)),
            fontWeight: 700,
            background: colorBoton ?? colors.primary,
            color: colors.cream,
            padding: "0.6em 1.2em", borderRadius: 99,
            display: "inline-block",
          }}>{boton}</div>
        )}
      </div>
    </TransformBox>
  );
};
