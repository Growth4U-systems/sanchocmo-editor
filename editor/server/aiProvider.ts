import { recordConnectionTest } from "./providerCapabilities.js";
import { compatibleRequest } from "./openaiCompatible.js";
import { requestSignal, terminalAiError, isCancelledError, runRoute, withAiCall, recordUsage, accumulateRunTokens } from "./aiExecution.js";
import { createOpenAiResponse, responseText } from "./openaiResponses.js";
import Anthropic from "@anthropic-ai/sdk";
import { logAiCall } from "./aiLog.js";
import { parseLlmJson } from "../src/registry/aiPrompts.js";
import { formatAiProviderError } from "./aiErrors.js";
import { isAiMock, mockGenerateText, mockVisionAnalysis } from "./aiMock.js";
import {
  CUSTOM_MODEL_MISSING,
  getTextProvider,
  migrateModelId,
  resolveTaskModel,
  resolveTextModel,
  resolveVisionModel,
  type AiTaskId,
  type AiTextProvider,
} from "./aiModels.js";
import { getProviderCreds, getProviderDef, type CredsOverrides, type ProviderCreds } from "./llmConfig.js";
import { codexCliChat, CodexCliError } from "./codexCliService.js";
import { llmRequestContext } from "./llmRequestContext.js";
import { claudeCliChat } from "./claudeCliService.js";

export type { AiTextProvider, AiTaskId };

export function getAiTextProvider(): AiTextProvider {
  return getTextProvider();
}

/** Key de MiniMax (compartida con la generación de vídeo). */
export function getMinimaxKey(): string | null {
  return getProviderCreds("minimax").apiKey;
}

export function getAiProviderStatus(): {
  provider: AiTextProvider;
  hasClaude: boolean;
  hasOpenAI: boolean;
  hasMinimax: boolean;
  hasCustom: boolean;
  ready: boolean;
} {
  const provider = getAiTextProvider();
  return {
    provider,
    hasClaude: getProviderCreds("claude").configured,
    hasOpenAI: getProviderCreds("openai").configured,
    hasMinimax: getProviderCreds("minimax").configured,
    hasCustom: getProviderCreds("custom").configured,
    ready: getProviderCreds(provider).configured,
  };
}

export type GenerateTextOpts = {
  maxTokens?: number;
  signal?: AbortSignal;
  provider?: AiTextProvider;
  model?: string;
  /** Usa proveedor/modelo configurados para esta tarea */
  task?: AiTaskId;
  /** Forzar modo JSON. Reintento automático si falla el parseo. */
  jsonMode?: boolean;
  /** Credenciales puntuales (p.ej. «Probar conexión» desde Ajustes sin guardar). */
  credentials?: CredsOverrides;
};

const JSON_TASKS = new Set<AiTaskId>(["montaje", "graficos", "elementos"]);

/**
 * Herramienta genérica para forzar salida JSON válida en Claude (tool-use).
 * El schema es permisivo a propósito: la estructura concreta la describe el prompt.
 * La API valida que `input` sea JSON válido → adiós parseo frágil / prefill.
 */
const CLAUDE_JSON_TOOL = {
  name: "emitir_resultado",
  description:
    "Devuelve el resultado final como un único objeto JSON con la estructura exacta pedida en las instrucciones.",
  input_schema: { type: "object" as const, additionalProperties: true },
};

/**
 * Tiempo máximo de una llamada LLM. Sin esto, una petición colgada bloquea la
 * request de Express indefinidamente. Configurable con LLM_TIMEOUT_MS.
 */
export const LLM_TIMEOUT_MS = Math.max(30_000, Number(process.env.LLM_TIMEOUT_MS) || 240_000);

function missingKeyError(creds: ProviderCreds): Error {
  const def = getProviderDef(creds.provider);
  const envHint = def.envKey ? ` o ${def.envKey} en .env` : "";
  return new Error(`Falta la API key de ${creds.name} (configúrala en ⚙ Ajustes → IA${envHint})`);
}

function assertCreds(creds: ProviderCreds): void {
  const def = getProviderDef(creds.provider);
  if (def.kind === "openai-compatible" && !creds.baseUrl) {
    throw new Error(`Configura la URL base de ${creds.name} en ⚙ Ajustes → IA (p.ej. http://localhost:11434/v1)`);
  }
  if (!creds.apiKey && !def.keyOptional) throw missingKeyError(creds);
}

