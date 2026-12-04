/**
 * Perfil creativo mínimo del proyecto (T02 / D02): audiencia y tono como campos
 * estructurados en vez de solo texto libre — inspirado en el brief de estilo de
 * Stardeos (elegir tono/audiencia antes de generar). Deliberadamente NO se
 * introduce un esquema nuevo persistido en `project.json`/`ProjectPayload`
 * (`ProjectCreativeProfile` completo del plan original, sección 7) — eso exige
 * tocar server/workspaceService.ts, el tipo de recuperación por autosave y el
 * guardado/carga en EditorApp.tsx, una migración mucho más grande. En su lugar,
 * estos dos campos se serializan como una cabecera reconocible DENTRO del campo
 * `aiContext` (string) que YA existe, YA se persiste y YA se envía a todas las
 * funciones de IA (Chat, Montaje, Añadir, Director) — cero cambios de esquema,
 * compatible con proyectos existentes (si no hay cabecera, todo el texto es
 * "notas" libres, igual que antes).
 */

export type CreativeProfileFields = { audiencia?: string; tono?: string };

export const TONE_PRESETS = ["Profesional", "Cercano", "Divertido", "Inspirador"] as const;

const HEADER_RE = /^Audiencia:\s*([^\n]*)\nTono:\s*([^\n]*)\n---\n?([\s\S]*)$/;

/** Separa la cabecera estructurada (si existe) del resto del texto libre. */
export function parseAiContext(raw: string): { profile: CreativeProfileFields; notes: string } {
  const match = raw.match(HEADER_RE);
  if (!match) return { profile: {}, notes: raw };
  const audiencia = match[1]!.trim();
  const tono = match[2]!.trim();
  const profile: CreativeProfileFields = {};
  if (audiencia) profile.audiencia = audiencia;
  if (tono) profile.tono = tono;
  return { profile, notes: match[3] ?? "" };
}

/** Recompone el string único que se persiste/envía a partir del perfil + notas libres. */
export function serializeAiContext(profile: CreativeProfileFields, notes: string): string {
  const audiencia = profile.audiencia?.trim() ?? "";
  const tono = profile.tono?.trim() ?? "";
  if (!audiencia && !tono) return notes;
  return `Audiencia: ${audiencia}\nTono: ${tono}\n---\n${notes}`;
}
