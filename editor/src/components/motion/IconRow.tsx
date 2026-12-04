import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseIconItems } from "../../utils/parseStructuredData";
import { TransformBox, scaledFont, scaledSize, textLengthFactor, CARD_SURFACE, motionCardBackground } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type IconRowProps = TypographyProps & {
  titulo?: string;
  items?: unknown;
  layout?: "row" | "grid";
  colorFondo?: string;
  colorTitulo?: string;
  colorTexto?: string;
  animacion?: "bounce" | "pulse" | "pop" | "none";
  posicion?: BoxPosicion;
};

export const IconRow: React.FC<IconRowProps> = ({
  titulo = "Lo que incluye",
  items = "🎓|Formación práctica\n🚀|Resultados rápidos\n💡|Mentoría experta\n✅|Certificado",
  layout = "row",
  colorFondo,
  colorTitulo,
  colorTexto,
  animacion = "pop",
  fontSize = 14,
  fontSizeSecundario = 26,
  iconSize = 48,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const list = parseIconItems(items);

  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  const animStyle = (delay: number): React.CSSProperties => {
    const f = Math.max(0, frame - delay);
    const pop = spring({ frame: f, fps, from: 0, to: 1, config: { damping: 14, stiffness: 160 } });
    if (animacion === "none") return { opacity: pop };
    if (animacion === "bounce") {
      const y = Math.sin(f * 0.25) * 6 * (1 - Math.min(1, f / 30));
      return { opacity: pop, transform: `translateY(${-Math.abs(y)}%) scale(${0.8 + pop * 0.2})` };
    }
    if (animacion === "pulse") {
      const s = 1 + Math.sin(f * 0.15) * 0.06;
      return { opacity: pop, transform: `scale(${s * pop})` };
    }
    return { opacity: pop, transform: `scale(${0.6 + pop * 0.4})` };
  };

  const emojiSize = scaledSize(layout === "row" ? 2 : 1.6, scaleOpts({ escalaTipografia, iconSize }, iconSize, 48));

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
            fontSize: scaledFont(1.1, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 26)),
            fontWeight: 700, textAlign: "center",
            color: colorTitulo ?? colors.cream, marginBottom: "0.8em",
          }}>{titulo}</div>
        )}
        <div style={{
          display: "flex",
          flexDirection: layout === "row" ? "row" : "column",
          flexWrap: layout === "row" ? "wrap" : "nowrap",
          justifyContent: "center",
          alignItems: "center",
          gap: layout === "row" ? "1em" : "0.7em",
          flex: 1,
          minHeight: 0,
        }}>
          {list.map((item, i) => {
            const delay = i * 7;
            // Con 4 items de texto largo en layout "row" (columnas de solo 15-20% de
            // ancho), el texto sin reducir se envolvía en tantas líneas que columnas
            // adyacentes quedaban visualmente pegadas — confirmado con render real
            // (T04). Mismo patrón ya probado (textLengthFactor) que en BulletList/etc.
            const labelFactor = textLengthFactor(item.label, 20);
            return (
              <div key={i} style={{
                ...animStyle(delay),
                display: "flex", flexDirection: "column", alignItems: "center", gap: "0.4em",
                flex: layout === "row" ? "1 1 20%" : undefined,
                minWidth: layout === "row" ? "15%" : undefined,
              }}>
                <span style={{
                  fontSize: emojiSize, lineHeight: 1,
                  filter: "drop-shadow(0 4px 12px rgba(0,0,0,0.3))",
                }}>{item.emoji}</span>
                <span style={{
                  fontFamily: ff, fontSize: scaledFont(0.55, scaleOpts({ escalaTipografia, fontSize }, fontSize * labelFactor, 14)),
                  fontWeight: 600, textAlign: "center",
                  color: colorTexto ?? colors.cream, maxWidth: "100%", lineHeight: 1.25,
                }}>{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </TransformBox>
  );
};