/**
 * Llamada `chat/completions` genérica. Se adapta sola a dos incompatibilidades
 * habituales: modelos que exigen `max_completion_tokens` (OpenAI o-series) y
 * servidores que rechazan `response_format` (Ollama antiguo, algunos proxies).
 */
async function openaiCompatibleChat(
  creds: ProviderCreds,
  opts: { model: string; messages: { role: "system" | "user" | "assistant"; content: unknown }[]; maxTokens: number; jsonMode?: boolean },
): Promise<string> {
  assertCreds(creds);
  if (!opts.model) throw new Error(CUSTOM_MODEL_MISSING);
  const res = await compatibleRequest(creds, {
    model: opts.model, messages: opts.messages, max_tokens: opts.maxTokens,
    ...(opts.jsonMode ? { response_format: { type: "json_object" } } : {}),
  }, LLM_TIMEOUT_MS);

  const data = await res.json() as {
    choices?: { message?: { content?: string | { type?: string; text?: string }[]; reasoning_content?: string } }[];
    error?: { message?: string };
  };
  if (data.error?.message) throw formatAiProviderError(creds.provider, new Error(data.error.message), creds.name);
  recordUsage((data as { usage?: unknown }).usage);
  const content = data.choices?.[0]?.message?.content;
  const text = Array.isArray(content)
    ? content.map(p => (typeof p === "string" ? p : p.text ?? "")).join("")
    : content;
  if (!text) throw new Error(`${creds.name} no devolvió contenido`);
  return text;
}

// ─── Claude (Anthropic) ──────────────────────────────────────────────────────

function anthropicClient(creds: ProviderCreds): Anthropic {
  if (!creds.apiKey) throw missingKeyError(creds);
  return new Anthropic({ apiKey: creds.apiKey, timeout: LLM_TIMEOUT_MS, ...(creds.baseUrl ? { baseURL: creds.baseUrl } : {}) });
}

async function claudeChat(
  creds: ProviderCreds,
  opts: { model: string; content: Anthropic.MessageParam["content"]; maxTokens: number; jsonMode?: boolean },
): Promise<string> {
  try {
    const client = anthropicClient(creds);
    // Tareas JSON → tool-use: la API garantiza que el input de la tool es JSON válido.
    if (opts.jsonMode) {
      const message = await client.messages.create({
        model: opts.model,
        max_tokens: opts.maxTokens,
        tools: [CLAUDE_JSON_TOOL],
        tool_choice: { type: "tool", name: CLAUDE_JSON_TOOL.name },
        messages: [{ role: "user", content: opts.content }],
      }, { signal: requestSignal(LLM_TIMEOUT_MS) });
      recordUsage(message.usage);
      const toolUse = message.content.find(b => b.type === "tool_use");
      if (toolUse && toolUse.type === "tool_use") return JSON.stringify(toolUse.input);
      const fallback = message.content.find(b => b.type === "text");
      if (fallback && fallback.type === "text" && fallback.text) return fallback.text;
      throw new Error("Claude no devolvió contenido");
    }

    const message = await client.messages.create({
      model: opts.model,
      max_tokens: opts.maxTokens,
      messages: [{ role: "user", content: opts.content }],
    }, { signal: requestSignal(LLM_TIMEOUT_MS) });
    recordUsage(message.usage);
    const block = message.content.find(b => b.type === "text");
    const raw = block?.type === "text" ? block.text : "";
    if (!raw) throw new Error("Claude no devolvió contenido");
    return raw;
  } catch (err) {
    if (terminalAiError(err)) throw err;
    throw formatAiProviderError("claude", err);
  }
}

// ─── API pública ─────────────────────────────────────────────────────────────

