import type { ClipType } from "../compositions/DynamicSequence";
// Import circular benigno: effectivePalette solo se invoca en runtime (nunca en la carga del módulo).
import { effectivePalette } from "./aiPrompts";
import { CLIP_META } from "./clipMeta";
import type { ClipMeta, FieldDef } from "./types";
import { TRANSFORM_TYPES, DEFAULT_TRANSFORMS } from "./transforms";

export type { ChipOption, FieldDef, ClipMeta, ClipDefinition, ClipCategory } from "./types";
export { CLIP_META, CLIP_REGISTRY, CLIP_TYPE_IDS } from "./clipMeta";
export * from "./chipOptions";
export {
  TRANSFORM_TYPES,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSFORMS,
  getClipTransform,
  withDefaultTransform,
  supportsTransform,
} from "./transforms";


export const ADD_CLIP_CATEGORIES: { id: string; label: string; types: ClipType[]; defaultOpen?: boolean }[] = [
  { id: "texto", label: "Texto", types: ["text", "lowerthird", "overlay", "wordcaptions", "typewriter", "textbox", "quote", "alert", "poptext", "bouncetext", "glitchtext", "texthighlight"], defaultOpen: true },
  { id: "visual", label: "Visual", types: ["shape", "sticker", "statbar", "countup", "countdown", "cta", "badge", "compare", "pricing", "iconrow", "profile", "barchart", "linechart", "piechart", "donutchart", "areachart", "circularprogress", "progressbars", "milestones", "modulecard", "watermark", "colorbg", "starfield", "logoreveal", "chaptertitle"] },
  { id: "fx", label: "Efectos", types: ["noisefx", "filmburn", "vignette", "spotlight"] },
  { id: "listas", label: "Listas", types: ["bulletlist", "steps"] },
  { id: "media", label: "Media", types: ["imageoverlay", "audio"] },
  { id: "estructura", label: "Estructura", types: ["intro", "outro", "transition", "custom", "freeblock"] },
];

export function getClipMeta(type: ClipType): ClipMeta | undefined {
  return CLIP_META[type];
}

/** Campos del inspector, con soporte para ocultar keys de un Element Pack */
export function getFieldsForClip(type: ClipType, hiddenFields?: string[]): FieldDef[] {
  const base = CLIP_META[type]?.fields ?? [];
  if (!hiddenFields?.length) return base;
  const hidden = new Set(hiddenFields);
  return base.filter(f => !hidden.has(f.key));
}

