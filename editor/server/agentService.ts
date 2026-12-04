import { compatibleRequest } from "./openaiCompatible.js";
import { requestSignal, runRoute, terminalAiError, isCancelledError, withAiCall, recordUsage, accumulateRunTokens } from "./aiExecution.js";
import { createOpenAiResponse, responseText } from "./openaiResponses.js";
/**
 * Agente del editor con TOOL-USE NATIVO (Fase 3 del editor IA-first).
 *
 * A diferencia de `planAgentActions` (un turno, tools embebidas en el prompt),
 * aquí las tools van en el parámetro `tools` de la API (Anthropic tool-use /
 * OpenAI function calling) y el bucle es real: el cliente ejecuta cada tool
 * sobre su copia del timeline y devuelve `tool_result`, de modo que el modelo
 * VE el resultado (incluidos errores) y puede corregir o encadenar pasos.
 *
 * El bucle vive en el cliente (las tools mutan clips en el navegador); este
 * módulo implementa UN paso: messages → { texto parcial…, toolCalls | final }.
 * Proveedores sin function calling fiable (claude-code CLI) → ToolsUnsupportedError
 * y el cliente cae al plan legacy de un turno.
 */
import Anthropic from "@anthropic-ai/sdk";
import { LLM_TIMEOUT_MS } from "./aiProvider.js";
import { formatAiProviderError } from "./aiErrors.js";
import { getProviderCreds, getProviderDef, type ProviderCreds } from "./llmConfig.js";
import { migrateModelId } from "./aiModels.js";
import {
  projectContextBlock,
  ADD_CLIP_TYPES_DOC,
  ADD_CLIP_INTRO_OUTRO_NOTE,
  type DirectorTool,
  type ProjectStateInput,
} from "./directorService.js";
import { logAiCall } from "./aiLog.js";
import { isAiMock } from "./aiMock.js";

export type AgentToolCall = { id: string; name: string; args: Record<string, unknown> };

export type AgentStepMsg =
  | { role: "user"; content: string }
  | { role: "assistant"; content?: string; toolCalls?: AgentToolCall[]; responseOutput?: Record<string, unknown>[] }
  | { role: "tool"; results: { id: string; name: string; content: string }[] };

export type AgentStepResult = {
  responseOutput?: Record<string, unknown>[];
  text: string;
  toolCalls: AgentToolCall[];
};

export class ToolsUnsupportedError extends Error {
  code = "TOOLS_UNSUPPORTED" as const;
  constructor(msg: string) { super(msg); }
}

