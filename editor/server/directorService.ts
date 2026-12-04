/**
 * Director IA (Fase 4) — análisis proactivo del proyecto.
 *
 * Recibe el estado del proyecto + transcripción + el catálogo de tools del editor
 * y pide a la IA una lista de mejoras concretas. Cada sugerencia embebe UNA
 * llamada a tool (name + args) que el cliente ejecuta con `runTimelineTool` si el
 * usuario la acepta. La validación real ocurre en el cliente (Zod de cada tool).
 *
 * Se enruta a Claude (jsonMode → tool-use, JSON garantizado); es una tarea de
 * razonamiento donde la fiabilidad importa.
 */
import { generateJson, generateText } from "./aiProvider.js";
import { buildLlmTypesDocExtended } from "../src/registry/aiPrompts.js";
import { professionalPacks } from "../src/elements/professionalCatalog.js";

export type DirectorTool = { name: string; description: string; input_schema?: unknown };

export type ProjectStateInput = {
  totalSec: number;
  clipCount: number;
  clips: {
    id: string;
    type: string;
    track: number;
    startSec: number;
    durationSec: number;
    summary: string;
    locked?: boolean;
  }[];
};

export type DirectorSuggestion = {
  id: string;
  title: string;
  reason: string;
  severity: "alta" | "media" | "baja";
  tool: { name: string; args: Record<string, unknown> };
};

// Doc de tipos/props de addClip calculada una vez (CLIP_META no cambia en runtime):
// misma fuente de verdad que usa "Añadir a la escena" (buildGenerarBloquesPrompt),
// compartida por el agente de chat (tool-use y el plan de un turno) para que sepa
// EXACTAMENTE qué claves de props usa cada tipo en vez de adivinar (causa real de
// bugs como "créame una badge que diga X" añadiendo el texto en una clave que el
// render ignora).
export const ADD_CLIP_TYPES_DOC = buildLlmTypesDocExtended();

export const ADD_CLIP_INTRO_OUTRO_NOTE = `- intro: { mostrarTagline?: boolean } — usa el nombre/logo/eslogan de LA MARCA configurada (⚙ Ajustes → Marca); NO admite texto propio. Si el usuario pide texto personalizado "en la intro", NO se lo pongas aquí: usa un bloque "text" o "badge" cerca del inicio, o explícale que la intro siempre usa la marca configurada.
- outro: { textoCta?: text, urlWeb?: text } — también usa el nombre de marca configurado; textoCta es el texto del botón final, urlWeb la web a mostrar. Tampoco admite título/mensaje libre.`;

// Catálogo profesional embebido para el plan de un turno (Claude Code CLI / Codex
// CLI / servidores sin function calling fiable): a diferencia del bucle de
// tool-use nativo, aquí el modelo decide TODAS las acciones de una vez, sin ver
// resultados intermedios — así que no puede "buscar y luego decidir" con
// searchDesignCatalog (su resultado nunca vuelve al modelo dentro del mismo plan).
// Por eso el catálogo se documenta aquí igual que ADD_CLIP_TYPES_DOC, para que el
// modelo elija un packId real directamente y llame a addFromCatalog una sola vez.
export const DESIGN_CATALOG_DOC = professionalPacks()
  .map(p => `- ${p.id} → ${p.clipType} (${(p.tags ?? []).filter(t => t !== "profesional" && t !== "editable").join(", ")})`)
  .join("\n");

export const DESIGN_CATALOG_NOTE = `Cuando el usuario pida un ELEMENTO VISUAL de contenido (título, cifra/dato, lista, comparativa, cita, CTA, rótulo de ponente, apertura/cierre de marca): usa PRIMERO addFromCatalog con uno de los packId de abajo — ya tienen estilo, jerarquía y proporciones resueltos. En este modo NO llames a searchDesignCatalog (su resultado no vuelve al modelo antes de terminar el plan); elige tú mismo el packId de la lista según el formato del proyecto. Pasa en "content" los textos/datos reales del usuario. Usa addClip desde cero solo si ninguna plantilla encaja.

CATÁLOGO DE PLANTILLAS (packId → tipo de bloque, etiquetas de intención):
${DESIGN_CATALOG_DOC}`;

