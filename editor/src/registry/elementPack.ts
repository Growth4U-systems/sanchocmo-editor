import { validateClipProps } from "./clipSchema";
import type { ClipTransform, ClipType } from "../compositions/DynamicSequence";
import { CLIP_META, CLIP_TYPE_IDS } from "./clipMeta";
import type { FieldDef } from "./types";

export const ELEMENT_PACK_VERSION = 2 as const;

export type ElementPackSource = "system" | "user";

/** Preset reutilizable: tipo de clip + props/estilos + metadata */
export type ElementPack = {
  provenance?: { kind: "ai" | "manual" | "system"; provider?: string; model?: string; createdAt: number };
  version: 1 | typeof ELEMENT_PACK_VERSION;
  id: string;
  name: string;
  icon: string;
  clipType: ClipType;
  props: Record<string, unknown>;
  transform?: ClipTransform;
  /** Keyframes propuestos por la IA ({canal: [{sec,value,easing}]}); se normalizan al aplicar. */
  animations?: Record<string, unknown>;
  durationSec: number;
  source: ElementPackSource;
  tags?: string[];
  description?: string;
  hiddenFields?: string[];
  fieldOverrides?: FieldDef[];
  /** CSS del pack — en freeblock → props.css; en otros → props.customCss */
  css?: string;
  createdAt?: number;
};

/** Compatibilidad con CustomElement legacy (sin source/version) */
export type LegacyCustomElement = {
  id: string;
  name: string;
  icon: string;
  clipType: ClipType;
  props: Record<string, unknown>;
  transform?: ClipTransform;
  animations?: Record<string, unknown>;
  durationSec: number;
  createdAt: number;
  tags?: string[];
  description?: string;
  hiddenFields?: string[];
};

export function slugifyElementId(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "elemento";
}

export function newElementId(prefix = "el"): string {
  // Generador de IDs únicos — sólo se invoca en eventos de UI.
  // eslint-disable-next-line @remotion/deterministic-randomness
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function normalizeElementPack(raw: unknown): ElementPack | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.version != null && o.version !== 1 && o.version !== 2) return null;
  const clipType = o.clipType;
  if (typeof clipType !== "string" || !CLIP_TYPE_IDS.includes(clipType as ClipType)) return null;
  if (typeof o.name !== "string" || !o.name.trim()) return null;
  if (typeof o.icon !== "string") return null;
  if (typeof o.props !== "object" || o.props === null || Array.isArray(o.props)) return null;
  const durationSec = typeof o.durationSec === "number"
    ? o.durationSec
    : (parseFloat(String(o.durationSec ?? "")) || 3);
  if (!Number.isFinite(durationSec) || durationSec < 0.5 || durationSec > 3600) return null;

  const source: ElementPackSource = o.source === "system" ? "system" : "user";
  const id = typeof o.id === "string" && o.id.trim()
    ? o.id.trim()
    : (source === "system" ? `sys-${slugifyElementId(o.name)}` : newElementId());

  let transform: ClipTransform | undefined;
  if (o.transform && typeof o.transform === "object" && !Array.isArray(o.transform)) {
    const t = o.transform as ClipTransform;
    // Clamp defensivo: la IA a veces devuelve w/h > 100 (elemento fuera de canvas)
    // o coordenadas absurdas. Acotamos a rangos válidos con fallbacks sensatos.
    const clamp = (v: unknown, lo: number, hi: number, fallback: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
    };
    transform = {
      x: clamp(t.x, 0, 100, 50),
      y: clamp(t.y, 0, 100, 50),
      w: clamp(t.w, 5, 100, 60),
      h: clamp(t.h, 5, 100, 40),
      rotation: clamp(t.rotation, -180, 180, 0),
      opacity: clamp(t.opacity, 0, 1, 1),
      lockAspect: Boolean(t.lockAspect),
    };
  }

  const hiddenFields = Array.isArray(o.hiddenFields)
    ? o.hiddenFields.filter((k): k is string => typeof k === "string")
    : undefined;

  const tags = Array.isArray(o.tags)
    ? o.tags.filter((t): t is string => typeof t === "string")
    : undefined;

  return {
    version: ELEMENT_PACK_VERSION,
    provenance: normalizeProvenance(o.provenance),
    id,
    name: o.name.trim(),
    icon: o.icon,
    clipType: clipType as ClipType,
    props: mergePackCssIntoProps(clipType as ClipType, { ...(o.props as Record<string, unknown>) }, o.css),
    transform,
    animations: o.animations && typeof o.animations === "object" && !Array.isArray(o.animations)
      ? (o.animations as Record<string, unknown>)
      : undefined,
    durationSec,
    source,
    tags,
    description: typeof o.description === "string" ? o.description : undefined,
    hiddenFields,
    createdAt: typeof o.createdAt === "number" ? o.createdAt : Date.now(),
    css: typeof o.css === "string" ? o.css : undefined,
  };
}

function mergePackCssIntoProps(
  clipType: ClipType,
  props: Record<string, unknown>,
  packCss?: unknown,
): Record<string, unknown> {
  if (typeof packCss !== "string" || !packCss.trim()) return props;
  if (clipType === "freeblock") {
    return { ...props, css: packCss };
  }
  return { ...props, customCss: packCss };
}

