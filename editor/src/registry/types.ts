import type { ClipType } from "../compositions/DynamicSequence";

export type ChipOption = { value: string; label: string };

/** Una columna de un campo "rows" (editor de filas: listas y datos de gráficos). */
export type RowFieldColumn = {
  key: string;
  label: string;
  /** "text" por defecto. "color" solo admite hex de 6 cifras (ver rowFields.ts). */
  type?: "text" | "number" | "color";
};

export type FieldDef = {
  label: string;
  key: string;
  type: "text" | "textarea" | "number" | "boolean" | "select" | "chips" | "range" | "color" | "rows" | "image";
  options?: ChipOption[];
  chips?: ChipOption[];
  group?: "main" | "style" | "advanced";
  /**
   * Sección plegable con nombre propio en el inspector. Para bloques con muchos
   * parámetros (p. ej. un bloque de código con varias piezas): agrupa los campos
   * de cada pieza en vez de dejarlos en una lista plana. Tiene prioridad sobre `group`.
   */
  section?: string;
  hint?: string;
  min?: number;
  max?: number;
  step?: number;
  /** Solo para type "rows": columnas de cada fila (1 columna = una entrada por línea; varias = unidas con "|"). */
  rowColumns?: RowFieldColumn[];
};

/** Pone una lista de campos bajo una misma sección del inspector. */
export const inSection = (section: string, fields: FieldDef[]): FieldDef[] => fields.map(f => ({ ...f, section }));

export type ClipMeta = {
  label: string;
  icon: string;
  cssClass: string;
  defaultDuration: number;
  defaultProps: Record<string, unknown>;
  fields: FieldDef[];
  description?: string;
};

export type ClipDefinition = ClipMeta & {
  type: ClipType;
  category?: "texto" | "visual" | "listas" | "media" | "estructura";
  supportsTransform?: boolean;
  llm?: {
    summary?: string;
    multilineProps?: string[];
    examples?: Array<{ props: Record<string, unknown> }>;
  };
};

export type ClipCategory = {
  id: string;
  label: string;
  types: ClipType[];
  defaultOpen?: boolean;
};
