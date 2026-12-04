import { editableFieldsSchema } from "./editableDesign";
import { z } from "zod";
import type { ClipType } from "../compositions/DynamicSequence";
import { CLIP_META } from "./clipMeta";
import { coerceDataProps } from "./aiDataCoerce";
import { MAX_ZOOMS } from "../compositions/videoZoom";
import { LAYER_PROPS, LAYER_SPLITS, STAGGER_ORIGINS, MAX_LAYERS, MAX_LAYER_KEYS } from "../compositions/motionLayers";

const layerEaseSchema = z.union([
  z.enum(["linear", "hold", "ease-in-out", "ease-in", "ease-out"]),
  z.object({ bezier: z.tuple([z.number(), z.number(), z.number(), z.number()]) }),
  z.object({ spring: z.object({ damping: z.number().positive(), stiffness: z.number().positive().optional(), mass: z.number().positive().optional() }) }),
]);
/** `props.words` de los subtítulos por palabra: tiempos en segundos del archivo de origen. */
export const timedWordsSchema = z.array(z.object({
  text: z.string().min(1).max(80),
  start: z.number().min(0),
  end: z.number().min(0),
  emphasis: z.boolean().optional(),
})).max(6000);

/** `props.zooms` de un clip de vídeo: tramos de zoom en frames locales (ver videoZoom.ts). */
export const videoZoomsSchema = z.array(z.object({
  start: z.number().int().min(0),
  end: z.number().int().min(1),
  scale: z.number().min(1).max(3),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  ramp: z.number().int().min(0).max(60),
})).max(MAX_ZOOMS);

/** Forma guardada de `props.layers` (keyframes explícitos por frame). La IA escribe una forma más laxa: ver `normalizeAiLayers`. */
export const motionLayersSchema = z.array(z.object({
  target: z.string().min(1).max(60),
  name: z.string().max(60).optional(),
  split: z.enum(LAYER_SPLITS).optional(),
  stagger: z.object({ frames: z.number().min(0).max(60), from: z.enum(STAGGER_ORIGINS).optional(), seed: z.string().max(40).optional() }).optional(),
  tracks: z.partialRecord(z.enum(LAYER_PROPS as [string, ...string[]]), z.array(z.object({
    frame: z.number().int(),
    value: z.union([z.number(), z.string().max(40)]),
    ease: layerEaseSchema.optional(),
  })).max(MAX_LAYER_KEYS)),
  origin: z.string().max(40).optional(),
  perspective: z.number().min(20).max(1000).optional(),
  hidden: z.boolean().optional(),
})).max(MAX_LAYERS);

/** The inspector registry is also the contract for newly generated/edited props.
 * Legacy props are preserved; validate the patch, never silently strip user data. */
const cache = new Map<string, z.ZodType<Record<string, unknown>>>();
export function clipPropsSchema(type: ClipType): z.ZodType<Record<string, unknown>> {
  const cached = cache.get(type);
  if (cached) return cached;
  const meta = CLIP_META[type];
  if (!meta) throw new Error(`Tipo de clip desconocido: ${type}`);
  const shape: Record<string, z.ZodType> = {};
  for (const [key, value] of Object.entries(meta.defaultProps)) {
    shape[key] = (typeof value === "number" ? z.number() : typeof value === "boolean" ? z.boolean() : z.string()).optional();
  }
  for (const field of meta.fields) {
    let schema: z.ZodType = z.string().max(200_000);
    if (field.type === "number" || field.type === "range") {
      let number = z.number();
      if (field.min != null) number = number.min(field.min);
      if (field.max != null) number = number.max(field.max);
      schema = number;
    } else if (field.type === "boolean") schema = z.boolean();
    else if (field.options?.length || field.chips?.length) {
      schema = z.enum((field.options ?? field.chips)!.map(c => c.value) as [string, ...string[]]);
    }
    shape[field.key] = schema.optional();
  }
  for (const key of ["html", "css", "customCss"]) shape[key] = z.string().max(200_000).optional();
  shape.motion = z.enum(["hero", "lower-third", "kpi", "panel", "cta", "soft"]).optional();
  for (const key of ["entrada", "salida"]) shape[key] = z.string().max(40).optional();
  for (const key of ["duracionEntrada", "duracionSalida", "delayEntrada"]) shape[key] = z.number().min(0).max(60).optional();
  shape.editable = editableFieldsSchema.optional();
  shape.layers = motionLayersSchema.optional();
  if (type === "wordcaptions") shape.words = timedWordsSchema.optional();
  if (type === "video") shape.zooms = videoZoomsSchema.optional();
  shape.sinMargen = z.boolean().optional();
  shape.originalHtml = z.string().max(200_000).optional();
  const schema = z.strictObject(shape);
  cache.set(type, schema);
  return schema;
}

export function validateClipProps(type: ClipType, props: unknown): Record<string, unknown> {
  const input = props && typeof props === "object" && !Array.isArray(props)
    ? coerceDataProps(type, props as Record<string, unknown>) : props;
  const result = clipPropsSchema(type).safeParse(input);
  if (!result.success) throw new Error(`${type}.props: ${result.error.issues.map(i => `${i.path.join(".") || "propiedades"}: ${i.message}`).join("; ")}`);
  return result.data;
}

export const aiBlockSchema = z.object({
  type: z.enum(Object.keys(CLIP_META) as [ClipType, ...ClipType[]]).refine(type => !["video", "audio"].includes(type), "Los medios requieren un asset existente."),
  track: z.number().int().min(0).max(100).default(2),
  startSec: z.number().min(0).max(3600).default(0),
  durationSec: z.number().min(1).max(3600).default(3),
  props: z.record(z.string(), z.unknown()),
  transform: z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100),
    w: z.number().min(3).max(100), h: z.number().min(3).max(100), rotation: z.number().min(-180).max(180).optional(),
    opacity: z.number().min(0).max(1).optional(), lockAspect: z.boolean().optional() }).optional(),
  animations: z.record(z.string(), z.unknown()).optional(),
  /** Capas animadas en la forma laxa de la IA; `withAiLayers` las normaliza a `props.layers`. */
  layers: z.array(z.record(z.string(), z.unknown())).max(MAX_LAYERS).optional(),
  summary: z.string().max(2000).optional(),
  /**
   * Id de una plantilla del catálogo profesional (ver CATÁLOGO en el prompt) —
   * cuando se indica, el servicio fusiona `props`/`transform` de la plantilla
   * como base (T03: mismo catálogo que ya usa el Chat vía `addFromCatalog`,
   * ahora también disponible en "Añadir a la escena"/Montaje, que generan un
   * JSON de un turno y no pueden usar tools). Lo que el modelo ponga en
   * `props`/`transform` explícitamente tiene prioridad sobre la plantilla.
   */
  catalogRef: z.string().optional(),
});
