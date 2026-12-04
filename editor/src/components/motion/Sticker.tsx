import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { TransformBox, scaledSize, FILL_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps } from "./typography";

export type StickerProps = TypographyProps & {
  emoji?: string;
  escala?: number;
  animacion?: "none" | "bounce" | "spin" | "pulse" | "shake";
  colorFondo?: string;
  bordeRadio?: number;
  paddingFondo?: number;
};

export const Sticker: React.FC<StickerProps> = ({
  emoji = "🚀",
  escala = 1,
  animacion = "bounce",
  colorFondo = "transparent",
  bordeRadio = 50,
  paddingFondo = 20,
  iconSize = 80,
  escalaTipografia,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const entry = spring({ frame, fps, from: 0, to: 1, config: { damping: 12, stiffness: 200 } });
  const entryOpacity = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 10, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  let translateY = 0;
  let rotation = 0;
  let scaleAnim = 1;
  let translateX = 0;

  if (animacion === "bounce") {
    translateY = Math.sin(frame * 0.18) * 4;
  } else if (animacion === "spin") {
    rotation = (frame * 4) % 360;
  } else if (animacion === "pulse") {
    scaleAnim = 1 + Math.sin(frame * 0.15) * 0.12;
  } else if (animacion === "shake") {
    translateX = Math.sin(frame * 0.6) * 2;
  }

  const hasFondo = colorFondo && colorFondo !== "transparent" && colorFondo !== "none";
  const fontSize = scaledSize(2.5 * escala, scaleOpts({ escalaTipografia, iconSize }, iconSize, 80));

  return (
    <TransformBox>
      <div
        style={{
          ...FILL_SURFACE,
          opacity: entryOpacity * exitOpacity,
          transform: `
            scale(${entry * scaleAnim})
            translateY(${translateY}%)
            translateX(${translateX}%)
            rotate(${rotation}deg)
          `,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: hasFondo ? colorFondo : "transparent",
          borderRadius: hasFondo ? `${bordeRadio}%` : 0,
          padding: hasFondo ? `${paddingFondo}%` : 0,
        }}
      >
        <span style={{ fontSize, lineHeight: 1, display: "block", userSelect: "none" }}>
          {emoji}
        </span>
      </div>
    </TransformBox>
  );
};
