import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseLines } from "../../utils/parseLines";
import { TransformBox, scaledFont, scaledSize, textLengthFactor, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type BulletListProps = TypographyProps & {
  titulo?: string;
  items?: unknown;
  colorTexto?: string;
  colorBullet?: string;
  colorTitulo?: string;
  colorFondo?: string;
  icono?: string;
  posicion?: BoxPosicion;
};

const DEFAULT_ITEMS = "Primer punto clave\nSegundo punto importante\nTercer takeaway";

export const BulletList: React.FC<BulletListProps> = ({
  titulo = "",
  items = DEFAULT_ITEMS,
  fontSize = 28,
  colorTexto,
  colorBullet,
  colorTitulo,
  colorFondo,
  icono = "✓",
  escalaTipografia,
  fontSizeSecundario,
  iconSize,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const list = parseLines(items, DEFAULT_ITEMS);
  // Contenido de ejemplo corto; título/puntos reales más largos al mismo
  // tamaño fijo pueden solapar el título con la lista o recortar el último
  // punto (tarjeta de altura fija, sin autoescalado por texto).
  const titleFactor = textLengthFactor(titulo, 20);
  const itemsFactor = textLengthFactor(list.join(" "), 70);

  const containerOpacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  const iconDim = scaledSize(0.45, scaleOpts({ escalaTipografia, iconSize }, iconSize, 28));

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{
        ...CARD_SURFACE,
        opacity: containerOpacity * exitOpacity,
        background: colorFondo ?? "rgba(29,29,27,0.95)",
        borderRadius: 14,
        padding: "1.4em 1.8em",
        border: `1px solid rgba(34,211,238,0.15)`,
      }}>
        {titulo && (
          <div style={{
            fontFamily: fonts.display,
            fontSize: scaledFont(1.15, scaleOpts({ escalaTipografia, fontSizeSecundario }, (fontSizeSecundario ?? fontSize * 1.15) * titleFactor, 28)),
            fontWeight: 700,
            color: colorTitulo ?? colors.accent, marginBottom: "0.6em",
            flexShrink: 0,
          }}>{titulo}</div>
        )}
        <ul style={{
          listStyle: "none", margin: 0, padding: 0,
          display: "flex", flexDirection: "column", gap: "0.5em",
          flex: 1, justifyContent: "center", minHeight: 0,
        }}>
          {list.map((item, i) => {
            const delay = i * 6;
            const itemOpacity = spring({ frame: Math.max(0, frame - delay), fps, from: 0, to: 1, config: { damping: 18, stiffness: 120 } });
            const itemX = spring({ frame: Math.max(0, frame - delay), fps, from: -4, to: 0, config: { damping: 20, stiffness: 100 } });
            return (
              <li key={i} style={{
                display: "flex", alignItems: "flex-start", gap: "0.5em",
                opacity: itemOpacity, transform: `translateX(${itemX}%)`,
              }}>
                <span style={{
                  flexShrink: 0, width: iconDim, height: iconDim, borderRadius: 8,
                  background: colorBullet ?? colors.accent,
                  color: colors.text, fontSize: scaledFont(0.45, scaleOpts({ escalaTipografia })),
                  fontWeight: 800,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  marginTop: "0.1em",
                }}>{icono}</span>
                <span style={{
                  fontFamily: ff, fontSize: scaledFont(1, scaleOpts({ escalaTipografia, fontSize }, fontSize * itemsFactor, 28)),
                  fontWeight: 500, lineHeight: 1.35,
                  color: colorTexto ?? colors.cream,
                  wordBreak: "break-word",
                }}>{item}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </TransformBox>
  );
};
