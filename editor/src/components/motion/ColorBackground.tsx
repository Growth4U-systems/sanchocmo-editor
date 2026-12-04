export type ColorBackgroundProps = {
  color?: string;
  color2?: string;
  angulo?: number;
  opacidad?: number;
};

export const ColorBackground: React.FC<ColorBackgroundProps> = ({
  color = "#0F172A",
  color2,
  angulo = 180,
  opacidad = 1,
}) => {
  const background = color2
    ? `linear-gradient(${angulo}deg, ${color}, ${color2})`
    : color;

  return (
    <div style={{
      width: "100%",
      height: "100%",
      background,
      opacity: opacidad,
    }} />
  );
};