export function legacyToElementPack(el: LegacyCustomElement): ElementPack {
  return {
    version: ELEMENT_PACK_VERSION,
    id: el.id,
    name: el.name,
    icon: el.icon,
    clipType: el.clipType,
    props: { ...el.props },
    transform: el.transform ? { ...el.transform } : undefined,
    animations: el.animations,
    durationSec: el.durationSec,
    source: "user",
    tags: el.tags,
    description: el.description,
    hiddenFields: el.hiddenFields,
    createdAt: el.createdAt,
  };
}

export function elementPackToLegacy(el: ElementPack): LegacyCustomElement {
  return {
    id: el.id,
    name: el.name,
    icon: el.icon,
    clipType: el.clipType,
    props: { ...el.props },
    transform: el.transform ? { ...el.transform } : undefined,
    animations: el.animations,
    durationSec: el.durationSec,
    createdAt: el.createdAt ?? Date.now(),
    tags: el.tags,
    description: el.description,
    hiddenFields: el.hiddenFields,
  };
}

export function parseElementPackImport(json: string): ElementPack[] {
  const parsed = JSON.parse(json) as unknown;
  const list = Array.isArray(parsed)
    ? parsed
    : (parsed && typeof parsed === "object" && Array.isArray((parsed as { elements?: unknown }).elements))
      ? (parsed as { elements: unknown[] }).elements
      : (parsed && typeof parsed === "object" && (parsed as { clipType?: unknown }).clipType)
        ? [parsed]
        : null;
  if (!list) throw new Error("El JSON debe ser un Element Pack, un array o { elements: [...] }");
  const normalized = list.map(normalizeElementPack);
  if (normalized.some(p => p === null)) throw new Error("Hay elementos incompatibles o inválidos; no se ha importado ninguno. Conserva el archivo original.");
  const valid = normalized as ElementPack[];
  if (valid.length === 0) throw new Error("No se encontraron elementos válidos");
  return valid.map(p => ({ ...p, source: "user" as const }));
}

export function validateElementPack(pack: ElementPack): string[] {
  const errors: string[] = [];
  if (!CLIP_META[pack.clipType]) {
    errors.push(`clipType desconocido: ${pack.clipType}`);
  }
  if (!Number.isFinite(pack.durationSec) || pack.durationSec < 1) {
    errors.push("durationSec debe ser >= 1");
  }
  try { validateClipProps(pack.clipType, pack.props); } catch (e) { errors.push((e as Error).message); }
  return errors;
}

export function exportElementPacksPayload(elements: ElementPack[]): string {
  return JSON.stringify({
    version: ELEMENT_PACK_VERSION,
    exportedAt: new Date().toISOString(),
    elements,
  }, null, 2);
}

/** Schema JSON para LLMs — formato Element Pack */
export function elementPackSchemaDoc(): Record<string, unknown> {
  return {
    $schema: "aieditor-element-pack-v2",
    description: "Preset reutilizable de un bloque AIEditor",
    required: ["name", "icon", "clipType", "props", "durationSec"],
    properties: {
      version: { type: "number", const: 2 },
      id: { type: "string", description: "ID único; se genera si falta" },
      name: { type: "string", description: "Nombre visible en el panel" },
      icon: { type: "string", description: "Emoji del elemento" },
      clipType: { type: "string", enum: CLIP_TYPE_IDS },
      props: { type: "object", description: "Propiedades del bloque — ver clip-types.json" },
      transform: {
        type: "object",
        properties: {
          x: { type: "number", description: "% centro horizontal 0-100" },
          y: { type: "number", description: "% centro vertical 0-100" },
          w: { type: "number", description: "% ancho canvas" },
          h: { type: "number", description: "% alto canvas" },
          rotation: { type: "number" },
          opacity: { type: "number", minimum: 0, maximum: 1 },
          lockAspect: { type: "boolean" },
        },
      },
      durationSec: { type: "number", minimum: 1 },
      source: { type: "string", enum: ["system", "user"] },
      tags: { type: "array", items: { type: "string" } },
      description: { type: "string" },
      hiddenFields: { type: "array", items: { type: "string" }, description: "Keys de props a ocultar en inspector" },
    },
    example: {
      version: 2,
      name: "Badge curso premium",
      icon: "⭐",
      clipType: "badge",
      durationSec: 3,
      description: "Etiqueta dorada para cursos premium",
      tags: ["premium", "curso"],
      props: {
        texto: "PREMIUM",
        emoji: "⭐",
        estilo: "solid",
        colorFondo: "#FFD700",
        colorTexto: "#0F172A",
        posicion: "top",
      },
      transform: { x: 50, y: 12, w: 35, h: 10, rotation: 0, opacity: 1, lockAspect: false },
      hiddenFields: ["posicion", "tamano"],
    },
  };
}

function normalizeProvenance(raw: unknown): ElementPack["provenance"] {
  if (!raw || typeof raw !== "object") return undefined;
  const p = raw as Record<string, unknown>;
  if (!["ai", "manual", "system"].includes(String(p.kind)) || typeof p.createdAt !== "number" || !Number.isFinite(p.createdAt)) return undefined;
  return { kind: p.kind as "ai" | "manual" | "system", createdAt: p.createdAt,
    provider: typeof p.provider === "string" ? p.provider.slice(0, 80) : undefined,
    model: typeof p.model === "string" ? p.model.slice(0, 120) : undefined };
}
