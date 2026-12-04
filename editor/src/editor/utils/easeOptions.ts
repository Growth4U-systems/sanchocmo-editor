import type { LayerEase } from "../../compositions/motionLayers";
import { LAYER_EASE_PRESETS } from "../../registry/aiMotion";

/** Curvas con nombre que se ofrecen en los selectores de keyframes (caja y capas). */
export const EASE_OPTIONS: { id: string; label: string; ease: LayerEase }[] = [
  { id: "linear", label: "Lineal", ease: "linear" },
  { id: "snap", label: "Rápida y frena", ease: LAYER_EASE_PRESETS.snap! },
  { id: "soft", label: "Suave", ease: LAYER_EASE_PRESETS.soft! },
  { id: "emphasized", label: "Enfática", ease: LAYER_EASE_PRESETS.emphasized! },
  { id: "accelerate", label: "Acelera (salidas)", ease: LAYER_EASE_PRESETS.accelerate! },
  { id: "ease-out", label: "Frenada", ease: "ease-out" },
  { id: "ease-in", label: "Arranque", ease: "ease-in" },
  { id: "ease-in-out", label: "Entra y sale suave", ease: "ease-in-out" },
  { id: "spring", label: "Muelle seco", ease: LAYER_EASE_PRESETS.spring! },
  { id: "spring-soft", label: "Muelle sin rebote", ease: LAYER_EASE_PRESETS["spring-soft"]! },
  { id: "spring-bouncy", label: "Muelle con rebote", ease: LAYER_EASE_PRESETS["spring-bouncy"]! },
  { id: "hold", label: "Salto (sin interpolar)", ease: "hold" },
];

/** Id de la opción que coincide con una curva, o "custom" si es una curva a medida. */
export const easeOptionId = (ease: LayerEase | undefined): string =>
  EASE_OPTIONS.find(o => JSON.stringify(o.ease) === JSON.stringify(ease ?? "linear"))?.id ?? "custom";

export const easeFromOptionId = (id: string): LayerEase | undefined => EASE_OPTIONS.find(o => o.id === id)?.ease;
