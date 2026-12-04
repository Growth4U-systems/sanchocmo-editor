// ─── Tipo Skill ───────────────────────────────────────────────────────────────

export type Skill = {
  id: string;
  name: string;
  icon: string;
  brief: string;
  hiddenInstructions?: string;
  description?: string;
  source: "system" | "user";
};

// ─── Skills de sistema (conocen la estructura del editor) ─────────────────────────

export const SYSTEM_SKILLS: Skill[] = [
  {
    id: "sys-edu-3claves",
    icon: "🎓",
    name: "3 Claves",
    source: "system",
    description: "Vídeo educativo con 3 puntos clave estructurados",
    brief: "Crea un vídeo educativo con estructura de 3 puntos clave.",
    hiddenInstructions:
      "Estructura: colorbg oscuro de apertura (2-3s) → badge numerado para cada punto (1, 2, 3) → texto explicativo en cada punto → cta al cierre con llamada a la acción. Usa badge para numerar, text o bulletlist para el contenido de cada punto, cta al final.",
  },
  {
    id: "sys-reel-ventas",
    icon: "💰",
    name: "Reel Ventas",
    source: "system",
    description: "Video de ventas: problema → solución → beneficios → CTA",
    brief: "Video de ventas de 60s. Primero el problema, luego la solución, después los beneficios y cierre con CTA.",
    hiddenInstructions:
      "Ritmo rápido. Primer gráfico en los 3 primeros segundos (overlay o badge). Usa bulletlist para los beneficios, cta al final con oferta clara. Duración 45-90s.",
  },
  {
    id: "sys-tutorial",
    icon: "📚",
    name: "Tutorial",
    source: "system",
    description: "Tutorial paso a paso con pasos numerados",
    brief: "Tutorial con pasos numerados y explicaciones claras.",
    hiddenInstructions:
      "Usa steps o bulletlist para listar los pasos, badge para numerar o destacar el paso actual, text para introducción y cierre, overlay para tips intermedios. Subtítulos (lowerthird) muy recomendados.",
  },
  {
    id: "sys-testimonio",
    icon: "🎙️",
    name: "Testimonio",
    source: "system",
    description: "Entrevista o testimonio de cliente con lower thirds",
    brief: "Edición de entrevista o testimonio. Lower thirds para el entrevistado y subtítulos.",
    hiddenInstructions:
      "Usa lowerthird para nombre y cargo del entrevistado al inicio. Captions recomendados. Usa overlay o quote para citas destacadas del testimonio.",
  },
  {
    id: "sys-reel-social",
    icon: "📱",
    name: "Reel Social",
    source: "system",
    description: "Reel de 60s para Instagram/TikTok",
    brief: "Reel de 60s para redes sociales. Gancho en los primeros 3 segundos, ritmo dinámico.",
    hiddenInstructions:
      "Primera frase impactante como overlay o text centrado en los primeros 3 segundos. Badge para CTA final. Duración máxima 90s. Ritmo rápido con gráficos cada 8-15 segundos.",
  },
  {
    id: "sys-datos",
    icon: "📊",
    name: "Datos / Stats",
    source: "system",
    description: "Video con gráficos de datos y estadísticas animadas",
    brief: "Video con estadísticas, cifras y gráficos visualizados.",
    hiddenInstructions:
      "Usa barchart para datos comparativos, statbar para porcentajes, countup para cifras impactantes, compare para comparaciones. Introduce cada dato con un badge o text de título.",
  },
  {
    id: "sys-pildora",
    icon: "⚡",
    name: "Píldora",
    source: "system",
    description: "Píldora formativa corta (15-30s) con 1 concepto clave",
    brief: "Píldora formativa de 15-30s. Un solo concepto clave, directo y visual.",
    hiddenInstructions:
      "Máximo 30 segundos. Un único mensaje central. badge o alert para el concepto clave. overlay o text para la explicación. cta al final si cabe.",
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function getAllSkills(userSkills: Skill[]): Skill[] {
  return [...SYSTEM_SKILLS, ...userSkills];
}

export function newSkillId(): string {
  // Solo para skills de usuario en UI
  return `user-${Date.now().toString(36)}`;
}

/**
 * Formatea una receta activa como bloque de instrucciones para inyectar en
 * el contexto de la IA (chat, montaje, añadir). Incluye `hiddenInstructions`
 * aunque el usuario no las vea en el textarea de brief — es lo que hace que
 * la receta sea vinculante y no solo un texto de partida.
 */
export function skillContextBlock(skill?: Skill | null): string {
  if (!skill) return "";
  const parts = [`Receta de proyecto activa: "${skill.name}".`];
  if (skill.brief.trim()) parts.push(skill.brief.trim());
  if (skill.hiddenInstructions?.trim()) parts.push(skill.hiddenInstructions.trim());
  return parts.join(" ");
}

// ─── Importar/exportar recetas declarativas (T02 item 6) ──────────────────────
// Las recetas son solo texto (sin recursos externos ni rutas), así que la
// validación de "referencias" se reduce a no dejar colarse claves/objetos
// ajenos al esquema — cada campo se recorta a un tamaño razonable y se
// reconstruye campo a campo en vez de aceptar el objeto tal cual.

export const SKILL_PACK_VERSION = 1;
export const MAX_SKILL_IMPORT_BYTES = 200_000; // 200KB — de sobra para texto puro

function normalizeSkillImport(v: unknown): Skill | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const name = typeof o.name === "string" ? o.name.trim() : "";
  const brief = typeof o.brief === "string" ? o.brief.trim() : "";
  if (!name || !brief) return null;
  const rawId = typeof o.id === "string" ? o.id.trim() : "";
  // Un id "sys-…" en el JSON importado no puede suplantar a una receta del
  // sistema (fijas, definidas en este archivo, nunca en datos de usuario).
  const id = rawId && !rawId.startsWith("sys-") ? rawId : newSkillId();
  const hidden = typeof o.hiddenInstructions === "string" ? o.hiddenInstructions.trim() : "";
  const description = typeof o.description === "string" ? o.description.trim() : "";
  return {
    id,
    name: name.slice(0, 60),
    icon: (typeof o.icon === "string" && o.icon.trim()) || "⚡",
    brief: brief.slice(0, 2000),
    hiddenInstructions: hidden ? hidden.slice(0, 4000) : undefined,
    description: description ? description.slice(0, 300) : undefined,
    source: "user",
  };
}

export function exportSkillsPayload(userSkills: Skill[]): string {
  return JSON.stringify({
    version: SKILL_PACK_VERSION,
    exportedAt: new Date().toISOString(),
    skills: userSkills.filter(s => s.source === "user"),
  }, null, 2);
}

export function parseSkillsImport(json: string): Skill[] {
  if (json.length > MAX_SKILL_IMPORT_BYTES) {
    throw new Error(`Archivo demasiado grande (máx ${Math.round(MAX_SKILL_IMPORT_BYTES / 1000)}KB)`);
  }
  const parsed = JSON.parse(json) as unknown;
  if (!Array.isArray(parsed) && parsed && typeof parsed === "object") {
    const version = (parsed as { version?: unknown }).version;
    if (version != null && version !== SKILL_PACK_VERSION) {
      throw new Error(`Versión de recetas no soportada: ${String(version)}`);
    }
  }
  const list = Array.isArray(parsed)
    ? parsed
    : (parsed && typeof parsed === "object" && Array.isArray((parsed as { skills?: unknown }).skills))
      ? (parsed as { skills: unknown[] }).skills
      : null;
  if (!list) throw new Error("El JSON debe ser un array de recetas o { skills: [...] }");
  const normalized = list.map(normalizeSkillImport);
  if (normalized.some(s => s === null)) {
    throw new Error("Hay recetas inválidas (falta nombre o instrucción); no se ha importado ninguna. Conserva el archivo original.");
  }
  const valid = normalized as Skill[];
  if (valid.length === 0) throw new Error("No se encontraron recetas válidas");
  return valid;
}

/** Combina recetas importadas con las existentes, actualizando por id (último gana). */
export function mergeSkills(existing: Skill[], imported: Skill[]): Skill[] {
  const byId = new Map(existing.map(s => [s.id, s]));
  for (const s of imported) byId.set(s.id, s);
  return [...byId.values()];
}
