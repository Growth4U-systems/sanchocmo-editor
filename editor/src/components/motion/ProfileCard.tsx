import { Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { colors, fonts } from "../../brand";
import { TransformBox, scaledFont, scaledSize, CARD_SURFACE } from "./motionLayout";
import { scaleOpts, type TypographyProps, type BoxPosicion } from "./typography";

export type ProfileCardProps = TypographyProps & {
  nombre?: string;
  cargo?: string;
  bio?: string;
  avatarUrl?: string;
  iniciales?: string;
  emoji?: string;
  layout?: "horizontal" | "vertical";
  colorFondo?: string;
  colorNombre?: string;
  colorCargo?: string;
  colorBio?: string;
  colorAvatar?: string;
  posicion?: BoxPosicion;
};

export const ProfileCard: React.FC<ProfileCardProps> = ({
  nombre = "María García",
  cargo = "Account Executive · SaaS",
  bio = "Especialista en ventas B2B con +8 años de experiencia.",
  avatarUrl = "",
  iniciales = "",
  emoji = "👤",
  layout = "horizontal",
  colorFondo,
  colorNombre,
  colorCargo,
  colorBio,
  colorAvatar,
  fontSize = 28,
  fontSizeSecundario = 15,
  iconSize = 80,
  escalaTipografia,
  posicion = "center",
  fontFamily,
}) => {
  const ff = resolveFontFamily(fontFamily);
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const opacity = interpolate(frame, [0, 12], [0, 1], { extrapolateRight: "clamp" });
  const exitOpacity = interpolate(frame, [durationInFrames - 14, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp", extrapolateRight: "clamp",
  });
  const slideY = spring({ frame, fps, from: 4, to: 0, config: { damping: 18, stiffness: 100 } });
  const avatarScale = spring({ frame: Math.max(0, frame - 4), fps, from: 0.6, to: 1, config: { damping: 14, stiffness: 140 } });

  const initials = iniciales || nombre.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();
  const isVertical = layout === "vertical";
  const avatarDim = scaledSize(isVertical ? 1.4 : 1.2, scaleOpts({ escalaTipografia, iconSize }, iconSize, 80));

  const avatarEl = avatarUrl ? (
    <Img src={avatarUrl} style={{
      width: avatarDim, height: avatarDim, borderRadius: 99,
      objectFit: "cover", border: `0.15em solid ${colors.accent}`,
      transform: `scale(${avatarScale})`, flexShrink: 0,
    }} />
  ) : (
    <div style={{
      width: avatarDim, height: avatarDim, borderRadius: 99,
      background: colorAvatar ?? colors.primary,
      border: `0.15em solid ${colors.accent}`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: fonts.display,
      fontSize: scaledFont(isVertical ? 1.4 : 1.1, scaleOpts({ escalaTipografia })),
      fontWeight: 800, color: colors.cream,
      transform: `scale(${avatarScale})`, flexShrink: 0,
    }}>{emoji && emoji.length <= 2 ? emoji : initials}</div>
  );

  return (
    <TransformBox posicion={posicion ?? "center"}>
      <div style={{
        ...CARD_SURFACE,
        opacity: opacity * exitOpacity,
        transform: `translateY(${slideY}%)`,
        flexDirection: isVertical ? "column" : "row",
        // flex-start en horizontal (fix real, T04): con nombre+cargo+bio largos
        // (varias líneas), centrar el avatar contra el bloque combinado lo dejaba
        // flotando a mitad de párrafo en vez de anclado arriba — mismo bug ya
        // confirmado y corregido en AlertBanner. En vertical (avatar arriba del
        // texto, todo centrado) el problema no aplica.
        alignItems: isVertical ? "center" : "flex-start",
        justifyContent: "center",
        gap: isVertical ? "0.8em" : "1em",
        background: colorFondo ?? "rgba(29,29,27,0.92)",
        borderRadius: 18,
        padding: isVertical ? "1.4em 1.6em" : "1.1em 1.4em",
        border: "1px solid rgba(34,211,238,0.15)",
        textAlign: isVertical ? "center" : "left",
      }}>
        {avatarEl}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: fonts.display,
            fontSize: scaledFont(isVertical ? 1.3 : 1.1, scaleOpts({ escalaTipografia, fontSize }, fontSize, 28)),
            fontWeight: 700, lineHeight: 1.1,
            color: colorNombre ?? colors.cream, marginBottom: "0.2em",
          }}>{nombre}</div>
          <div style={{
            fontFamily: ff, fontSize: scaledFont(0.6, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario, 15)),
            fontWeight: 600,
            color: colorCargo ?? colors.accent, marginBottom: bio ? "0.4em" : 0,
          }}>{cargo}</div>
          {bio && (
            <div style={{
              fontFamily: ff, fontSize: scaledFont(0.55, scaleOpts({ escalaTipografia, fontSizeSecundario }, fontSizeSecundario ? fontSizeSecundario * 0.9 : undefined, 15)),
              fontWeight: 400, lineHeight: 1.4,
              color: colorBio ?? colors.secondary,
            }}>{bio}</div>
          )}
        </div>
      </div>
    </TransformBox>
  );
};