function buildSystemPrompt(opts: {
  projectState: ProjectStateInput;
  transcript?: string;
  aiContext?: string;
  selectedClipId?: string;
}): string {
  const transcriptBlock = opts.transcript?.trim()
    ? `\nTRANSCRIPCIÓN DEL VÍDEO:\n"""${opts.transcript.trim().slice(0, 3000)}"""\n`
    : "";
  const selectedBlock = opts.selectedClipId
    ? `\nEl usuario tiene SELECCIONADO el clip "${opts.selectedClipId}" — si la instrucción es ambigua ("este clip", "acórtalo"), se refiere a ese.\n`
    : "";
  return `Eres el asistente de edición de AIEditor. Editas la timeline del usuario llamando a las herramientas disponibles.

REGLAS:
- Tiempos en SEGUNDOS. Pistas: track 0 = vídeo, 1 = marca, ≥2 = gráficos.
- Usa los "id" reales del estado. Si no estás seguro de un clip o sus props, consúltalo primero con getClip/findClips.
- Haz TODO lo que pide el usuario (varias llamadas si hace falta, en orden lógico), pero nada más.
- Rellena los props con contenido concreto y bien redactado (usa la transcripción si ayuda); nada de placeholders.
- Cuando el usuario pida un ELEMENTO VISUAL de contenido (título, cifra/dato, lista, comparativa, cita, CTA, rótulo de ponente, apertura/cierre de marca): llama primero a searchDesignCatalog con las palabras clave de la intención. Si hay una plantilla que encaje, úsala con addFromCatalog pasando en "content" los textos/datos reales del usuario — ya trae estilo, jerarquía y proporciones resueltos, no inventes coordenadas para casos que el catálogo ya cubre. Usa addClip desde cero solo si ninguna plantilla encaja o el usuario pide algo fuera de esas familias.
- addClip: usa EXACTAMENTE las claves de props del tipo elegido (lista abajo). Si el tipo no tiene una clave para lo que pide el usuario (p.ej. texto libre en "intro"/"outro"), NO inventes una clave que el render ignore — usa el tipo correcto o dile al usuario la limitación.
- setTransform: x/y son el CENTRO de la caja en % del lienzo (0-100), w/h el tamaño en % (3-100). No confundas x/y con la esquina superior izquierda.
- MOTION GRAPHICS a medida (elementos que entran por separado, texto palabra a palabra, barras que crecen, tarjetas que giran): crea un "freeblock" con addClip pasando props.html (cada elemento a animar con data-layer="nombre"), props.css (tamaños en cqw/cqh) y "layers" con el movimiento de cada uno; para animar un diseño HTML que ya existe usa setLayerMotion. Varía los presets entre capas, desfasa sus tiempos para guiar la lectura y da salida a lo que desaparece.
- Respeta los clips "locked". Si una herramienta falla, corrige los argumentos y reintenta o explica el problema.
- Cuando termines, responde al usuario en español con UNA frase breve resumiendo la PROPUESTA, que aún no se ha aplicado.

BLOQUES DISPONIBLES PARA addClip (tipo → props exactas; usa SOLO estas claves):
${ADD_CLIP_TYPES_DOC}
${ADD_CLIP_INTRO_OUTRO_NOTE}

ESTADO ACTUAL DEL PROYECTO (se actualiza tras cada herramienta):
${JSON.stringify(opts.projectState)}
${selectedBlock}${transcriptBlock}${projectContextBlock(opts.aiContext)}`;
}

// ─── Anthropic ───────────────────────────────────────────────────────────────

function toAnthropicMessages(messages: AgentStepMsg[]): Anthropic.MessageParam[] {
  const out: Anthropic.MessageParam[] = [];
  for (const m of messages) {
    if (m.role === "user") {
      out.push({ role: "user", content: m.content });
    } else if (m.role === "assistant") {
      const blocks: Anthropic.ContentBlockParam[] = [];
      if (m.content?.trim()) blocks.push({ type: "text", text: m.content });
      for (const c of m.toolCalls ?? []) {
        blocks.push({ type: "tool_use", id: c.id, name: c.name, input: c.args });
      }
      if (blocks.length) out.push({ role: "assistant", content: blocks });
    } else {
      out.push({
        role: "user",
        content: m.results.map(r => ({
          type: "tool_result" as const,
          tool_use_id: r.id,
          content: r.content,
        })),
      });
    }
  }
  return out;
}

async function anthropicStep(
  creds: ProviderCreds,
  opts: {
    model: string;
    system: string;
    messages: AgentStepMsg[];
    tools: DirectorTool[];
    onToken?: (t: string) => void;
  },
): Promise<AgentStepResult> {
  if (!creds.apiKey) {
    throw new Error(`Falta la API key de ${creds.name} (configúrala en ⚙ Ajustes → IA)`);
  }
  const client = new Anthropic({ apiKey: creds.apiKey, timeout: LLM_TIMEOUT_MS, ...(creds.baseUrl ? { baseURL: creds.baseUrl } : {}) });
  try {
    const stream = client.messages.stream({
      model: opts.model,
      // Un diseño HTML+CSS con capas no cabe en 3.000 tokens: se truncaba a mitad de tool call.
      max_tokens: 8000,
      system: opts.system,
      tools: opts.tools.map(t => ({
        name: t.name,
        description: t.description,
        input_schema: (t.input_schema ?? { type: "object" }) as Anthropic.Tool["input_schema"],
      })),
      messages: toAnthropicMessages(opts.messages),
    }, { signal: requestSignal(LLM_TIMEOUT_MS) });
    if (opts.onToken) stream.on("text", t => opts.onToken?.(t));
    const message = await stream.finalMessage();
    recordUsage(message.usage);
    const text = message.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map(b => b.text)
      .join("");
    const toolCalls: AgentToolCall[] = message.content
      .filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use")
      .map(b => ({ id: b.id, name: b.name, args: (b.input ?? {}) as Record<string, unknown> }));
    return { text, toolCalls };
  } catch (err) {
    if (terminalAiError(err)) throw err;
    throw formatAiProviderError("claude", err, creds.name);
  }
}

