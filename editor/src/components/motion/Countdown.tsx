import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { TransformBox, scaledFont, FILL_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type CountdownProps = TypographyProps & {
  desde?: number;
  label?: string;
  colorNumero?: string;
  colorCirculo?: string;
  colorFondo?: string;
  mostrarCirculo?: boolean;
  posicion?: BoxPosicion;
};

export const Countdown: React.FC<CountdownProps> = ({
  desde = 5,
  label = "",
  colorNumero,
  colorCirculo,
  colorFondo,
  mostrarCirculo = true,
  fontSize = 180,
  fontSizeSecundario = 24,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const framesPerNumber = durationInFrames / desde;
  const currentNumber = Math.max(1, desde - Math.floor(frame / framesPerNumber));
  const progressInNumber = (frame % framesPerNumber) / framesPerNumber;

  const scale = spring({
    frame: frame % Math.ceil(framesPerNumber),
    fps, from: 1.3, to: 1,
    config: { damping: 14, stiffness: 200 },
  });

  const opacity = interpolate(progressInNumber, [0, 0.1, 0.85, 1], [0, 1, 1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  const numColor = colorNumero ?? colors.accent;
  const circleColor = colorCirculo ?? colors.primary;
  const circumference = 2 * Math.PI * 80;

  return (
    <TransformBox posicion={posicion ?? "center"} style={{ background: colorFondo ?? "transparent" }}>
      <div style={{
        ...FILL_SURFACE,
        position: "relative",
        display: "flex", flexDirection: "column",
        alignItems: "center", justifyContent: "center",
      }}>
        <div style={{
          position: "relative", width: "70%", maxWidth: "100%", aspectRatio: "1",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          {mostrarCirculo && (
            <svg viewBox="0 0 200 200" width="100%" height="100%"
              style={{ position: "absolute", transform: "rotate(-90deg)" }}>
              <circle cx={100} cy={100} r={80} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={6} />
              <circle cx={100} cy={100} r={80} fill="none" stroke={circleColor} strokeWidth={6}
                strokeLinecap="round" strokeDasharray={circumference}
                strokeDashoffset={circumference * progressInNumber} />
            </svg>
          )}
          <div style={{
            opacity, transform: `scale(${scale})`,
            fontFamily: fonts.display,
            fontSize: scaledFont(1, scaleOpts({ escalaTipografia, fontSize }, fontSize, 180)),
            fontWeight: 700, color: numColor, lineHeight: 1,
            letterSpacing: "-0.03em", position: "relative", zIndex: 1,
          }}>{currentNumber}</div>
        </div>
        {label && (
          <div style={{
            marginTop: "0.5em",
            fontFamily: ff,
            fontSize: scaledFont(0.65, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 24)),
            fontWeight: 600, color: numColor, opacity: 0.75,
            letterSpacing: "0.15em", textTransform: "uppercase",
          }}>{label}</div>
        )}
      </div>
    </TransformBox>
  );
};
