import { AbsoluteFill, Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts, useBrand } from "../../brand";
import { TransformBox, scaledFont, FILL_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type LogoRevealProps = TypographyProps & {
  src?: string;
  nombre?: string;
  estilo?: "fade" | "bounce" | "glitch" | "spin";
  colorFondo?: string;
  colorTexto?: string;
  mostrarNombre?: boolean;
  posicion?: BoxPosicion;
};

/** Reveal del logo de la marca (o URL custom) — 100% Remotion hooks. */
export const LogoReveal: React.FC<LogoRevealProps> = ({
  src,
  nombre,
  estilo = "fade",
  colorFondo = colors.charcoal,
  colorTexto,
  mostrarNombre = true,
  fontSize = 28,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const ff = resolveFontFamily(fontFamily);
  const brand = useBrand();
  const logoSrc = src && String(src).trim() ? String(src) : brand.logoSrc;
  const nombreFinal = (nombre ?? "").trim() || brand.name;

  const progress = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 90, mass: 0.75 },
  });
  const bounce = spring({
    frame,
    fps,
    from: 0,
    to: 1,
    config: { damping: 9, stiffness: 130, mass: 0.65 },
  });
  const spin = interpolate(frame, [0, 28], [180, 0], {
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  const glitchDecay = interpolate(frame, [0, 30], [1, 0], {
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const glitchX = Math.sin(frame * 2.1) * 8 * glitchDecay;
  const textIn = spring({
    frame: Math.max(0, frame - 14),
    fps,
    config: { damping: 16, stiffness: 70 },
  });
  const exit = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  let logoScale = 0.82 + 0.18 * progress;
  let logoOpacity = progress;
  let logoRotate = 0;
  let logoTx = 0;

  if (estilo === "bounce") {
    logoScale = 0.5 + 0.5 * bounce;
    logoOpacity = bounce;
  } else if (estilo === "spin") {
    logoScale = 0.7 + 0.3 * progress;
    logoOpacity = progress;
    logoRotate = spin;
  } else if (estilo === "glitch") {
    logoOpacity = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
    logoScale = 1;
    logoTx = glitchX;
  }

  return (
    <TransformBox posicion={posicion ?? "center"} style={{ padding: 0 }}>
      <div
        style={{
          ...FILL_SURFACE,
          background: colorFondo,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1em",
          opacity: exit,
        }}
      >
        <div style={{ position: "relative", width: "42%", maxWidth: 280 }}>
          {estilo === "glitch" ? (
            <>
              <Img
                src={logoSrc}
                style={{
                  width: "100%",
                  height: "auto",
                  opacity: logoOpacity * 0.55,
                  translate: `${-logoTx}px 0`,
                  filter: "hue-rotate(160deg)",
                }}
              />
              <Img
                src={logoSrc}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "auto",
                  opacity: logoOpacity * 0.45,
                  translate: `${logoTx}px 0`,
                  filter: "hue-rotate(-40deg)",
                }}
              />
            </>
          ) : null}
          <Img
            src={logoSrc}
            style={{
              width: "100%",
              height: "auto",
              opacity: logoOpacity,
              scale: logoScale,
              rotate: `${logoRotate}deg`,
              translate: `${logoTx}px 0`,
              position: estilo === "glitch" ? "absolute" : "relative",
              inset: estilo === "glitch" ? 0 : undefined,
            }}
          />
        </div>
        {mostrarNombre ? (
          <div
            style={{
              fontFamily: ff,
              fontWeight: 700,
              fontSize: scaledFont(0.95, scaleOpts({ escalaTipografia, fontSize }, fontSize, 28)),
              color: colorTexto ?? colors.cream,
              opacity: textIn,
              translate: `0 ${(1 - textIn) * 16}px`,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
            }}
          >
            {nombreFinal}
          </div>
        ) : null}
        <div
          style={{
            width: 120,
            height: 3,
            background: colors.accent,
            borderRadius: 2,
            scale: `${interpolate(frame, [22, 42], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })} 1`,
            transformOrigin: "center",
          }}
        />
      </div>
    </TransformBox>
  );
};

export type ChapterTitleProps = TypographyProps & {
  capitulo?: string;
  titulo?: string;
  subtitulo?: string;
  colorFondo?: string;
  colorTitulo?: string;
  colorTexto?: string;
  posicion?: BoxPosicion;
  fullBleed?: boolean;
};

export const ChapterTitle: React.FC<ChapterTitleProps> = ({
  capitulo = "01",
  titulo = "El método",
  subtitulo = "Capítulo",
  colorFondo = colors.charcoal,
  colorTitulo,
  colorTexto,
  fontSize = 42,
  fontSizeSecundario = 18,
  escalaTipografia,
  posicion = "center",
  fontFamily,
  fullBleed = true,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const ff = resolveFontFamily(fontFamily);
  const titleFont = !fontFamily || fontFamily === "figtree"
    ? fonts.display
    : ff;

  const numScale = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 90 },
  });
  const labelOp = interpolate(frame, [4, 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const titleOp = interpolate(frame, [16, 34], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const titleY = interpolate(frame, [16, 34], [18, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  const lineW = interpolate(frame, [10, 36], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const exit = interpolate(frame, [durationInFrames - 12, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const inner = (
    <div
      style={{
        ...FILL_SURFACE,
        background: colorFondo,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "0.55em",
        opacity: exit,
      }}
    >
      <div
        style={{
          fontFamily: ff,
          fontSize: scaledFont(0.55, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 18)),
          fontWeight: 600,
          letterSpacing: "0.28em",
          textTransform: "uppercase",
          color: colorTexto ?? colors.secondary,
          opacity: labelOp,
        }}
      >
        {subtitulo}
      </div>
      <div
        style={{
          fontFamily: titleFont,
          fontSize: scaledFont(2.8, scaleOpts({ escalaTipografia, fontSize }, fontSize * 1.6, 96)),
          fontWeight: 800,
          color: colors.accent,
          lineHeight: 1,
          scale: numScale,
        }}
      >
        {capitulo}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 16, width: "55%" }}>
        <div style={{ flex: 1, height: 2, background: colors.primary, scale: `${lineW} 1`, transformOrigin: "right center" }} />
        <div style={{ flex: 1, height: 2, background: colors.accent, scale: `${lineW} 1`, transformOrigin: "left center" }} />
      </div>
      <div
        style={{
          fontFamily: titleFont,
          fontSize: scaledFont(1.4, scaleOpts({ escalaTipografia, fontSize }, fontSize, 42)),
          fontWeight: 700,
          color: colorTitulo ?? colors.cream,
          opacity: titleOp,
          translate: `0 ${titleY}px`,
          textAlign: "center",
        }}
      >
        {titulo}
      </div>
    </div>
  );

  if (fullBleed) {
    return <AbsoluteFill style={{ pointerEvents: "none" }}>{inner}</AbsoluteFill>;
  }
  return <TransformBox posicion={posicion ?? "center"} style={{ padding: 0 }}>{inner}</TransformBox>;
};
