import { Easing, Img, interpolate, useCurrentFrame, useVideoConfig } from "remotion";

type ImageOverlayProps = {
  src: string;
  opacidad?: number;
  animacion?: "ninguna" | "fade" | "slide-up" | "kenburns" | "zoom-in";
  objectFit?: "contain" | "cover" | "fill";
  /** Zoom final Ken Burns (1 = sin zoom) */
  kenScale?: number;
  /** Desplazamiento % en X al final del Ken Burns */
  kenX?: number;
  /** Desplazamiento % en Y al final del Ken Burns */
  kenY?: number;
};

/**
 * Imagen en timeline. Animaciones frame-driven (Remotion):
 * nunca CSS @keyframes / transition.
 */
export const ImageOverlay: React.FC<ImageOverlayProps> = ({
  src,
  opacidad = 1,
  animacion = "fade",
  objectFit = "contain",
  kenScale = 1.18,
  kenX = -4,
  kenY = -3,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const fadeOpacity = interpolate(frame, [0, 15], [0, opacidad], {
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });
  const translateY = interpolate(frame, [0, 15], [8, 0], {
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.16, 1, 0.3, 1),
  });

  let computedOpacity = opacidad;
  let scale = 1;
  let tx = 0;
  let ty = 0;

  if (animacion === "fade") {
    computedOpacity = fadeOpacity;
  } else if (animacion === "slide-up") {
    computedOpacity = fadeOpacity;
    ty = translateY;
  } else if (animacion === "zoom-in") {
    computedOpacity = fadeOpacity;
    scale = interpolate(frame, [0, Math.min(40, durationInFrames)], [1.12, 1], {
      extrapolateRight: "clamp",
      easing: Easing.bezier(0.16, 1, 0.3, 1),
    });
  } else if (animacion === "kenburns") {
    computedOpacity = fadeOpacity;
    const end = Math.max(durationInFrames - 1, 1);
    scale = interpolate(frame, [0, end], [1, kenScale], {
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.quad),
    });
    tx = interpolate(frame, [0, end], [0, kenX], {
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.quad),
    });
    ty = interpolate(frame, [0, end], [0, kenY], {
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.quad),
    });
  }

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
        overflow: "hidden",
      }}
    >
      <Img
        src={src}
        style={{
          display: "block",
          width: "100%",
          height: "100%",
          objectFit: animacion === "kenburns" ? "cover" : objectFit,
          opacity: computedOpacity,
          scale,
          translate: `${tx}% ${ty}%`,
        }}
      />
    </div>
  );
};
