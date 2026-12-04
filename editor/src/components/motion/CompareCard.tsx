import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { TransformBox, scaledFont, textLengthFactor, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type CompareCardProps = TypographyProps & {
  etiquetaAntes?: string;
  etiquetaDespues?: string;
  textoAntes?: string;
  textoDespues?: string;
  colorAntes?: string;
  colorDespues?: string;
  colorTexto?: string;
  colorFondo?: string;
  colorVs?: string;
  posicion?: BoxPosicion;
};

export const CompareCard: React.FC<CompareCardProps> = ({
  etiquetaAntes = "Antes",
  etiquetaDespues = "Después",
  textoAntes = "Vendes sin método",
  textoDespues = "Cierras con confianza",
  colorAntes,
  colorDespues,
  colorTexto,
  colorFondo,
  colorVs,
  fontSize = 22,
  fontSizeSecundario = 12,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 14, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  const leftX = spring({ frame, fps, from: -5, to: 0, config: { damping: 18, stiffness: 90 } });
  const rightX = spring({ frame: Math.max(0, frame - 6), fps, from: 5, to: 0, config: { damping: 18, stiffness: 90 } });
  const vsScale = spring({ frame: Math.max(0, frame - 10), fps, from: 0, to: 1, config: { damping: 14, stiffness: 160 } });

  // Textos de ejemplo cortos; contenido real más largo al mismo tamaño fijo
  // puede desbordar las columnas (altura fija, sin autoescalado por texto).
  const antesFactor = textLengthFactor(textoAntes, 22);
  const despuesFactor = textLengthFactor(textoDespues, 22);

  const antesBg = colorAntes ?? "rgba(249,80,45,0.2)";
  const despuesBg = colorDespues ?? "rgba(34,211,238,0.18)";
  const vsColor = colorVs ?? colors.accent;

  const colStyle = (bg: string, translateX: number): React.CSSProperties => ({
    flex: 1, background: bg, borderRadius: 14, padding: "1em 0.9em",
    border: "1px solid rgba(255,255,255,0.08)",
    transform: `translateX(${translateX}%)`,
  });

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{
        ...CARD_SURFACE,
        opacity: opacity * exitOpacity,
        flexDirection: "row",
        alignItems: "stretch",
        gap: 0,
        background: colorFondo ?? "rgba(29,29,27,0.92)",
        borderRadius: 18, padding: "0.8em", position: "relative",
      }}>
        <div style={colStyle(antesBg, leftX)}>
          <div style={{
            fontFamily: ff, fontSize: scaledFont(0.5, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 12)),
            fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase",
            color: colors.coral, marginBottom: "0.5em",
          }}>{etiquetaAntes}</div>
          <div style={{
            fontFamily: ff, fontSize: scaledFont(0.9, scaleOpts({ escalaTipografia, fontSize }, fontSize * antesFactor, 22)),
            fontWeight: 600, lineHeight: 1.3, color: colorTexto ?? colors.cream,
          }}>{textoAntes}</div>
        </div>
        <div style={{
          position: "absolute", left: "50%", top: "50%",
          transform: `translate(-50%, -50%) scale(${vsScale})`,
          width: scaledFont(0.55, scaleOpts({ escalaTipografia })),
          height: scaledFont(0.55, scaleOpts({ escalaTipografia })),
          minWidth: "2em", minHeight: "2em",
          borderRadius: 99, background: vsColor, color: colors.text,
          fontFamily: fonts.display,
          fontSize: scaledFont(0.55, scaleOpts({ escalaTipografia })),
          fontWeight: 800,
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 2, boxShadow: "0 4px 20px rgba(0,0,0,0.35)",
        }}>VS</div>
        <div style={colStyle(despuesBg, rightX)}>
          <div style={{
            fontFamily: ff, fontSize: scaledFont(0.5, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 12)),
            fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase",
            color: colors.accent, marginBottom: "0.5em",
          }}>{etiquetaDespues}</div>
          <div style={{
            fontFamily: ff, fontSize: scaledFont(0.9, scaleOpts({ escalaTipografia, fontSize }, fontSize * despuesFactor, 22)),
            fontWeight: 600, lineHeight: 1.3, color: colorTexto ?? colors.cream,
          }}>{textoDespues}</div>
        </div>
      </div>
    </TransformBox>
  );
};
