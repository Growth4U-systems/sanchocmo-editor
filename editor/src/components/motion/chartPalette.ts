import { colors } from "../../brand";

/** Paleta de marca para series de gráficos */
export const CHART_PALETTE = [
  colors.accent,
  colors.primary,
  colors.secondary,
  colors.amber,
  colors.coral,
  colors.teal,
] as const;

export function chartColorAt(i: number, override?: string): string {
  return override ?? CHART_PALETTE[i % CHART_PALETTE.length];
}
