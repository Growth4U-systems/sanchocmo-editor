import type { FieldDef } from "../registry/types";

export type ClipMaskProps = {
  maskEnabled?: boolean;
  maskShape?: "rect" | "ellipse";
  maskX?: number;
  maskY?: number;
  maskW?: number;
  maskH?: number;
  maskFeather?: number;
};

export const CLIP_MASK_DEFAULTS: ClipMaskProps = {
  maskEnabled: false,
  maskShape: "ellipse",
  maskX: 50,
  maskY: 50,
  maskW: 80,
  maskH: 80,
  maskFeather: 0,
};

export const CLIP_MASK_FIELDS: FieldDef[] = [
  { label: "Máscara activa", key: "maskEnabled", type: "boolean", group: "style" },
  { label: "Forma", key: "maskShape", type: "chips", group: "style", chips: [
    { value: "rect", label: "Rect" },
    { value: "ellipse", label: "Elipse" },
  ] },
  { label: "Centro X %", key: "maskX", type: "number", group: "style", min: 0, max: 100, step: 1 },
  { label: "Centro Y %", key: "maskY", type: "number", group: "style", min: 0, max: 100, step: 1 },
  { label: "Ancho %", key: "maskW", type: "number", group: "style", min: 5, max: 100, step: 1 },
  { label: "Alto %", key: "maskH", type: "number", group: "style", min: 5, max: 100, step: 1 },
  { label: "Suavizado", key: "maskFeather", type: "range", group: "style", min: 0, max: 40, step: 1 },
];

export function readClipMask(props: Record<string, unknown>): Required<ClipMaskProps> {
  return {
    maskEnabled: !!props.maskEnabled,
    maskShape: props.maskShape === "rect" ? "rect" : "ellipse",
    maskX: Math.min(100, Math.max(0, Number(props.maskX) || 50)),
    maskY: Math.min(100, Math.max(0, Number(props.maskY) || 50)),
    maskW: Math.min(100, Math.max(5, Number(props.maskW) || 80)),
    maskH: Math.min(100, Math.max(5, Number(props.maskH) || 80)),
    maskFeather: Math.min(40, Math.max(0, Number(props.maskFeather) || 0)),
  };
}

export function maskClipPath(mask: ReturnType<typeof readClipMask>): string | undefined {
  if (!mask.maskEnabled) return undefined;
  const fx = mask.maskFeather;
  if (mask.maskShape === "ellipse") {
    const rx = mask.maskW / 2;
    const ry = mask.maskH / 2;
    return `ellipse(${rx}% ${ry}% at ${mask.maskX}% ${mask.maskY}%)`;
  }
  const left = mask.maskX - mask.maskW / 2;
  const top = mask.maskY - mask.maskH / 2;
  return `inset(${top}% ${100 - left - mask.maskW}% ${100 - top - mask.maskH}% ${left}% round ${fx}px)`;
}
