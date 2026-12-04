import type { CSSProperties } from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { TransformBox, scaledFont, FILL_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";
import { CHART_PALETTE } from "./chartPalette";

export type PopTextProps = TypographyProps & {
  texto?: string;
  color?: string;
  multicolor?: boolean;
  posicion?: BoxPosicion;
};

/** Letras con pop spring — frame-driven, sin CSS animation. */
export const PopText: React.FC<PopTextProps> = ({
  texto = "¡BINGO!",
  color,
  multicolor = true,
  fontSize = 72,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const ff = !fontFamily || fontFamily === "figtree"
    ? fonts.display
    : resolveFontFamily(fontFamily);
  // Palabras en vez de caracteres sueltos (fix real, T04): antes era un \u00FAnico flex
  // row sin flexWrap, as\u00ED que un texto largo se sal\u00EDa del cuadro en horizontal en
  // vez de bajar de l\u00EDnea (confirmado con render real, frase larga). Un primer
  // intento con flexWrap en el propio contenedor segu\u00EDa recortando la \u00FAltima
  // palabra de cada l\u00EDnea (quirk de flexbox + letterSpacing al decidir el corte de
  // l\u00EDnea). Se usa en su lugar el flujo de texto normal del navegador: cada palabra
  // es un <span> inline-block (no se parte a media palabra) separado por un espacio
  // real, as\u00ED el propio motor de texto decide el salto de l\u00EDnea de forma fiable,
  // y cada letra sigue siendo su propio inline-block para la animaci\u00F3n pop.
  const words = String(texto).split(" ").filter((w) => w.length > 0);
  const exit = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  let globalIndex = 0;

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div
        style={{
          ...FILL_SURFACE,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          opacity: exit,
        }}
      >
        <div
          style={{
            textAlign: "center",
            fontFamily: ff,
            fontWeight: 800,
            fontSize: scaledFont(2.4, scaleOpts({ escalaTipografia, fontSize }, fontSize, 72)),
            letterSpacing: "0.02em",
            lineHeight: 1.25,
          }}
        >
          {words.map((word, wi) => (
            <span key={wi}>
              <span style={{ display: "inline-block", whiteSpace: "nowrap" }}>
                {word.split("").map((ch) => {
                  const i = globalIndex++;
                  const delay = i * 3;
                  const scale = spring({
                    frame: Math.max(0, frame - delay),
                    fps,
                    from: 0,
                    to: 1,
                    config: { damping: 12, stiffness: 160, mass: 0.6 },
                  });
                  const opacity = interpolate(frame - delay, [0, 6], [0, 1], {
                    extrapolateLeft: "clamp",
                    extrapolateRight: "clamp",
                  });
                  const c = multicolor
                    ? CHART_PALETTE[i % CHART_PALETTE.length]
                    : (color ?? colors.accent);
                  return (
                    <span
                      key={`${i}-${ch}`}
                      style={{ display: "inline-block", color: c, opacity, scale }}
                    >
                      {ch}
                    </span>
                  );
                })}
              </span>
              {wi < words.length - 1 ? " " : null}
            </span>
          ))}
        </div>
      </div>
    </TransformBox>
  );
};

export type BounceTextProps = TypographyProps & {
  texto?: string;
  color?: string;
  colorFondo?: string;
  posicion?: BoxPosicion;
};

export const BounceText: React.FC<BounceTextProps> = ({
  texto = "Crecemos juntos",
  color,
  colorFondo,
  fontSize = 56,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const ff = !fontFamily || fontFamily === "figtree"
    ? fonts.display
    : resolveFontFamily(fontFamily);

  const y = spring({
    frame,
    fps,
    from: -40,
    to: 0,
    config: { damping: 10, stiffness: 120, mass: 0.7 },
  });
  const scale = spring({
    frame,
    fps,
    from: 0.6,
    to: 1,
    config: { damping: 11, stiffness: 140 },
  });
  const opacity = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  const exit = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div
        style={{
          ...FILL_SURFACE,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          opacity: opacity * exit,
        }}
      >
        <div
          style={{
            fontFamily: ff,
            fontWeight: 800,
            fontSize: scaledFont(1.9, scaleOpts({ escalaTipografia, fontSize }, fontSize, 56)),
            color: color ?? colors.cream,
            background: colorFondo ?? "rgba(15,23,42,0.92)",
            padding: "0.35em 0.7em",
            borderRadius: 12,
            borderBottom: `4px solid ${colors.accent}`,
            translate: `0 ${y}px`,
            scale,
          }}
        >
          {texto}
        </div>
      </div>
    </TransformBox>
  );
};

export type GlitchTextProps = TypographyProps & {
  texto?: string;
  color?: string;
  intensidad?: number;
  posicion?: BoxPosicion;
};

export const GlitchTextBlock: React.FC<GlitchTextProps> = ({
  texto = "IMPACTO",
  color,
  intensidad = 1,
  fontSize = 64,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const ff = !fontFamily || fontFamily === "figtree"
    ? fonts.display
    : resolveFontFamily(fontFamily);

  // Decay: glitch fuerte al inicio, limpio después
  const decay = interpolate(frame, [0, 36], [1, 0.08], {
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const burst = Math.sin(frame * 1.7) * Math.cos(frame * 0.9);
  const offset = burst * 6 * intensidad * decay;
  const opacity = interpolate(frame, [0, 6], [0, 1], { extrapolateRight: "clamp" });
  const exit = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const baseColor = color ?? colors.cream;
  const size = scaledFont(2.1, scaleOpts({ escalaTipografia, fontSize }, fontSize, 64));

  // whiteSpace:nowrap + sin límite de ancho (fix real, T04): con texto largo las 3
  // capas se salían del cuadro por ambos lados en una sola línea (confirmado con
  // render real). El efecto glitch solo necesita el desfase en px de las 3 capas;
  // no depende de que el texto sea una sola línea, así que se permite envolver y
  // se centra con textAlign, limitando el ancho al cuadro.
  const layer = (c: string, dx: number, dy: number, blend?: string): CSSProperties => ({
    position: "absolute",
    left: "50%",
    top: "50%",
    width: "90%",
    maxWidth: "90%",
    translate: `calc(-50% + ${dx}px) calc(-50% + ${dy}px)`,
    color: c,
    mixBlendMode: (blend as CSSProperties["mixBlendMode"]) ?? "normal",
    fontFamily: ff,
    fontWeight: 800,
    fontSize: size,
    textAlign: "center",
    lineHeight: 1.15,
    letterSpacing: "0.04em",
  });

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{ ...FILL_SURFACE, position: "relative", opacity: opacity * exit }}>
        <div style={layer(colors.secondary, -offset, offset * 0.4, "screen")}>{texto}</div>
        <div style={layer(colors.coral, offset, -offset * 0.3, "screen")}>{texto}</div>
        <div style={layer(baseColor, 0, 0)}>{texto}</div>
      </div>
    </TransformBox>
  );
};

export type TextHighlightProps = TypographyProps & {
  texto?: string;
  palabra?: string;
  color?: string;
  colorResalte?: string;
  posicion?: BoxPosicion;
};

/** Resalta una palabra con wipe spring (patrón Remotion word-highlight). */
export const TextHighlight: React.FC<TextHighlightProps> = ({
  texto = "Esto es tu marca",
  palabra = "marca",
  color,
  colorResalte,
  fontSize = 48,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const ff = resolveFontFamily(fontFamily);
  const full = String(texto);
  const word = String(palabra || "").trim();
  const idx = word ? full.toLowerCase().indexOf(word.toLowerCase()) : -1;
  const pre = idx >= 0 ? full.slice(0, idx) : full;
  const hit = idx >= 0 ? full.slice(idx, idx + word.length) : "";
  const post = idx >= 0 ? full.slice(idx + word.length) : "";

  const enter = interpolate(frame, [0, 12], [0, 1], {
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  const exit = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const wipe = spring({
    frame: Math.max(0, frame - 18),
    fps,
    config: { damping: 200 },
    durationInFrames: 20,
  });

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div
        style={{
          ...FILL_SURFACE,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          opacity: enter * exit,
          fontFamily: ff,
          fontWeight: 700,
          fontSize: scaledFont(1.6, scaleOpts({ escalaTipografia, fontSize }, fontSize, 48)),
          color: color ?? colors.cream,
          textAlign: "center",
          lineHeight: 1.25,
          padding: "0.5em",
        }}
      >
        <span>
          {pre}
          {hit ? (
            <span style={{ position: "relative", display: "inline-block" }}>
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: "50%",
                  height: "1.05em",
                  transform: `translateY(-50%) scaleX(${Math.max(0, Math.min(1, wipe))})`,
                  transformOrigin: "left center",
                  backgroundColor: colorResalte ?? colors.accent,
                  borderRadius: "0.15em",
                  zIndex: 0,
                }}
              />
              <span style={{ position: "relative", zIndex: 1, color: colors.charcoal }}>{hit}</span>
            </span>
          ) : null}
          {post}
        </span>
      </div>
    </TransformBox>
  );
};