/** Genera texto (idealmente JSON) con el proveedor configurado */
export async function generateText(
  prompt: string,
  opts?: GenerateTextOpts,
): Promise<string> {
  (opts?.signal ?? llmRequestContext.getStore())?.throwIfAborted();
  if (isAiMock()) {
    await new Promise(r => setTimeout(r, 50));
    return mockGenerateText(prompt);
  }

  const provider = opts?.provider
    ?? (opts?.task ? runRoute(opts.task).provider : getAiTextProvider());
  const maxTokens = opts?.maxTokens ?? 4096;
  const model = migrateModelId(opts?.model
    ?? (opts?.task ? runRoute(opts.task).model : resolveTextModel(provider)));

  const t0 = Date.now();
  try {
    const signal = opts?.signal;
    const parentSignal = llmRequestContext.getStore();
    const execute = () => withAiCall(() => dispatchText(provider, model, maxTokens, prompt, opts));
    const effectiveSignal = signal && parentSignal ? AbortSignal.any([signal, parentSignal]) : signal ?? parentSignal;
    const { result: out, usage } = await (effectiveSignal ? llmRequestContext.run(effectiveSignal, execute) : execute());
    accumulateRunTokens(usage);
    logAiCall({ ts: Date.now(), kind: "text", provider, model, task: opts?.task, ms: Date.now() - t0, ok: true, chars: out.length, usage });
    return out;
  } catch (err) {
    logAiCall({ ts: Date.now(), kind: "text", provider, model, task: opts?.task, ms: Date.now() - t0, ok: false, cancelled: isCancelledError(err), error: err instanceof Error ? err.message : String(err) });
    throw err;
  }
}

async function dispatchText(
  provider: AiTextProvider,
  model: string,
  maxTokens: number,
  prompt: string,
  opts?: GenerateTextOpts,
): Promise<string> {
  const jsonMode = opts?.jsonMode ?? (opts?.task ? JSON_TASKS.has(opts.task) : false);
  const creds = getProviderCreds(provider, opts?.credentials);

  if (provider === "openai") {
    const data = await createOpenAiResponse(creds, { model, input: prompt, max_output_tokens: maxTokens,
      ...(jsonMode ? { text: { format: { type: "json_object" } } } : {}) }, LLM_TIMEOUT_MS);
    const text = responseText(data.output);
    if (!text) throw new Error("OpenAI no devolvió texto.");
    return text;
  }
  if (provider === "claude") {
    return claudeChat(creds, { model, content: prompt, maxTokens, jsonMode });
  }
  if (provider === "codex") {
    return codexCliChat({ model, prompt, jsonMode, signal: opts?.signal ?? llmRequestContext.getStore() });
  }
  if (provider === "claude-code") {
    return claudeCliChat({ model, prompt, jsonMode });
  }
  return openaiCompatibleChat(creds, {
    model,
    maxTokens,
    jsonMode,
    messages: [{ role: "user", content: prompt }],
  });
}

/**
 * Genera JSON de forma robusta con CUALQUIER proveedor (incluido MiniMax M3 y
 * servidores locales sin `response_format`). Reintenta 3 veces; en el intento 2
 * desactiva jsonMode (MiniMax con json_object mete todo en <think>; Ollama
 * antiguo lo rechaza). Parsea con `parseLlmJson` (repara y extrae JSON).
 */
export async function generateJson<T>(
  prompt: string,
  opts?: GenerateTextOpts & { expectKey?: string; validate?: (value: unknown) => T },
): Promise<T> {
  const route = opts?.provider ? { provider: opts.provider, model: opts.model ?? resolveTextModel(opts.provider) }
    : opts?.task ? runRoute(opts.task) : { provider: getAiTextProvider(), model: resolveTextModel() };
  opts = { ...opts, provider: route.provider, model: opts?.model ?? route.model };
  const JSON_RETRY =
    "\n\nCRÍTICO: Devuelve ÚNICAMENTE JSON válido. Sin explicaciones. Sin markdown. Empieza con { y termina con }.";
  let lastErr: Error | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const p = attempt === 0 ? prompt : `${prompt}${JSON_RETRY}\nCorrige este error del intento anterior: ${lastErr?.message.slice(0, 800)}`;
      const raw = await generateText(p, {
        ...opts,
        jsonMode: attempt === 1 ? false : (opts?.jsonMode ?? true),
      });
      const parsed = parseLlmJson<T>(raw, opts?.expectKey ? { expectKey: opts.expectKey } : undefined);
      return opts?.validate ? opts.validate(parsed) : parsed;
    } catch (e) {
      if (terminalAiError(e)) throw e;
      lastErr = e instanceof Error ? e : new Error(String(e));
      console.warn(`[generateJson] intento ${attempt + 1} falló:`, lastErr.message);
      // Sin credenciales/URL no tiene sentido reintentar.
      if (/^(Falta |Configura )/.test(lastErr.message)) break;
    }
  }
  throw lastErr ?? new Error("La IA no generó JSON válido");
}