/** Bloque de memoria/contexto del proyecto para inyectar en los prompts. */
export function projectContextBlock(aiContext?: string): string {
  return aiContext?.trim()
    ? `\nCONTEXTO DEL PROYECTO (tenlo SIEMPRE en cuenta — audiencia, tono, marca, instrucciones del usuario):\n"""${aiContext.trim().slice(0, 1500)}"""\n`
    : "";
}

function buildDirectorPrompt(opts: {
  projectState: ProjectStateInput;
  transcript?: string;
  tools: DirectorTool[];
  aiContext?: string;
}): string {
  const toolCatalog = opts.tools
    .map(t => `- ${t.name}: ${t.description}\n  args: ${JSON.stringify(t.input_schema ?? {})}`)
    .join("\n");

  const transcriptBlock = opts.transcript?.trim()
    ? `\nTRANSCRIPCIÓN DEL VÍDEO:\n"""${opts.transcript.trim().slice(0, 4000)}"""\n`
    : "\n(Sin transcripción disponible)\n";

  return `Eres un director de vídeo experto en vídeo corto profesional (producto, redes, formación).
Analiza el proyecto y propón entre 4 y 6 MEJORAS concretas, específicas y de alto impacto que mejoren el ritmo, la claridad y el atractivo. Ordénalas de MAYOR a menor impacto.

ESTADO DEL PROYECTO (tiempos en segundos; track 0 = vídeo, 1 = marca, ≥2 = gráficos):
${JSON.stringify(opts.projectState)}
${transcriptBlock}${projectContextBlock(opts.aiContext)}
HERRAMIENTAS DISPONIBLES (cada sugerencia debe usar EXACTAMENTE una de estas, con args válidos y refiriéndose a los "id" reales del estado):
${toolCatalog}

BLOQUES DISPONIBLES PARA addClip (tipo → props exactas; usa SOLO estas claves):
${ADD_CLIP_TYPES_DOC}
${ADD_CLIP_INTRO_OUTRO_NOTE}

${DESIGN_CATALOG_NOTE}

Qué buscar:
- Intros/tramos demasiado largos para una píldora → acortar (trimClip).
- Conceptos clave de la transcripción sin apoyo gráfico → añadir bloque (addClip: badge/bulletlist/statbar/text) con el TEXTO REAL del concepto ya escrito en los props.
- Falta un CTA al final → addClip type "cta" con un texto concreto y accionable.
- Solapamientos, huecos o clips mal colocados → moveClip.
- Textos genéricos o mejorables → setClipProps con el texto mejorado ya redactado.

Reglas de CALIDAD (obligatorias):
- VARÍA: usa herramientas y clips DISTINTOS entre sugerencias; no repitas la misma acción sobre el mismo clip.
- SÉ ESPECÍFICO: títulos accionables ("Añade lista con las 3 claves de venta", no "Añade una lista"). Rellena los props con contenido real de la transcripción, listo para aplicar sin editar.
- severity = impacto real: usa "alta" solo para lo que MÁS mejora el vídeo; no marques todo como alta.
- No inventes clips ni ids inexistentes. Una sola acción por sugerencia. Respeta los clips "locked" (no los muevas ni recortes).

Devuelve SOLO JSON con esta forma exacta:
{
  "suggestions": [
    {
      "id": "s1",
      "title": "Frase corta accionable",
      "reason": "Por qué mejora el vídeo (1 frase)",
      "severity": "alta" | "media" | "baja",
      "tool": { "name": "<nombre de tool>", "args": { ... } }
    }
  ]
}`;
}

const VALID_SEVERITY = new Set(["alta", "media", "baja"]);

/**
 * Fallback robusto: si el modelo renombra la clave del array (MiniMax a veces
 * devuelve "items"/"mejoras" en vez de "suggestions"/"actions"), coge el primer
 * array de objetos que encuentre en el JSON.
 */
