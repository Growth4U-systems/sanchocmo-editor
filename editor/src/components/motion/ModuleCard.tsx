import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { parseLines } from "../../utils/parseLines";
import { TransformBox, scaledFont, scaledSize, textLengthFactor, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type ModuleCardProps = TypographyProps & {
  numero?: number;
  totalModulos?: number;
  titulo?: string;
  subtitulo?: string;
  progreso?: number;
  items?: string;
  emoji?: string;
  colorFondo?: string;
  colorTitulo?: string;
  colorProgreso?: string;
  colorNumero?: string;
  mostrarLista?: boolean;
  posicion?: BoxPosicion;
};

export const ModuleCard: React.FC<ModuleCardProps> = ({
  numero = 3,
  totalModulos = 8,
  titulo = "Técnicas de cierre",
  subtitulo = "Módulo del programa",
  progreso = 38,
  items = "Objeciones frecuentes\nScripts de cierre\nRole-play guiado",
  emoji = "📚",
  colorFondo,
  colorTitulo,
  colorProgreso,
  colorNumero,
  mostrarLista = true,
  fontSize = 32,
  fontSizeSecundario = 14,
  iconSize = 44,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const list = parseLines(items);
  const pct = Math.min(100, Math.max(0, progreso));
  // El contenido de ejemplo del catálogo es corto; con contenido real más
  // largo al mismo tamaño fijo, la tarjeta (altura fija, sin autoescalado
  // por texto) recorta el título y los últimos puntos de la lista.
  const titleFactor = textLengthFactor(titulo, 22);
  const subFactor = textLengthFactor(subtitulo, 22);
  const itemsFactor = textLengthFactor(list.join(" "), 60);

  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 14, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  const slideY = spring({ frame, fps, from: 4, to: 0, config: { damping: 18, stiffness: 100 } });
  const fillProgress = spring({
    frame: Math.max(0, frame - 6),
    fps, from: 0, to: pct / 100,
    config: { damping: 20, stiffness: 70 },
  });

  const progressColor = colorProgreso ?? colors.accent;
  const emojiBox = scaledSize(1.2, scaleOpts({ escalaTipografia, iconSize }, iconSize, 44));

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{
        ...CARD_SURFACE,
        opacity: opacity * exitOpacity,
        transform: `translateY(${slideY}%)`,
        background: colorFondo ?? "rgba(15,23,42,0.94)",
        borderRadius: "0.8em",
        padding: "4% 5%",
        border: `1px solid ${progressColor}33`,
        justifyContent: "center",
      }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: "0.8em", marginBottom: "0.8em" }}>
          <div style={{
            width: emojiBox, height: emojiBox, borderRadius: "0.4em", flexShrink: 0,
            background: colorNumero ?? colors.primary,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: scaledFont(1.2, scaleOpts({ escalaTipografia, iconSize }, iconSize, 44)),
          }}>{emoji}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{
              fontFamily: ff, fontSize: scaledFont(0.65, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 14)),
              fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase",
              color: progressColor, marginBottom: "0.2em",
            }}>Módulo {numero} de {totalModulos}</div>
            <div style={{
              fontFamily: fonts.display,
              fontSize: scaledFont(1.8, scaleOpts({ escalaTipografia, fontSize }, fontSize * titleFactor, 32)),
              fontWeight: 700, lineHeight: 1.1,
              color: colorTitulo ?? colors.cream,
            }}>{titulo}</div>
            {subtitulo && (
              <div style={{
                fontFamily: ff, fontSize: scaledFont(0.75, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario * subFactor, 14)),
                color: colors.secondary, marginTop: "0.2em",
              }}>{subtitulo}</div>
            )}
          </div>
        </div>

        <div style={{ marginBottom: mostrarLista && list.length > 0 ? "0.8em" : 0 }}>
          <div style={{
            display: "flex", justifyContent: "space-between", alignItems: "baseline",
            marginBottom: "0.4em",
          }}>
            <span style={{
              fontFamily: ff, fontSize: scaledFont(0.65, scaleOpts({ escalaTipografia })),
              fontWeight: 600, color: colors.secondary,
            }}>Progreso del curso</span>
            <span style={{
              fontFamily: fonts.display,
              fontSize: scaledFont(1.1, scaleOpts({ escalaTipografia })),
              fontWeight: 800, color: progressColor,
            }}>{Math.round(fillProgress * pct)}%</span>
          </div>
          <div style={{ height: "0.5em", borderRadius: 999, background: "rgba(255,255,255,0.1)", overflow: "hidden" }}>
            <div style={{
              width: `${fillProgress * 100}%`, height: "100%",
              background: progressColor, borderRadius: 999,
            }} />
          </div>
        </div>

        {mostrarLista && list.length > 0 && (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "0.4em" }}>
            {list.map((item, i) => {
              const delay = i * 5;
              const itemOp = spring({
                frame: Math.max(0, frame - 12 - delay),
                fps, from: 0, to: 1,
                config: { damping: 18, stiffness: 120 },
              });
              return (
                <li key={i} style={{
                  opacity: itemOp,
                  display: "flex", alignItems: "center", gap: "0.5em",
                  fontFamily: ff, fontSize: scaledFont(0.75, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario * itemsFactor, 14)),
                  color: colors.cream,
                }}>
                  <span style={{
                    width: "0.35em", height: "0.35em", borderRadius: 999,
                    background: progressColor, flexShrink: 0,
                  }} />
                  {item}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </TransformBox>
  );
};
