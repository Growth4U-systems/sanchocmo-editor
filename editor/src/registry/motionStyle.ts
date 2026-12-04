/**
 * Dirección de arte del movimiento de un proyecto: las curvas, duraciones y
 * escalonado que se usan POR DEFECTO al animar capas. La elige el usuario (o la
 * IA) una vez y la aplican tanto `setLayerMotion` como los presets manuales, de
 * modo que todo el vídeo se mueve con el mismo carácter. Lo que una capa indique
 * de forma explícita siempre manda sobre el estilo.
 */
import type { LayerEase } from "../compositions/motionLayers";

export type MotionStyle = {
  id: string;
  label: string;
  description: string;
  /** Curva de las entradas. */
  ease: LayerEase;
  /** Curva de las salidas. */
  outEase: LayerEase;
  /** Muelle de los acentos (pop). */
  emphasis: LayerEase;
  /** Duración de una entrada, en segundos. */
  enterSec: number;
  /** Duración de la salida respecto a la entrada (siempre < 1: lo que se va, se va rápido). */
  exitRatio: number;
  /** Frames entre unidades cuando una capa se parte por palabra, letra o hijo. */
  staggerFrames: number;
};

export const MOTION_STYLES = {
  energico: {
    id: "energico", label: "Enérgico", description: "Entra rápido y frena largo. Para lanzamientos, producto y formato corto.",
    ease: { bezier: [0.16, 1, 0.3, 1] }, outEase: { bezier: [0.3, 0, 0.8, 0.15] }, emphasis: { spring: { damping: 20, stiffness: 200 } },
    enterSec: 0.5, exitRatio: 0.66, staggerFrames: 3,
  },
  elegante: {
    id: "elegante", label: "Elegante", description: "Lento y continuo, sin sobresaltos. Para marca, lujo y piezas pausadas.",
    ease: { bezier: [0.2, 0, 0, 1] }, outEase: { bezier: [0.4, 0, 1, 1] }, emphasis: { spring: { damping: 200 } },
    enterSec: 0.8, exitRatio: 0.6, staggerFrames: 4,
  },
  editorial: {
    id: "editorial", label: "Editorial", description: "Preciso y seco, con escalonado corto. Para datos, explicación y contenido formativo.",
    ease: { bezier: [0.05, 0.7, 0.1, 1] }, outEase: { bezier: [0.3, 0, 0.8, 0.15] }, emphasis: { spring: { damping: 26, stiffness: 170 } },
    enterSec: 0.6, exitRatio: 0.6, staggerFrames: 2,
  },
  jugueton: {
    id: "jugueton", label: "Juguetón", description: "Con muelle y un punto de rebote en los acentos. Para tono cercano y desenfadado.",
    ease: { spring: { damping: 14, stiffness: 170 } }, outEase: { bezier: [0.3, 0, 0.8, 0.15] }, emphasis: { spring: { damping: 9, stiffness: 180 } },
    enterSec: 0.6, exitRatio: 0.5, staggerFrames: 3,
  },
} as const satisfies Record<string, MotionStyle>;

export type MotionStyleId = keyof typeof MOTION_STYLES;
export const DEFAULT_MOTION_STYLE_ID: MotionStyleId = "energico";
export const MOTION_STYLE_IDS = Object.keys(MOTION_STYLES) as MotionStyleId[];

/** Lo que se guarda en project.json. */
export type ProjectMotionStyle = { preset: string };

/** Estilo de un proyecto a partir de lo guardado (o de un id suelto); el de por defecto si no hay o no existe. */
export function resolveMotionStyle(raw: unknown): MotionStyle {
  const id = typeof raw === "string" ? raw : raw && typeof raw === "object" ? (raw as ProjectMotionStyle).preset : undefined;
  return (MOTION_STYLES as Record<string, MotionStyle>)[String(id)] ?? MOTION_STYLES[DEFAULT_MOTION_STYLE_ID];
}
