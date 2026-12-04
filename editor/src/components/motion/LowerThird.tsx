import {
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors } from "../../brand";
import type { LowerThirdProps } from "../../types";
import { TransformBox, scaledFont, FILL_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export const LowerThird: React.FC<LowerThirdProps & TypographyProps & {
  posicion?: BoxPosicion;
  colorBarra?: string;
  colorFondo?: string;
  colorNombre?: string;
  colorCargo?: string;
  tamanioNombre?: number;
}> = ({
  name,
  role,
  colorBarra,
  colorFondo,
  colorNombre,
  colorCargo,
  tamanioNombre,
  fontSizeSecundario,
  escalaTipografia,
  posicion = "bottom",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const slideX = spring({
    frame,
    fps,
    from: -6,
    to: 0,
    config: { damping: 18, stiffness: 100 },
  });

  const opacity = interpolate(frame, [0, 15], [0, 1], {
    extrapolateRight: "clamp",
  });

  const exitOpacity = interpolate(
    frame,
    [durationInFrames - 20, durationInFrames],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const finalOpacity = opacity * exitOpacity;
  const nombreSize = scaledFont(1.1, scaleOpts({ escalaTipografia }, tamanioNombre, 26));
  const cargoSize = scaledFont(0.75, scaleOpts(
    { escalaTipografia, fontSizeSecundario },
    fontSizeSecundario ?? (tamanioNombre ? tamanioNombre * 0.7 : undefined),
    26,
  ));

  return (
    <TransformBox posicion={posicion}>
      <div
        style={{
          ...FILL_SURFACE,
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "flex-start",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "row",
            alignItems: "stretch",
            gap: 0,
            opacity: finalOpacity,
            transform: `translateX(${slideX}%)`,
            width: "100%",
            maxWidth: "100%",
          }}
        >
        <div
          style={{
            width: "0.15em",
            backgroundColor: colorBarra ?? colors.primary,
            borderRadius: "0.2em 0 0 0.2em",
            marginRight: "0.5em",
          }}
        />

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "0.15em",
            backgroundColor: colorFondo ?? "rgba(29, 29, 27, 0.80)",
            padding: "0.5em 0.8em",
            borderRadius: "0 0.3em 0.3em 0",
          }}
        >
          <span
            style={{
              fontFamily: ff,
              fontSize: nombreSize,
              fontWeight: 700,
              color: colorNombre ?? colors.white,
              lineHeight: 1.1,
            }}
          >
            {name}
          </span>
          {role && (
            <span
              style={{
                fontFamily: ff,
                fontSize: cargoSize,
                fontWeight: 400,
                color: colorCargo ?? colors.secondary,
                lineHeight: 1.2,
              }}
            >
              {role}
            </span>
          )}
        </div>
      </div>
      </div>
    </TransformBox>
  );
};
