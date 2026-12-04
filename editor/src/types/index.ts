export type TitleCardProps = {
  title: string;
  subtitle?: string;
  position?: "top" | "center" | "bottom";
  colorScheme?: "dark" | "light";
};

export type IntroProps = {
  showTagline?: boolean;
};

export type LowerThirdProps = {
  name: string;
  role?: string;
};

export type TextOverlayProps = {
  text: string;
  startFrame: number;
  endFrame: number;
};
