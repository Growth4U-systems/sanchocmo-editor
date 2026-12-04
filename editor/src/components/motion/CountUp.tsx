import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { TransformBox, scaledFont, FILL_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

type CountUpProps = TypographyProps & {
  from?: number;
  to: number;
  suffix?: string;
  prefix?: string;
  label?: string;
  decimals?: number;
  colorNumero?: string;
  colorLabel?: string;
  fontSizeNumero?: number;
  colorFondo?: string;
  posicion?: BoxPosicion;
};

export const CountUp: React.FC<CountUpProps> = ({
  from = 0,
  to,
  suffix = "",
  prefix = "",
  label = "",
  decimals = 0,
  colorNumero,
  colorLabel,
  fontSizeNumero = 160,
  colorFondo,
  escalaTipografia,
  fontSizeSecundario,
  fontFamily,
  posicion = "center",
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const typo = { escalaTipografia, fontSizeSecundario };

  const eased = interpolate(frame, [0, durationInFrames * 0.8], [0, 1], {
    extrapolateRight: "clamp",
    easing: (t) => 1 - Math.pow(1 - t, 3),
  });

  const value = from + (to - from) * eased;
  const displayValue = decimals > 0
    ? value.toFixed(decimals)
    : Math.floor(value).toLocaleString("es-ES");

  return (
    <TransformBox posicion={posicion} style={{ background: colorFondo ?? "transparent" }}>
      <div style={{
        ...FILL_SURFACE,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
      }}>
        <div
          style={{
            fontFamily: fonts.display,
            fontSize: scaledFont(1, scaleOpts({ escalaTipografia }, fontSizeNumero, 160)),
            fontWeight: 700,
            color: colorNumero ?? colors.accent,
            lineHeight: 1,
            letterSpacing: "-0.02em",
          }}
        >
          {prefix}{displayValue}{suffix}
        </div>
        {label && (
          <div
            style={{
              fontFamily: ff,
              fontSize: scaledFont(0.75, scaleOpts(typo, fontSizeSecundario, 24)),
              fontWeight: 500,
              color: colorLabel ?? colors.cream,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              opacity: 0.8,
              marginTop: "0.4em",
            }}
          >
            {label}
          </div>
        )}
      </div>
    </TransformBox>
  );
};