export type VisionOpts = {
  provider?: AiTextProvider;
  model?: string;
  task?: "vision";
};

/** Analiza una imagen con el proveedor de visión configurado */
export async function analyzeImageWithVision(
  base64: string,
  mediaType: string,
  prompt: string,
  opts?: VisionOpts,
): Promise<string> {
  if (isAiMock()) {
    await new Promise(r => setTimeout(r, 30));
    return mockVisionAnalysis();
  }

  const provider = opts?.provider
    ?? (opts?.task === "vision" ? resolveTaskModel("vision").provider : getAiTextProvider());
  const model = migrateModelId(opts?.model
    ?? (opts?.task === "vision" ? resolveTaskModel("vision").model : resolveVisionModel(provider)));

  const t0 = Date.now();
  try {
    const { result: out, usage } = await withAiCall(() => dispatchVision(provider, model, base64, mediaType, prompt));
    accumulateRunTokens(usage);
    logAiCall({ ts: Date.now(), kind: "vision", provider, model, task: "vision", ms: Date.now() - t0, ok: true, chars: out.length, usage });
    return out;
  } catch (err) {
    logAiCall({ ts: Date.now(), kind: "vision", provider, model, task: "vision", ms: Date.now() - t0, ok: false, cancelled: isCancelledError(err), error: err instanceof Error ? err.message : String(err) });
    throw err;
  }
}

async function dispatchVision(
  provider: AiTextProvider,
  model: string,
  base64: string,
  mediaType: string,
  prompt: string,
): Promise<string> {
  const creds = getProviderCreds(provider);

  if (provider === "codex") {
    throw new CodexCliError("Configura un proveedor de visión en Ajustes → IA → Modelo por función. Codex local no analiza imágenes en esta versión.");
  }
  if (provider === "claude-code") {
    throw new Error(
      "Claude Code (local) no soporta análisis de imágenes. Elige otro proveedor para «Referencias visuales» en ⚙ Ajustes → IA → Modelo por función.",
    );
  }

  if (provider === "openai") {
    const data = await createOpenAiResponse(creds, { model, max_output_tokens: 1200, input: [{ role: "user", content: [
      { type: "input_text", text: prompt }, { type: "input_image", image_url: `data:${mediaType};base64,${base64}`, detail: "auto" },
    ] }] }, LLM_TIMEOUT_MS);
    const text = responseText(data.output);
    if (!text) throw new Error("OpenAI no devolvió el análisis visual.");
    return text;
  }

  if (provider === "claude") {
    const out = await claudeChat(creds, {
      model,
      maxTokens: 400,
      content: [
        {
          type: "image",
          source: { type: "base64", media_type: mediaType as "image/jpeg" | "image/png" | "image/webp" | "image/gif", data: base64 },
        },
        { type: "text", text: prompt },
      ],
    });
    return out.trim();
  }

  const out = await openaiCompatibleChat(creds, {
    model,
    maxTokens: 400,
    messages: [{
      role: "user",
      content: [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: `data:${mediaType};base64,${base64}` } },
      ],
    }],
  });
  return out.trim();
}

// ─── Probar conexión ─────────────────────────────────────────────────────────

export type ProviderTestResult = { ok: true; ms: number; model: string; sample: string; provider: AiTextProvider };

/**
 * Envía un prompt mínimo al proveedor para validar key / URL / modelo.
 * `overrides` permite probar valores todavía no guardados desde Ajustes.
 */
export async function testProvider(
  provider: AiTextProvider,
  overrides: CredsOverrides & { model?: string } = {},
): Promise<ProviderTestResult> {
  const t0 = Date.now();
  if (isAiMock()) return { ok: true, ms: 1, model: "mock", sample: "OK", provider };
  const model = provider === "codex" && overrides.model !== undefined
    ? overrides.model.trim()
    : migrateModelId(overrides.model?.trim() || resolveTextModel(provider));
  const sample = await generateText("Responde únicamente con la palabra: OK", {
    provider,
    model,
    maxTokens: 16,
    jsonMode: false,
    credentials: overrides,
  });
  recordConnectionTest(getProviderCreds(provider, overrides), model, Date.now() - t0);
  return { ok: true, ms: Date.now() - t0, model: model || (provider === "codex" ? "Predeterminado de Codex" : model), sample: sample.trim().slice(0, 40), provider };
}