// ─── OpenAI-compatible (OpenAI, MiniMax, Groq, Ollama moderno…) ──────────────

type OaiToolCall = { id?: string; type?: string; function?: { name?: string; arguments?: string } };
type OaiMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: OaiToolCall[];
  tool_call_id?: string;
};

function toOpenAiMessages(system: string, messages: AgentStepMsg[]): OaiMessage[] {
  const out: OaiMessage[] = [{ role: "system", content: system }];
  for (const m of messages) {
    if (m.role === "user") {
      out.push({ role: "user", content: m.content });
    } else if (m.role === "assistant") {
      out.push({
        role: "assistant",
        content: m.content ?? "",
        ...(m.toolCalls?.length
          ? {
              tool_calls: m.toolCalls.map(c => ({
                id: c.id,
                type: "function",
                function: { name: c.name, arguments: JSON.stringify(c.args) },
              })),
            }
          : {}),
      });
    } else {
      for (const r of m.results) {
        out.push({ role: "tool", tool_call_id: r.id, content: r.content });
      }
    }
  }
  return out;
}

function looksLikeToolsUnsupported(msg: string): boolean {
  const m = msg.toLowerCase();
  return (
    (m.includes("tool") || m.includes("function")) &&
    (m.includes("support") || m.includes("unknown") || m.includes("invalid") || m.includes("unexpected") || m.includes("no soporta"))
  );
}

async function openaiCompatibleStep(
  creds: ProviderCreds,
  opts: { model: string; system: string; messages: AgentStepMsg[]; tools: DirectorTool[] },
): Promise<AgentStepResult> {
  const def = getProviderDef(creds.provider);
  if (!creds.baseUrl) {
    throw new Error(`Configura la URL base de ${creds.name} en ⚙ Ajustes → IA`);
  }
  if (!creds.apiKey && !def.keyOptional) {
    throw new Error(`Falta la API key de ${creds.name} (configúrala en ⚙ Ajustes → IA)`);
  }
  let res: Response;
  try {
    res = await compatibleRequest(creds, {
      model: opts.model, max_tokens: 8000,
      messages: toOpenAiMessages(opts.system, opts.messages),
      tools: opts.tools.map(t => ({ type: "function", function: {
        name: t.name, description: t.description, parameters: t.input_schema ?? { type: "object" },
      } })),
    }, LLM_TIMEOUT_MS);
  } catch (error) {
    if (error instanceof Error && "status" in error && error.status === 400 && looksLikeToolsUnsupported(error.message)) {
      throw new ToolsUnsupportedError(`${creds.name} no soporta function calling`);
    }
    throw error;
  }

  const data = await res.json() as {
    choices?: { message?: { content?: string | null; tool_calls?: OaiToolCall[] } }[];
    error?: { message?: string };
  };
  if (data.error?.message) throw formatAiProviderError(creds.provider, new Error(data.error.message), creds.name);
  recordUsage((data as { usage?: unknown }).usage);
  const msg = data.choices?.[0]?.message;
  if (!msg) throw new Error(`${creds.name} no devolvió contenido`);

  const toolCalls: AgentToolCall[] = [];
  for (const c of msg.tool_calls ?? []) {
    if (!c.function?.name) continue;
    let args: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(c.function.arguments || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) args = parsed as Record<string, unknown>;
    } catch { /* args ilegibles → objeto vacío; la tool fallará con mensaje claro */ }
    toolCalls.push({ id: c.id ?? `call_${toolCalls.length}`, name: c.function.name, args });
  }
  // Descarta el razonamiento de MiniMax si viene en el content.
  const raw = typeof msg.content === "string" ? msg.content : "";
  const text = (raw.split(/<\/think(?:ing)?>/i).pop() ?? raw).trim();
  return { text, toolCalls };
}

