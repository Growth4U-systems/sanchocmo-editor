/**
 * Coerción de props de datos generadas por IA.
 *
 * Los componentes esperan strings con mini-DSL ("Etiqueta|valor" por línea,
 * ver src/utils/parseStructuredData.ts), pero los LLM tienden a devolver arrays
 * de objetos aunque se les documente el formato. En vez de renderizar
 * "[object Object]", aquí convertimos cualquier forma razonable al DSL.
 */
import type { ClipType } from "../compositions/DynamicSequence";

type DataKind = "bars" | "lines" | "iconitems" | "milestones";

/** Props de datos por tipo de clip y el formato al que se convierten. */
const DATA_PROPS: Partial<Record<ClipType, Record<string, DataKind>>> = {
  barchart: { datos: "bars" },
  linechart: { datos: "bars" },
  areachart: { datos: "bars" },
  piechart: { datos: "bars" },
  donutchart: { datos: "bars" },
  progressbars: { datos: "bars" },
  bulletlist: { items: "lines" },
  steps: { items: "lines" },
  pricing: { items: "lines" },
  modulecard: { items: "lines" },
  iconrow: { items: "iconitems" },
  milestones: { hitos: "milestones" },
};

const str = (v: unknown): string => (v == null ? "" : String(v).trim());

function rowToLine(kind: DataKind, row: unknown): string {
  if (row == null) return "";
  if (typeof row === "string" || typeof row === "number") return str(row);
  if (typeof row !== "object") return str(row);
  const o = row as Record<string, unknown>;
  switch (kind) {
    case "bars": {
      const label = str(o.label ?? o.etiqueta ?? o.name ?? o.nombre ?? o.titulo ?? o.key);
      const value = o.value ?? o.valor ?? o.val ?? o.pct ?? o.porcentaje ?? o.count;
      const color = str(o.color ?? o.colour);
      if (!label && value == null) return "";
      return [label || "?", str(value ?? ""), color].filter((s, i) => i < 2 || s).join("|");
    }
    case "iconitems": {
      const emoji = str(o.emoji ?? o.icono ?? o.icon);
      const label = str(o.label ?? o.texto ?? o.text ?? o.titulo ?? o.name);
      if (!emoji && !label) return "";
      return `${emoji || "✨"}|${label}`;
    }
    case "milestones": {
      const label = str(o.label ?? o.titulo ?? o.title ?? o.name ?? o.hito);
      const sub = str(o.sub ?? o.subtitulo ?? o.subtitle ?? o.descripcion ?? o.desc);
      if (!label) return "";
      return sub ? `${label}|${sub}` : label;
    }
    case "lines": {
      const label = str(o.label ?? o.texto ?? o.text ?? o.item ?? o.titulo ?? o.name ?? o.punto);
      return label;
    }
  }
}

function coerceValue(kind: DataKind, raw: unknown): unknown {
  if (raw == null || typeof raw === "string") return raw;
  if (Array.isArray(raw)) {
    const lines = raw.map(r => rowToLine(kind, r)).filter(Boolean);
    return lines.length ? lines.join("\n") : raw;
  }
  if (typeof raw === "object") {
    // { "Enero": 45, "Feb": 62 } → "Enero|45\nFeb|62"
    if (kind === "bars") {
      const entries = Object.entries(raw as Record<string, unknown>)
        .filter(([, v]) => typeof v === "number" || typeof v === "string");
      if (entries.length) return entries.map(([k, v]) => `${k}|${str(v)}`).join("\n");
    }
    return raw;
  }
  return raw;
}

/** Convierte in-place (copia) las props de datos de un bloque al DSL esperado. */
export function coerceDataProps(type: string, props: Record<string, unknown>): Record<string, unknown> {
  const map = DATA_PROPS[type as ClipType];
  if (!map) return props;
  let changed = false;
  const out = { ...props };
  for (const [key, kind] of Object.entries(map)) {
    if (key in out) {
      const coerced = coerceValue(kind, out[key]);
      if (coerced !== out[key]) { out[key] = coerced; changed = true; }
    }
  }
  return changed ? out : props;
}
