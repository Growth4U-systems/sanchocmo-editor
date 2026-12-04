type Props = {
  samples: number[];
};

/**
 * Waveform SVG inline para clips de audio en la timeline.
 * Renderiza barras verticales proporcionales a cada muestra.
 */
export function TimelineWaveform({ samples }: Props) {
  if (!samples || samples.length === 0) return null;
  const w = 200;
  const h = 24;
  const barW = w / samples.length;
  return (
    <svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      style={{
        position: "absolute", inset: 0,
        pointerEvents: "none", opacity: 0.55,
        color: "#fff",
      }}
    >
      {samples.map((s, i) => {
        const v = Math.max(0.05, Math.abs(s));
        const barH = v * h;
        return (
          <rect
            key={i}
            x={i * barW}
            y={(h - barH) / 2}
            width={Math.max(0.5, barW - 0.5)}
            height={barH}
            fill="currentColor"
          />
        );
      })}
    </svg>
  );
}