export function blockSummary(type: ClipType, props: Record<string, unknown>): string {
  if (type === "text") return String(props.titulo ?? "Título");
  if (type === "lowerthird") return String(props.nombre ?? "Lower third");
  if (type === "overlay") return String(props.texto ?? "Overlay");
  if (type === "wordcaptions") return `Subtítulos (${Array.isArray(props.words) ? props.words.length : 0} palabras)`;
  if (type === "typewriter") return String(props.text ?? "Texto");
  if (type === "countup") return `${props.from ?? 0}→${props.to ?? 100}`;
  if (type === "colorbg") return String(props.color ?? "Fondo");
  if (type === "custom") return String(props.texto ?? "Personalizado");
  if (type === "textbox") return String(props.texto ?? "Caja de texto");
  if (type === "shape") return String(props.tipo ?? "Forma");
  if (type === "sticker") return String(props.emoji ?? "Sticker");
  if (type === "statbar") return `${props.label ?? "Estadística"} ${props.valor ?? 0}${props.sufijo ?? "%"}`;
  if (type === "cta") return String(props.titulo ?? "Llamada a la acción");
  if (type === "countdown") return `Cuenta atrás ${props.desde ?? 5}`;
  if (type === "quote") return String(props.texto ?? "Cita");
  if (type === "bulletlist") return String(props.titulo ?? "Lista");
  if (type === "steps") return String(props.titulo ?? "Pasos");
  if (type === "badge") return String(props.texto ?? "Etiqueta");
  if (type === "compare") return `${props.textoAntes ?? "Antes"} → ${props.textoDespues ?? "Después"}`;
  if (type === "pricing") return `${props.precio ?? ""}${props.periodo ?? "€"} · ${props.titulo ?? "Precio"}`;
  if (type === "iconrow") return String(props.titulo ?? "Iconos");
  if (type === "profile") return String(props.nombre ?? "Perfil");
  if (type === "barchart") return String(props.titulo ?? "Gráfico");
  if (type === "linechart") return String(props.titulo ?? "Líneas");
  if (type === "piechart") return String(props.titulo ?? "Circular");
  if (type === "donutchart") return String(props.titulo ?? "Donut");
  if (type === "areachart") return String(props.titulo ?? "Área");
  if (type === "circularprogress") return `${props.valor ?? 0}${props.sufijo ?? "%"}`;
  if (type === "progressbars") return String(props.titulo ?? "Progreso");
  if (type === "noisefx") return "Grano";
  if (type === "filmburn") return "Light leak";
  if (type === "vignette") return "Viñeta";
  if (type === "spotlight") return "Spotlight";
  if (type === "starfield") return "Estrellas";
  if (type === "poptext") return String(props.texto ?? "Pop").slice(0, 40);
  if (type === "bouncetext") return String(props.texto ?? "Bounce").slice(0, 40);
  if (type === "glitchtext") return String(props.texto ?? "Glitch").slice(0, 40);
  if (type === "texthighlight") return String(props.texto ?? "Resalte").slice(0, 40);
  if (type === "logoreveal") return String(props.nombre ?? "Logo");
  if (type === "chaptertitle") return `${props.capitulo ?? ""} ${props.titulo ?? "Capítulo"}`.trim();
  if (type === "alert") return String(props.texto ?? "Aviso").slice(0, 40);
  if (type === "milestones") return String(props.titulo ?? "Hitos");
  if (type === "modulecard") return `Módulo ${props.numero ?? 1}: ${props.titulo ?? ""}`;
  if (type === "freeblock") {
    const t = String(props.texto ?? "").trim();
    if (t) return t.slice(0, 40);
    const html = String(props.html ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    return html.slice(0, 40) || "Diseño libre";
  }
  return CLIP_META[type]?.label ?? type;
}

/** Tipos que la IA puede proponer en bloques de timeline */
export const AI_BLOCK_TYPES: ClipType[] = [
  "text", "lowerthird", "overlay", "typewriter", "countup", "statbar", "cta", "countdown",
  "quote", "bulletlist", "steps", "badge", "compare", "pricing", "iconrow", "profile",
  "barchart", "linechart", "piechart", "donutchart", "areachart", "circularprogress", "progressbars",
  "alert", "milestones", "modulecard", "colorbg", "custom", "textbox", "sticker", "shape", "freeblock",
  "noisefx", "filmburn", "vignette", "spotlight", "starfield",
  "poptext", "bouncetext", "glitchtext", "texthighlight", "logoreveal", "chaptertitle",
];

export function exportClipTypesSchema() {
  return {
    version: 1,
    fps: 30,
    minDurationSec: 1,
    brandColors: effectivePalette(),
    transformTypes: TRANSFORM_TYPES,
    defaultTransforms: DEFAULT_TRANSFORMS,
    aiBlockTypes: AI_BLOCK_TYPES,
    clipTypes: Object.entries(CLIP_META).map(([type, meta]) => ({
      type,
      label: meta.label,
      icon: meta.icon,
      description: meta.description ?? "",
      defaultDurationFrames: meta.defaultDuration,
      defaultDurationSec: meta.defaultDuration / 30,
      supportsTransform: TRANSFORM_TYPES.includes(type as ClipType),
      defaultProps: meta.defaultProps,
      fields: meta.fields.map(f => ({
        key: f.key,
        label: f.label,
        type: f.type,
        group: f.group,
        hint: f.hint,
        min: f.min,
        max: f.max,
        step: f.step,
        options: f.chips ?? f.options,
      })),
    })),
  };
}

/** Documento de tipos para prompts de IA (generar-bloques, agentes externos) */
export function buildLlmTypesDoc(): string {
  const lines: string[] = ["Tipos permitidos y props:"];
  for (const type of AI_BLOCK_TYPES) {
    const meta = CLIP_META[type];
    if (!meta) continue;
    const props = meta.fields.map(f => {
      const opts = f.chips ?? f.options;
      const enumPart = opts?.length ? `: ${opts.map(o => o.value).join("|")}` : "";
      return `${f.key}${enumPart}?`;
    });
    lines.push(`- ${type}: { ${props.join(", ")} }`);
  }
  return lines.join("\n");
}