// ─── Paso público ────────────────────────────────────────────────────────────

export type AgentStepInput = {
  messages: AgentStepMsg[];
  tools: DirectorTool[];
  projectState: ProjectStateInput;
  transcript?: string;
  aiContext?: string;
  selectedClipId?: string;
  onToken?: (t: string) => void;
};

/** Un paso del agente con el proveedor/modelo de la tarea "chat". */
export async function agentStep(input: AgentStepInput): Promise<AgentStepResult> {
  if (!Array.isArray(input.tools) || input.tools.length === 0) {
    throw new Error("Faltan las herramientas del editor");
  }
  if (!input.messages.length) throw new Error("Faltan los mensajes");

  if (isAiMock()) {
    return { text: "OK (mock)", toolCalls: [] };
  }

  const { provider, model: rawModel } = runRoute("chat");
  const model = migrateModelId(rawModel);
  const def = getProviderDef(provider);
  const creds = getProviderCreds(provider);
  const system = buildSystemPrompt(input);

  const t0 = Date.now();
  try {
    const { result, usage } = await withAiCall(async () => {
    let result: AgentStepResult;
    if (provider === "openai") {
      const responseInput = inputMessages(input.messages);
      const response = await createOpenAiResponse(creds, {
        model, instructions: system, input: responseInput, max_output_tokens: 8000, include: ["reasoning.encrypted_content"],
        tools: inputTools(input.tools),
      }, LLM_TIMEOUT_MS);
      result = { responseOutput: response.output, text: responseText(response.output), toolCalls: response.output.filter(i => i.type === "function_call").map(i => ({
        id: String(i.call_id), name: String(i.name), args: JSON.parse(String(i.arguments || "{}")),
      })) };
    } else if (def.kind === "anthropic") {
      result = await anthropicStep(creds, { model, system, messages: input.messages, tools: input.tools, onToken: input.onToken });
    } else if (def.kind === "openai-compatible") {
      result = await openaiCompatibleStep(creds, { model, system, messages: input.messages, tools: input.tools });
    } else {
      // claude-code CLI: sin function calling → el cliente usa el plan legacy.
      throw new ToolsUnsupportedError(`${creds.name} usa propuestas de acciones mediante el plan clásico`);
    }
    return result;
    });
    accumulateRunTokens(usage);
    logAiCall({ ts: Date.now(), kind: "text", provider, model, task: "chat", ms: Date.now() - t0, ok: true, chars: result.text.length + JSON.stringify(result.toolCalls).length, usage });
    return result;
  } catch (err) {
    if (!(err instanceof ToolsUnsupportedError)) {
      logAiCall({ ts: Date.now(), kind: "text", provider, model, task: "chat", ms: Date.now() - t0, ok: false, cancelled: isCancelledError(err), error: err instanceof Error ? err.message : String(err) });
    }
    throw err;
  }
}

function inputTools(tools: DirectorTool[]) {
  return tools.map(t => ({ type: "function", name: t.name, description: t.description, parameters: t.input_schema ?? { type: "object" }, strict: false }));
}
function inputMessages(messages: AgentStepMsg[]): Record<string, unknown>[] {
  return messages.flatMap((m): Record<string, unknown>[] => {
    if (m.role === "user") return [{ role: "user", content: m.content }];
    if (m.role === "tool") return m.results.map(r => ({ type: "function_call_output", call_id: r.id, output: r.content }));
    if (m.responseOutput?.length) return m.responseOutput;
    return [...(m.content ? [{ role: "assistant", content: m.content }] : []),
      ...(m.toolCalls ?? []).map(c => ({ type: "function_call", call_id: c.id, name: c.name, arguments: JSON.stringify(c.args) }))];
  });
}
