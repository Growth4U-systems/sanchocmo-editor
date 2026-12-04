import type { FieldDef } from "./types";

/** CSS extra aplicable sobre cualquier clip con transform (via ClipStyleWrapper) */
export const CUSTOM_CSS_FIELD: FieldDef = {
  label: "CSS personalizado",
  key: "customCss",
  type: "textarea",
  group: "advanced",
  hint: "Selectores relativos al clip, ej: .mi-clase { color: #fff; }. Se aplica encima del bloque.",
};

export const FREEBLOCK_FIELDS: FieldDef[] = [
  {
    label: "HTML",
    key: "html",
    type: "textarea",
    group: "main",
    hint: "Markup interior. Usa clases que defines en CSS.",
  },
  {
    label: "CSS",
    key: "css",
    type: "textarea",
    group: "main",
    hint: "Estilos libres. Ej: .card { background: #0F172A; padding: 24px; }",
  },
  {
    label: "Texto (alternativa simple)",
    key: "texto",
    type: "textarea",
    group: "style",
    hint: "Si no hay HTML, se genera un párrafo con clase .body",
  },
  {
    label: "Alineación",
    key: "alineacion",
    type: "chips",
    group: "style",
    chips: [
      { value: "left", label: "Izq" },
      { value: "center", label: "Centro" },
      { value: "right", label: "Der" },
    ],
  },
  CUSTOM_CSS_FIELD,
];

// ─── Tipografía reutilizable ─────────────────────────────────────────────────

export const FIELD_ESCALA_TIPOGRAFIA: FieldDef = {
  label: "Escala global",
  key: "escalaTipografia",
  type: "range",
  group: "style",
  min: 0.4,
  max: 3,
  step: 0.05,
  hint: "Multiplica texto e iconos dentro del bloque",
};

export const FIELD_FONT_SIZE: FieldDef = {
  label: "Tamaño texto",
  key: "fontSize",
  type: "number",
  group: "style",
  min: 10,
  max: 400,
  step: 2,
};

export const FIELD_FONT_SIZE_SEC: FieldDef = {
  label: "Tamaño secundario",
  key: "fontSizeSecundario",
  type: "number",
  group: "style",
  min: 8,
  max: 240,
  step: 2,
  hint: "Subtítulos, etiquetas, pie de texto",
};

export const FIELD_ICON_SIZE: FieldDef = {
  label: "Tamaño iconos",
  key: "iconSize",
  type: "number",
  group: "style",
  min: 10,
  max: 240,
  step: 2,
  hint: "Emojis, bullets, avatar",
};

export const FIELD_ALTURA_BARRA: FieldDef = {
  label: "Grosor barra",
  key: "alturaBarra",
  type: "number",
  group: "style",
  min: 4,
  max: 40,
  step: 2,
};

/** Escala global — incluir en todos los clips con transform */
export function withEscala(fields: FieldDef[]): FieldDef[] {
  const hasEscala = fields.some(f => f.key === "escalaTipografia");
  if (hasEscala) return fields;
  return [FIELD_ESCALA_TIPOGRAFIA, ...fields];
}

/** Bloque tipografía estándar: escala + tamaño principal + secundario */
export function typographyBlock(opts?: {
  fontSize?: boolean;
  fontSizeSec?: boolean;
  iconSize?: boolean;
  alturaBarra?: boolean;
}): FieldDef[] {
  const o = opts ?? { fontSize: true };
  const out: FieldDef[] = [FIELD_ESCALA_TIPOGRAFIA];
  if (o.fontSize !== false) out.push(FIELD_FONT_SIZE);
  if (o.fontSizeSec) out.push(FIELD_FONT_SIZE_SEC);
  if (o.iconSize) out.push(FIELD_ICON_SIZE);
  if (o.alturaBarra) out.push(FIELD_ALTURA_BARRA);
  return out;
}
