import type { BoxAlign, ScaleOpts } from "./motionLayout";

/** Props tipográficas compartidas (inspector → componente) */
export type TypographyProps = {
  escalaTipografia?: number;
  fontSize?: number;
  fontSizeSecundario?: number;
  fontSizeBoton?: number;
  iconSize?: number;
  alturaBarra?: number;
  fontFamily?: string;
};

export type BoxPosicion = "top" | "center" | "bottom";
export type BoxAlineacionH = "left" | "center" | "right";

/** Mapea alineación horizontal del inspector → align de TransformBox */
export function boxAlignFromHorizontal(h?: BoxAlineacionH): BoxAlign {
  if (h === "left") return "start";
  if (h === "right") return "end";
  return "stretch";
}

export function getEscala(p?: Pick<TypographyProps, "escalaTipografia">): number {
  return p?.escalaTipografia ?? 1;
}

export function scaleOpts(
  p: TypographyProps | undefined,
  px?: number,
  ref = 28,
): ScaleOpts {
  return { escala: getEscala(p), px, ref };
}
