import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { TransformBox, scaledFont, scaledSize, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type CallToActionProps = TypographyProps & {
  titulo?: string;
  subtitulo?: string;
  boton?: string;
  emoji?: string;
  posicion?: BoxPosicion;
  colorFondo?: string;
  colorBoton?: string;
  colorTextoBoton?: string;
  colorTitulo?: string;
  colorSubtitulo?: string;
  estilo?: "pill" | "rectangle" | "outline";
};

export const CallToAction: React.FC<CallToActionProps> = ({
  titulo = "¿Quieres saber más?",
  subtitulo = "Únete a la escuela",
  boton = "Ver ahora →",
  emoji = "🚀",
  colorFondo,
  colorBoton,
  colorTextoBoton,
  colorTitulo,
  colorSubtitulo,
  estilo = "pill",
  posicion = "bottom",
  fontSize,
  fontSizeSecundario,
  fontSizeBoton,
  iconSize,
  escalaTipografia,
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const typo = { escalaTipografia, fontSize, fontSizeSecundario, fontSizeBoton, iconSize };

  const slideY = spring({ frame, fps, from: 8, to: 0, config: { damping: 18, stiffness: 120 } });
  const opacity = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 15, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  const pulse = 1 + Math.sin(frame * 0.12) * 0.03;

  const bgColor = colorFondo ?? "rgba(29,29,27,0.92)";
  const btnColor = colorBoton ?? colors.accent;
  const btnText = colorTextoBoton ?? colors.text;
  const titleColor = colorTitulo ?? colors.cream;
  const subColor = colorSubtitulo ?? colors.secondary;

  const borderRadius = estilo === "pill" ? 99 : estilo === "outline" ? 8 : 6;
  const btnStyle: React.CSSProperties = estilo === "outline"
    ? { border: `0.12em solid ${btnColor}`, color: btnColor, background: "transparent" }
    : { background: btnColor, color: btnText, border: "none" };

  return (
    <TransformBox posicion={posicion}>
      <div style={{
        ...CARD_SURFACE,
        opacity: opacity * exitOpacity,
        transform: `translateY(${slideY}%)`,
        alignItems: "center",
        justifyContent: "center",
        gap: "0.6em",
        background: bgColor,
        borderRadius: 16,
        padding: "8% 10%",
        textAlign: "center",
      }}>
        {emoji && (
          <span style={{
            fontSize: scaledSize(1.5, scaleOpts(typo, iconSize, 48)),
            lineHeight: 1,
          }}>{emoji}</span>
        )}
        <div style={{
          fontFamily: fonts.display,
          fontSize: scaledFont(1.4, scaleOpts(typo, fontSize, 32)),
          fontWeight: 700, color: titleColor, lineHeight: 1.1,
        }}>
          {titulo}
        </div>
        {subtitulo && (
          <div style={{
            fontFamily: ff,
            fontSize: scaledFont(0.65, scaleOpts(typo, fontSizeSecundario, 18)),
            fontWeight: 400,
            color: subColor,
          }}>
            {subtitulo}
          </div>
        )}
        {boton && (
          <div style={{
            ...btnStyle,
            fontFamily: ff,
            fontSize: scaledFont(0.65, scaleOpts(typo, fontSizeBoton, 18)),
            fontWeight: 700,
            padding: "0.5em 1.2em",
            borderRadius,
            transform: `scale(${pulse})`,
            display: "inline-block",
            marginTop: "0.2em",
          }}>
            {boton}
          </div>
        )}
      </div>
    </TransformBox>
  );
};
