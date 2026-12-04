import {
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors } from "../../brand";
import { TransformBox, scaledFont, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion, type BoxAlineacionH } from "./typography";

type TextOverlayProps = TypographyProps & {
  text: string;
  accentWord?: string;
  posicion?: BoxPosicion;
  alineacion?: BoxAlineacionH;
  colorTexto?: string;
  colorBorde?: string;
  colorFondo?: string;
};

export const TextOverlay: React.FC<TextOverlayProps> = ({
  text,
  accentWord,
  posicion = "center",
  alineacion = "center",
  fontSize = 38,
  colorTexto,
  colorBorde,
  colorFondo,
  fontFamily,
  escalaTipografia,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const pop = spring({
    frame,
    fps,
    from: 0.6,
    to: 1,
    config: { damping: 10, stiffness: 180 },
  });

  const opacity = interpolate(frame, [0, 10], [0, 1], {
    extrapolateRight: "clamp",
  });

  const exitOpacity = interpolate(
    frame,
    [durationInFrames - 12, durationInFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const accentIndex = accentWord ? text.indexOf(accentWord) : -1;
  const hasAccent = accentIndex !== -1;
  const before = hasAccent ? text.slice(0, accentIndex) : text;
  const after = hasAccent ? text.slice(accentIndex + (accentWord?.length ?? 0)) : "";

  return (
    <TransformBox posicion={posicion}>
      <div
        style={{
          ...CARD_SURFACE,
          opacity: opacity * exitOpacity,
          transform: `scale(${pop})`,
          backgroundColor: colorFondo ?? "rgba(29, 29, 27, 0.88)",
          padding: "0.8em 1.4em",
          borderRadius: 12,
          borderLeft: `0.15em solid ${colorBorde ?? colors.accent}`,
          textAlign: alineacion,
          justifyContent: "center",
        }}
      >
        <p
          style={{
            fontFamily: ff,
            fontSize: scaledFont(1.1, scaleOpts({ escalaTipografia, fontSize }, fontSize, 38)),
            fontWeight: 600,
            color: colorTexto ?? colors.white,
            margin: 0,
            lineHeight: 1.3,
            wordBreak: "break-word",
          }}
        >
          {before}
          {hasAccent && (
            <span style={{ color: colors.accent }}>{accentWord}</span>
          )}
          {after}
        </p>
      </div>
    </TransformBox>
  );
};
