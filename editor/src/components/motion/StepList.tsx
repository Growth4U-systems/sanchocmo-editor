import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseLines } from "../../utils/parseLines";
import { TransformBox, scaledFont, scaledSize, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type StepListProps = TypographyProps & {
  titulo?: string;
  items?: unknown;
  colorTexto?: string;
  colorNumero?: string;
  colorNumeroFondo?: string;
  colorTitulo?: string;
  colorFondo?: string;
  posicion?: BoxPosicion;
};

const DEFAULT_ITEMS = "Escucha la necesidad del cliente\nPresenta la solución\nCierra con confianza";

export const StepList: React.FC<StepListProps> = ({
  titulo = "Pasos clave",
  items = DEFAULT_ITEMS,
  fontSize = 26,
  colorTexto,
  colorNumero,
  colorNumeroFondo,
  colorTitulo,
  colorFondo,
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

  const containerOpacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  const numDim = scaledSize(0.55, scaleOpts({ escalaTipografia, iconSize }, iconSize, 36));

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{
        ...CARD_SURFACE,
        opacity: containerOpacity * exitOpacity,
        background: colorFondo ?? "rgba(99,102,241,0.92)",
        borderRadius: 16,
        padding: "1.5em 1.9em",
      }}>
        {titulo && (
          <div style={{
            fontFamily: fonts.display,
            fontSize: scaledFont(1.2, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario ?? fontSize * 1.2, 26)),
            fontWeight: 700,
            color: colorTitulo ?? colors.cream, marginBottom: "0.7em",
          }}>{titulo}</div>
        )}
        <ol style={{
          listStyle: "none", margin: 0, padding: 0,
          display: "flex", flexDirection: "column", gap: "0.6em",
          flex: 1, justifyContent: "center", minHeight: 0,
        }}>
          {list.map((item, i) => {
            const delay = i * 8;
            const itemOpacity = spring({ frame: Math.max(0, frame - delay), fps, from: 0, to: 1, config: { damping: 18, stiffness: 110 } });
            const itemY = spring({ frame: Math.max(0, frame - delay), fps, from: 3, to: 0, config: { damping: 20, stiffness: 100 } });
            return (
              <li key={i} style={{
                display: "flex", alignItems: "center", gap: "0.6em",
                opacity: itemOpacity, transform: `translateY(${itemY}%)`,
              }}>
                <span style={{
                  flexShrink: 0, width: numDim, height: numDim, borderRadius: 99,
                  background: colorNumeroFondo ?? colors.accent,
                  color: colorNumero ?? colors.text,
                  fontFamily: fonts.display,
                  fontSize: scaledFont(0.55, scaleOpts({ escalaTipografia })),
                  fontWeight: 800,
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>{i + 1}</span>
                <span style={{
                  fontFamily: ff, fontSize: scaledFont(1, scaleOpts({ escalaTipografia, fontSize }, fontSize, 26)),
                  fontWeight: 500, lineHeight: 1.3,
                  color: colorTexto ?? colors.cream,
                }}>{item}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </TransformBox>
  );
};