function firstObjectArray(obj: unknown): unknown[] {
  if (!obj || typeof obj !== "object") return [];
  for (const v of Object.values(obj as Record<string, unknown>)) {
    if (Array.isArray(v) && v.some(x => x && typeof x === "object")) return v;
  }
  return [];
}

/** Extrae todos los fragmentos {…} o […] balanceados de un texto (ignora llaves en strings). */
function balancedChunks(text: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i++) {
    const open = text[i];
    if (open !== "{" && open !== "[") continue;
    const close = open === "{" ? "}" : "]";
    let depth = 0, inStr = false, esc = false;
    for (let j = i; j < text.length; j++) {
      const ch = text[j];
      if (esc) { esc = false; continue; }
      if (ch === "\\") { esc = true; continue; }
      if (ch === '"') { inStr = !inStr; continue; }
      if (inStr) continue;
      if (ch === open) depth++;
      else if (ch === close && --depth === 0) { out.push(text.slice(i, j + 1)); break; }
    }
  }
  return out;
}

/** Busca en profundidad el array de objetos que cumplan `matches` (por forma, no por clave). */
function deepFindShapedArray(
  value: unknown,
  matches: (o: Record<string, unknown>) => boolean,
): Record<string, unknown>[] | null {
  if (Array.isArray(value)) {
    const objs = value.filter(x => x && typeof x === "object" && !Array.isArray(x)) as Record<string, unknown>[];
    if (objs.length && objs.some(matches)) return objs.filter(matches);
    for (const x of value) { const r = deepFindShapedArray(x, matches); if (r) return r; }
    return null;
  }
  if (value && typeof value === "object") {
    for (const v of Object.values(value as Record<string, unknown>)) {
      const r = deepFindShapedArray(v, matches); if (r) return r;
    }
  }
  return null;
}

/**
 * Extracción tolerante a MiniMax: escanea TODOS los objetos/arrays JSON de la
 * respuesta y devuelve el array cuyos elementos tienen la forma esperada. Así no
 * dependemos de que el modelo respete el nombre exacto de la clave ni la posición.
 *
 * - Descarta el razonamiento: se queda con lo que hay tras el último </think>
 *   (MiniMax mete borradores de JSON dentro del <think> que no son la respuesta).
 * - Gana el array MÁS GRANDE: la respuesta final tiene más elementos que cualquier
 *   borrador suelto del razonamiento.
 */
function extractShapedArray(raw: string, matches: (o: Record<string, unknown>) => boolean): Record<string, unknown>[] {
  const afterThink = raw.split(/<\/think(?:ing)?>/i).pop() ?? raw;
  const text = afterThink.includes("{") || afterThink.includes("[") ? afterThink : raw;
  let best: Record<string, unknown>[] = [];
  for (const chunk of balancedChunks(text)) {
    let parsed: unknown;
    try { parsed = JSON.parse(chunk); } catch { continue; }
    const found = deepFindShapedArray(parsed, matches);
    if (found && found.length > best.length) best = found;
  }
  return best;
}

