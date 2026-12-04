import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { TransformBox, scaledFont, scaledSize, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type StatBarProps = TypographyProps & {
  label?: string;
  valor?: number;
  maximo?: number;
  sufijo?: string;
  colorBarra?: string;
  colorFondo?: string;
  colorTexto?: string;
  mostrarPorcentaje?: boolean;
  bordeRadio?: number;
  animacion?: "fill" | "grow";
  posicion?: BoxPosicion;
};

export const StatBar: React.FC<StatBarProps> = ({
  label = "Completado",
  valor = 75,
  maximo = 100,
  sufijo = "%",
  colorBarra,
  colorFondo,
  colorTexto,
  mostrarPorcentaje = true,
  bordeRadio = 99,
  animacion = "fill",
  fontSize,
  fontSizeSecundario,
  alturaBarra = 14,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const typo = { escalaTipografia, fontSize, fontSizeSecundario, alturaBarra };

  const pct = Math.min(1, Math.max(0, valor / (maximo || 100)));

  const entryOpacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });

  const fillProgress = animacion === "fill"
    ? spring({ frame, fps, from: 0, to: pct, config: { damping: 20, stiffness: 60 } })
    : spring({ frame: Math.max(0, frame - 8), fps, from: 0, to: pct, config: { damping: 22, stiffness: 80 } });

  const numberValue = Math.round(fillProgress * valor);

  const barColor = colorBarra ?? colors.accent;
  const bgColor = colorFondo ?? "rgba(29,29,27,0.88)";
  const textColor = colorTexto ?? colors.cream;
  const barHeight = scaledSize(0.5, scaleOpts(typo, alturaBarra, 14));

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{
        ...CARD_SURFACE,
        opacity: entryOpacity * exitOpacity,
        gap: "0.5em",
        background: bgColor,
        borderRadius: 12,
        padding: "8% 10%",
        justifyContent: "center",
      }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "0.2em 0.5em" }}>
          {/*
            Fix real (T04, confirmado con render): ambos spans son items flex sin
            `min-width:0`, así que ninguno podía encogerse/ajustar línea por debajo de
            su ancho de contenido — una etiqueta larga empujaba el valor fuera, y si
            ADEMÁS el valor tenía texto largo (sufijo largo), su propio ancho de
            contenido de una sola línea desbordaba el contenedor y quedaba superpuesto
            encima de la etiqueta en vez de ajustar línea. `flex` + `minWidth:0` en
            los dos, más `flexWrap` en el contenedor como red de seguridad si ninguno
            de los dos cabe aun ajustando línea (pasa a apilarse en dos filas).
          */}
          <span style={{
            fontFamily: ff,
            fontSize: scaledFont(0.85, scaleOpts(typo, fontSize, 22)),
            fontWeight: 600,
            color: textColor,
            flex: "1 1 60%",
            minWidth: 0,
          }}>{label}</span>
          {mostrarPorcentaje && (
            <span style={{
              fontFamily: fonts.display,
              fontSize: scaledFont(1.2, scaleOpts(typo, fontSizeSecundario, 32)),
              fontWeight: 700,
              color: barColor,
              lineHeight: 1,
              flex: "0 1 auto",
              minWidth: 0,
              textAlign: "right",
            }}>
              {numberValue}{sufijo}
            </span>
          )}
        </div>

        <div style={{
          width: "100%",
          height: barHeight,
          background: "rgba(255,255,255,0.12)",
          borderRadius: bordeRadio,
          overflow: "hidden",
        }}>
          <div style={{
            width: `${fillProgress * 100}%`,
            height: "100%",
            background: barColor,
            borderRadius: bordeRadio,
            // eslint-disable-next-line @remotion/non-pure-animation -- explícitamente "none": el relleno lo controla fillProgress (useCurrentFrame)
            transition: "none",
          }} />
        </div>
      </div>
    </TransformBox>
  );
};
