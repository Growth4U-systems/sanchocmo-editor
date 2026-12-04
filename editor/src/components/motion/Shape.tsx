import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { TransformBox } from "./motionLayout";

export type ShapeProps = {
  tipo?: "rectangle" | "circle" | "line";
  colorRelleno?: string;
  colorBorde?: string;
  grosorBorde?: number;
  bordeRadio?: number;
  opacidad?: number;
  grosorLinea?: number;
  orientacion?: "horizontal" | "vertical" | "diagonal45" | "diagonal135";
  fadeIn?: boolean;
};

export const Shape: React.FC<ShapeProps> = ({
  tipo = "rectangle",
  colorRelleno = "#6366F1",
  colorBorde = "transparent",
  grosorBorde = 0,
  bordeRadio = 0,
  opacidad = 1,
  grosorLinea = 6,
  orientacion = "horizontal",
  fadeIn = true,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();

  const opacity =
    (fadeIn
      ? interpolate(frame, [0, 10, durationInFrames - 8, durationInFrames], [0, 1, 1, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1) * opacidad;

  const border = grosorBorde > 0 ? `${grosorBorde}px solid ${colorBorde}` : "none";

  if (tipo === "line") {
    const isVertical = orientacion === "vertical";
    const isDiag45 = orientacion === "diagonal45";
    const isDiag135 = orientacion === "diagonal135";
    const rotate = isDiag45 ? "45deg" : isDiag135 ? "135deg" : "0deg";

    return (
      <TransformBox>
        <div
          style={{
            opacity,
            width: isVertical ? grosorLinea : "100%",
            height: isVertical ? "100%" : grosorLinea,
            background: colorRelleno,
            borderRadius: grosorLinea / 2,
            transform: isDiag45 || isDiag135 ? `rotate(${rotate})` : undefined,
          }}
        />
      </TransformBox>
    );
  }

  if (tipo === "circle") {
    return (
      <TransformBox>
        <div
          style={{
            opacity,
            width: "100%",
            height: "100%",
            maxWidth: "100%",
            aspectRatio: "1",
            background: colorRelleno,
            border,
            borderRadius: "50%",
          }}
        />
      </TransformBox>
    );
  }

  return (
    <TransformBox>
      <div
        style={{
          opacity,
          width: "100%",
          height: "100%",
          background: colorRelleno,
          border,
          borderRadius: bordeRadio,
          boxSizing: "border-box",
        }}
      />
    </TransformBox>
  );
};