export async function analyzeProjectForSuggestions(opts: {
  projectState: ProjectStateInput;
  transcript?: string;
  tools: DirectorTool[];
  aiContext?: string;
}): Promise<DirectorSuggestion[]> {
  if (!opts.projectState?.clips?.length) {
    throw new Error("El proyecto no tiene clips que analizar");
  }
  if (!Array.isArray(opts.tools) || opts.tools.length === 0) {
    throw new Error("Faltan las herramientas del editor");
  }

  const prompt = buildDirectorPrompt(opts);
  const toolNames = new Set(opts.tools.map(t => t.name));

  // MiniMax M3 es poco fiable con json_object en respuestas largas (mete objetos
  // de ejemplo en su razonamiento y a veces renombra la clave "suggestions").
  // Por eso extraemos por FORMA: buscamos el array cuyos elementos tengan un
  // "tool" con name — así da igual la clave o la posición del objeto.
  // jsonMode:false → MiniMax json_object volcaría todo su razonamiento y se
  // trunca en respuestas largas. En texto plano escribe conciso; el razonamiento
  // va en <think> (que stripLlmThinking elimina). maxTokens holgado por el CoT.
  const raw = await generateText(prompt, { jsonMode: false, maxTokens: 6000, task: "chat" });
  const looksLikeSuggestion = (o: Record<string, unknown>) => {
    const t = o.tool as { name?: unknown } | undefined;
    return typeof t?.name === "string";
  };
  const rawSuggestions = extractShapedArray(raw, looksLikeSuggestion);
  if (process.env.DIRECTOR_DEBUG === "1") {
    console.error(
      "[director:debug] rawSuggestions:", rawSuggestions.length,
      "| toolsSeen:", JSON.stringify(rawSuggestions.map(s => (s.tool as { name?: string } | undefined)?.name)),
      "| chars:", raw.length,
    );
    if (rawSuggestions.length === 0) console.error("[director:debug] tail:", raw.slice(-700));
  }

  const out: DirectorSuggestion[] = [];
  for (const row of rawSuggestions) {
    const tool = row.tool as Record<string, unknown> | undefined;
    const name = typeof tool?.name === "string" ? tool.name : "";
    if (!toolNames.has(name)) continue; // descarta tools inventadas
    const args = tool?.args && typeof tool.args === "object" && !Array.isArray(tool.args)
      ? (tool.args as Record<string, unknown>)
      : {};
    const severity = VALID_SEVERITY.has(String(row.severity)) ? String(row.severity) : "media";
    out.push({
      id: typeof row.id === "string" ? row.id : `s${out.length + 1}`,
      title: String(row.title ?? "Sugerencia"),
      reason: String(row.reason ?? ""),
      severity: severity as DirectorSuggestion["severity"],
      tool: { name, args },
    });
  }
  return out;
}

// ─── Agente conversacional (plan de acciones, provider-agnóstico) ──────────────

export type AgentAction = { name: string; args: Record<string, unknown> };
export type AgentPlan = { reply: string; actions: AgentAction[] };

function buildAgentPlanPrompt(opts: {
  instruction: string;
  projectState: ProjectStateInput;
  transcript?: string;
  tools: DirectorTool[];
  conversation?: { role: "user" | "assistant"; content: string }[];
  selectedClipId?: string;
  aiContext?: string;
}): string {
  const toolCatalog = opts.tools
    .map(t => `- ${t.name}: ${t.description}\n  args: ${JSON.stringify(t.input_schema ?? {})}`)
    .join("\n");

  const convBlock = opts.conversation?.length
    ? `\nCONVERSACIÓN PREVIA:\n${opts.conversation.map(m => `${m.role === "user" ? "Usuario" : "Asistente"}: ${m.content}`).join("\n")}\n`
    : "";

  const transcriptBlock = opts.transcript?.trim()
    ? `\nTRANSCRIPCIÓN:\n"""${opts.transcript.trim().slice(0, 3000)}"""\n`
    : "";

  return `Eres el asistente de edición de AIEditor. Traduce la instrucción del usuario en acciones concretas sobre la timeline usando las herramientas.

REGLAS:
- Tiempos en SEGUNDOS. Pistas: track 0 = vídeo, 1 = marca, ≥2 = gráficos.
- Usa SOLO las herramientas del catálogo, con args válidos y los "id" reales del estado.
- Para actuar sobre el clip recién creado o duplicado usa clipId="$last" en la acción siguiente.
- Haz TODO lo que pide el usuario (si son varias acciones, devuélvelas todas y en orden lógico), pero nada más. No inventes clips que no existen.
- Rellena los props con contenido concreto y bien redactado (usa la transcripción si ayuda); nada de placeholders tipo "texto aquí".
- addClip: usa EXACTAMENTE las claves de props del tipo elegido (lista abajo, BLOQUES DISPONIBLES). Si el tipo no tiene una clave para lo que pide el usuario (p.ej. texto libre en "intro"/"outro"), NO inventes una clave que el render ignore — usa el tipo correcto o explícalo en "reply".
- setTransform: x/y son el CENTRO de la caja en % del lienzo (0-100), w/h el tamaño en % (3-100).
- Respeta los clips "locked". Ante ambigüedad, elige la opción más razonable y explícala en "reply".

BLOQUES DISPONIBLES PARA addClip (tipo → props exactas; usa SOLO estas claves):
${ADD_CLIP_TYPES_DOC}
${ADD_CLIP_INTRO_OUTRO_NOTE}

${DESIGN_CATALOG_NOTE}

ESTADO DEL PROYECTO:
${JSON.stringify(opts.projectState)}
${transcriptBlock}${projectContextBlock(opts.aiContext)}${convBlock}
CLIP SELECCIONADO (para "este clip"): ${JSON.stringify(opts.selectedClipId ?? null)}
HERRAMIENTAS:
${toolCatalog}

INSTRUCCIÓN DEL USUARIO: "${opts.instruction}"

Devuelve SOLO JSON:
{
  "reply": "una frase resumiendo lo que harás",
  "actions": [ { "name": "<tool>", "args": { ... } } ]
}
Si la instrucción no requiere cambios, devuelve "actions": [].`;
}

