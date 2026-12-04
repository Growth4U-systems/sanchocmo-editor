import { AbsoluteFill, Img, interpolate, useCurrentFrame } from "remotion";
import { useBrand } from "../../brand";

type WatermarkProps = {
  position?: "top-right" | "top-left" | "bottom-right" | "bottom-left";
};

const POSITION_STYLES: Record<NonNullable<WatermarkProps["position"]>, React.CSSProperties> = {
  "top-right": { top: 36, right: 48 },
  "top-left": { top: 36, left: 48 },
  "bottom-right": { bottom: 36, right: 48 },
  "bottom-left": { bottom: 36, left: 48 },
};

function WatermarkPill({ opacity }: { opacity: number }) {
  const { colors, logoSrc } = useBrand();
  return (
    <div
      style={{
        opacity,
        display: "flex",
        alignItems: "center",
        gap: 8,
        backgroundColor: "rgba(44, 43, 43, 0.55)",
        backdropFilter: "blur(6px)",
        padding: "0.4em 0.9em",
        borderRadius: 999,
        maxWidth: "100%",
      }}
    >
      <div
        style={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          backgroundColor: colors.accent,
          flexShrink: 0,
        }}
      />
      <Img
        src={logoSrc}
        style={{ height: "1.2em", width: "auto", opacity: 0.9, maxWidth: "100%" }}
      />
    </div>
  );
}

/** Sin `position`: llena el transform box. Con `position`: esquina fija (composiciones legacy). */
export const Watermark: React.FC<WatermarkProps> = ({ position }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 20], [0, 0.6], { extrapolateRight: "clamp" });

  if (!position) {
    return (
      <div style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        pointerEvents: "none",
        containerType: "size",
        fontSize: "min(3.2cqw, 10cqh)",
      }}>
        <WatermarkPill opacity={opacity} />
      </div>
    );
  }

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div style={{ position: "absolute", ...POSITION_STYLES[position] }}>
        <WatermarkPill opacity={opacity} />
      </div>
    </AbsoluteFill>
  );
};
