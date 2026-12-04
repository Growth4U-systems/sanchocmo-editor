import type { FieldDef } from "../registry/types";
import { CLIP_MASK_DEFAULTS, CLIP_MASK_FIELDS, readClipMask } from "./masks";

export type ClipEffectProps = {
  effectBlur?: number;
  effectBrightness?: number;
  effectContrast?: number;
  effectSaturation?: number;
  effectVignette?: number;
};

export const CLIP_EFFECT_DEFAULTS: ClipEffectProps = {
  effectBlur: 0,
  effectBrightness: 100,
  effectContrast: 100,
  effectSaturation: 100,
  effectVignette: 0,
};

export const CLIP_EFFECT_FIELDS: FieldDef[] = [
  {
    label: "Desenfoque",
    key: "effectBlur",
    type: "range",
    group: "style",
    min: 0,
    max: 20,
    step: 0.5,
    hint: "px",
  },
  {
    label: "Brillo",
    key: "effectBrightness",
    type: "range",
    group: "style",
    min: 50,
    max: 150,
    step: 5,
    hint: "100 = normal",
  },
  {
    label: "Contraste",
    key: "effectContrast",
    type: "range",
    group: "style",
    min: 50,
    max: 150,
    step: 5,
    hint: "100 = normal",
  },
  {
    label: "Saturación",
    key: "effectSaturation",
    type: "range",
    group: "style",
    min: 0,
    max: 200,
    step: 5,
    hint: "100 = normal",
  },
  {
    label: "Viñeta",
    key: "effectVignette",
    type: "range",
    group: "style",
    min: 0,
    max: 1,
    step: 0.05,
  },
  ...CLIP_MASK_FIELDS,
];

export const CLIP_VISUAL_DEFAULTS = { ...CLIP_EFFECT_DEFAULTS, ...CLIP_MASK_DEFAULTS };

export function readClipEffects(props: Record<string, unknown>) {
  const mask = readClipMask(props);
  return {
    effectBlur: Math.max(0, Number(props.effectBlur) || 0),
    effectBrightness: Math.min(150, Math.max(50, Number(props.effectBrightness) || 100)),
    effectContrast: Math.min(150, Math.max(50, Number(props.effectContrast) || 100)),
    effectSaturation: Math.min(200, Math.max(0, Number(props.effectSaturation) || 100)),
    effectVignette: Math.min(1, Math.max(0, Number(props.effectVignette) || 0)),
    ...mask,
  };
}

export function hasActiveEffects(props: Record<string, unknown>): boolean {
  const e = readClipEffects(props);
  return e.effectBlur > 0
    || e.effectBrightness !== 100
    || e.effectContrast !== 100
    || e.effectSaturation !== 100
    || e.effectVignette > 0
    || e.maskEnabled;
}