export async function planAgentActions(opts: {
  instruction: string;
  projectState: ProjectStateInput;
  transcript?: string;
  tools: DirectorTool[];
  conversation?: { role: "user" | "assistant"; content: string }[];
  selectedClipId?: string;
  aiContext?: string;
}): Promise<AgentPlan> {
  if (!opts.instruction?.trim()) throw new Error("Escribe una instrucción");
  if (!Array.isArray(opts.tools) || opts.tools.length === 0) {
    throw new Error("Faltan las herramientas del editor");
  }

  const prompt = buildAgentPlanPrompt(opts);
  const toolNames = new Set(opts.tools.map(t => t.name));
  const parsed = await generateJson<{ reply?: string; actions?: unknown[] }>(prompt, {
    jsonMode: true,
    maxTokens: 3000,
    expectKey: "actions",
    task: "chat",
  });

  const rawActions = Array.isArray(parsed.actions) ? parsed.actions : firstObjectArray(parsed);
  const actions: AgentAction[] = [];
  for (const item of rawActions) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const name = typeof row.name === "string" ? row.name : "";
    if (!toolNames.has(name)) continue;
    const args = row.args && typeof row.args === "object" && !Array.isArray(row.args)
      ? (row.args as Record<string, unknown>)
      : {};
    actions.push({ name, args });
  }
  return { reply: String(parsed.reply ?? ""), actions };
}

// ─── Memoria del proyecto: deducir contexto automáticamente ────────────────────

export async function deduceProjectContext(opts: {
  transcript?: string;
  projectSummary?: string;
  current?: string;
}): Promise<string> {
  const t = (opts.transcript ?? "").trim().slice(0, 4000);
  if (!t && !opts.projectSummary?.trim()) {
    throw new Error("No hay transcripción ni contenido suficiente para deducir el contexto");
  }
  const prompt = `Eres asistente de edición de vídeo. A partir del material del proyecto, redacta un CONTEXTO DE PROYECTO breve y útil que guíe a la IA en futuras acciones (generar gráficos, montar el vídeo, sugerir mejoras).

Incluye, si se deduce: tema, audiencia objetivo, propósito, tono/estilo visual, y términos o datos clave recurrentes. Máximo 5 líneas, en español, directo y accionable, SIN encabezados ni markdown.
${opts.current?.trim() ? `\nContexto actual (mejóralo e incorpóralo, no lo repitas tal cual):\n${opts.current.trim()}\n` : ""}${opts.projectSummary?.trim() ? `\nRESUMEN TÉCNICO: ${opts.projectSummary.trim()}` : ""}${t ? `\nTRANSCRIPCIÓN:\n"""${t}"""` : ""}

Devuelve SOLO el texto del contexto.`;

  const raw = await generateText(prompt, { maxTokens: 600, task: "chat" });
  // Descarta el razonamiento de MiniMax (tras </think>) y comillas/markdown envolventes.
  return (raw.split(/<\/think(?:ing)?>/i).pop() ?? raw)
    .trim()
    .replace(/^```[a-z]*\n?|```$/gi, "")
    .replace(/^["'`]+|["'`]+$/g, "")
    .trim();
}
