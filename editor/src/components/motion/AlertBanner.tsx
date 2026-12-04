import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { colors } from "../../brand";
import { resolveFontFamily } from "../../brand/googleFonts";
import { TransformBox, scaledFont, scaledSize, textLengthFactor, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

const TIPO_STYLES = {
  info:    { bg: "rgba(99,102,241,0.92)", accent: colors.secondary, emoji: "ℹ️" },
  success: { bg: "rgba(15,23,42,0.94)", accent: colors.accent, emoji: "✅" },
  warning: { bg: "rgba(255,180,40,0.18)", accent: colors.amber, emoji: "⚠️" },
  error:   { bg: "rgba(249,80,45,0.2)", accent: colors.coral, emoji: "🚨" },
} as const;

export type AlertBannerProps = TypographyProps & {
  texto?: string;
  subtitulo?: string;
  tipo?: "info" | "success" | "warning" | "error";
  emoji?: string;
  ancho?: "full" | "compact";
  posicion?: BoxPosicion;
  colorFondo?: string;
  colorTexto?: string;
  colorBorde?: string;
};

export const AlertBanner: React.FC<AlertBannerProps> = ({
  texto = "Recuerda aplicar la técnica en tu próxima llamada",
  subtitulo = "",
  tipo = "info",
  emoji = "",
  ancho = "full",
  posicion = "center",
  colorFondo,
  colorTexto,
  colorBorde,
  fontSize = 17,
  fontSizeSecundario = 13,
  iconSize = 26,
  escalaTipografia,
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const preset = TIPO_STYLES[tipo];
  const isCompact = ancho === "compact";

  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 10, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  const slideY = spring({ frame, fps, from: tipo === "error" ? 4 : -4, to: 0, config: { damping: 18, stiffness: 120 } });
  const borderColor = colorBorde ?? preset.accent;
  // El banner tiene una altura FIJA por defecto (transform del catálogo, ~17% del
  // lienzo) — sin esto, un mensaje+subtítulo largos desbordan esa altura y quedan
  // literalmente CORTADOS/invisibles (confirmado con render real usando el
  // transform por defecto real, no solo texto sin límite de caja) — más grave que
  // un problema cosmético, es contenido perdido.
  // baseChars más bajo cuando hay subtítulo: el mensaje principal tiene que ceder
  // más espacio si además hay una segunda línea de texto compitiendo por la misma
  // altura fija de caja (confirmado con render real: con subtítulo largo, el
  // primer intento seguía cortando el subtítulo aunque el mensaje ya cupiera).
  const textoFactor = textLengthFactor(texto, subtitulo ? 40 : 55);
  const subtituloFactor = textLengthFactor(subtitulo, 45, 0.45);

  return (
    <TransformBox posicion={posicion} align={isCompact ? "center" : "stretch"}>
      <div style={{
        ...(isCompact ? {} : CARD_SURFACE),
        opacity: opacity * exitOpacity,
        transform: `translateY(${slideY}%)`,
        display: "flex",
        flexDirection: "row",
        // flex-start, no center (fix real, T04): con texto+subtítulo largos (varias
        // líneas cada uno) centrar verticalmente el icono contra el bloque combinado
        // lo dejaba flotando a mitad de párrafo en vez de anclado arriba — confirmado
        // con render real. Con contenido corto (el caso común) se ve igual de bien.
        alignItems: "flex-start",
        justifyContent: "flex-start",
        gap: "0.6em",
        background: colorFondo ?? preset.bg,
        borderRadius: 12,
        border: `1px solid ${borderColor}55`,
        borderLeft: `0.2em solid ${borderColor}`,
        padding: isCompact ? "0.7em 1em" : "10% 12%",
        width: isCompact ? "auto" : "100%",
        maxWidth: "100%",
        boxSizing: "border-box",
      }}>
        <span style={{
          fontSize: scaledSize(1.1, scaleOpts({ escalaTipografia, iconSize }, iconSize, 26)),
          lineHeight: 1, flexShrink: 0,
        }}>{emoji || preset.emoji}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: ff, fontSize: scaledFont(0.75, scaleOpts({ escalaTipografia, fontSize }, fontSize * textoFactor, 17)),
            fontWeight: 700, lineHeight: 1.3,
            color: colorTexto ?? colors.cream,
            wordBreak: "break-word",
          }}>{texto}</div>
          {subtitulo && (
            <div style={{
              fontFamily: ff, fontSize: scaledFont(0.55, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario * subtituloFactor, 13)),
              fontWeight: 400, marginTop: "0.2em",
              color: colorTexto ? `${colorTexto}99` : colors.secondary,
            }}>{subtitulo}</div>
          )}
        </div>
      </div>
    </TransformBox>
  );
};
