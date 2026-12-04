import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";

type GlitchTransitionProps = {
  durationInFrames?: number;
};

export const GlitchTransition: React.FC<GlitchTransitionProps> = ({
  durationInFrames = 20,
}) => {
  const frame = useCurrentFrame();
  const half = durationInFrames / 2;

  const opacity = interpolate(
    frame,
    [0, 3, half - 2, half, durationInFrames - 3, durationInFrames],
    [0, 1, 1, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  // Desplazamientos caóticos por canal de color
  const rX = frame % 5 === 0 ? (Math.sin(frame * 7.3) * 20) : 0;
  const gX = frame % 3 === 0 ? (Math.cos(frame * 5.1) * -15) : 0;
  const bX = frame % 4 === 0 ? (Math.sin(frame * 9.7) * 10) : 0;

  const sliceY = (frame * 37) % 100;
  const sliceH = 4 + (frame % 8);

  return (
    <AbsoluteFill style={{ opacity, pointerEvents: "none", overflow: "hidden" }}>
      {/* Canal Rojo */}
      <AbsoluteFill
        style={{
          backgroundColor: `rgba(99,102,241,0.6)`,
          mixBlendMode: "screen",
          transform: `translateX(${rX}px)`,
        }}
      />
      {/* Canal Verde */}
      <AbsoluteFill
        style={{
          backgroundColor: `rgba(34,211,238,0.4)`,
          mixBlendMode: "screen",
          transform: `translateX(${gX}px)`,
        }}
      />
      {/* Canal Azul */}
      <AbsoluteFill
        style={{
          backgroundColor: `rgba(185,203,255,0.5)`,
          mixBlendMode: "screen",
          transform: `translateX(${bX}px)`,
        }}
      />
      {/* Slice horizontal */}
      <AbsoluteFill>
        <div
          style={{
            position: "absolute",
            top: `${sliceY}%`,
            left: 0,
            right: 0,
            height: `${sliceH}px`,
            backgroundColor: "rgba(34,211,238,0.9)",
            mixBlendMode: "overlay",
          }}
        />
      </AbsoluteFill>
      {/* Base oscura */}
      <AbsoluteFill
        style={{
          backgroundColor: "#0D0D0F",
          opacity: interpolate(frame, [0, 4, half - 4, half], [0, 0.8, 0.8, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      />
    </AbsoluteFill>
  );
};
