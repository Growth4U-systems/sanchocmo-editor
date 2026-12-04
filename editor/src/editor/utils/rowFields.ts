import type { RowFieldColumn } from "../../registry/types";

export type RowFieldRow = Record<string, string>;

/**
 * Convierte el string plano de un campo "rows" (una fila por línea; varias
 * columnas se unen con "|", igual que ya esperan los parsers de render —
 * parseLines/parseStructuredData) en filas editables.
 *
 * No replica la tolerancia de esos parsers ante texto mal formado (con
 * separador ":" o espacio en vez de "|", etc.): aquí el editor es la vía de
 * escritura principal, así que basta con leer el formato normalizado que él
 * mismo produce. Contenido heredado con ese formato irregular se sigue
 * renderizando igual (los parsers de render no cambian), solo se ve algo
 * distinto la primera vez que se abre en el editor de filas.
 */
export function parseRowField(raw: unknown, columns: RowFieldColumn[]): RowFieldRow[] {
  const text = typeof raw === "string" ? raw : Array.isArray(raw) ? raw.map(String).join("\n") : "";
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  return lines.map(line => {
    const parts = columns.length > 1 ? line.split("|").map(s => s.trim()) : [line];
    const row: RowFieldRow = {};
    columns.forEach((col, i) => { row[col.key] = parts[i] ?? ""; });
    return row;
  });
}

export function emptyRowFieldRow(columns: RowFieldColumn[]): RowFieldRow {
  return Object.fromEntries(columns.map(c => [c.key, ""]));
}

/** Inversa de parseRowField: reconstruye el string plano que ya consumen los parsers de render. */
export function serializeRowField(rows: RowFieldRow[], columns: RowFieldColumn[]): string {
  return rows
    .map(row => {
      const parts = columns.map(col => (row[col.key] ?? "").trim());
      // Quita columnas opcionales vacías al final (p.ej. color sin definir) para no dejar "Enero|45|" colgando.
      while (parts.length > 1 && !parts[parts.length - 1]) parts.pop();
      return parts.join("|");
    })
    .filter(Boolean)
    .join("\n");
}

export function moveRowFieldRow(rows: RowFieldRow[], from: number, direction: -1 | 1): RowFieldRow[] {
  const to = from + direction;
  if (to < 0 || to >= rows.length) return rows;
  const next = [...rows];
  const tmp = next[from]!;
  next[from] = next[to]!;
  next[to] = tmp;
  return next;
}
