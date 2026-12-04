import { providerCapabilities } from "./providerCapabilities.js";
import type { AiTaskId, AiTextProvider, MediaProvider } from "./userDataService.js";
import { readConfig } from "./userDataService.js";
import { PROVIDER_DEFS, getProviderCreds, maskKey } from "./llmConfig.js";
import { codexCliStatusSync } from "./codexCliService.js";
import { claudeCliStatusSync } from "./claudeCliService.js";

export type { AiTaskId, AiTextProvider, MediaProvider };

export type WhisperModelId = "tiny" | "base" | "small" | "medium";

export type AiModelsPreferences = {
  textProvider?: AiTextProvider;
  mediaProvider?: MediaProvider;
  taskProviders?: Partial<Record<AiTaskId, AiTextProvider>>;
  taskModels?: Partial<Record<AiTaskId, string>>;
  claudeText?: string;
  claudeVision?: string;
  claudeCodeText?: string;
  claudeCodeVision?: string;
  codexText?: string;
  openaiText?: string;
  openaiVision?: string;
  minimaxText?: string;
  minimaxVision?: string;
  customText?: string;
  customVision?: string;
  whisper?: WhisperModelId;
  minimaxText2Video?: string;
  minimaxImg2Video?: string;
  higgsfieldText2Image?: string;
  higgsfieldImg2Video?: string;
};

export type ModelOption = { id: string; label: string; hint?: string };

export const AI_MODEL_CATALOG = {
  textProvider: [
    { id: "claude", label: "Claude (Anthropic)" },
    { id: "claude-code", label: "Claude Code (suscripción · local)" },
    { id: "codex", label: "Codex local (ChatGPT)" },
    { id: "openai", label: "OpenAI" },
    { id: "minimax", label: "MiniMax M3 (texto + visión)" },
    { id: "custom", label: "Personalizado (OpenAI-compatible)" },
  ] as ModelOption[],
  mediaProvider: [
    { id: "minimax", label: "MiniMax", hint: "Texto→vídeo · Imagen→vídeo" },
    { id: "higgsfield", label: "Higgsfield", hint: "Texto→imagen · Imagen→vídeo" },
  ] as ModelOption[],
  claudeText: [
    { id: "claude-sonnet-5", label: "Claude Sonnet 5", hint: "Recomendado — JSON y montaje" },
    { id: "claude-opus-4-8", label: "Claude Opus 4.8", hint: "Máxima calidad" },
    { id: "claude-haiku-4-5", label: "Claude Haiku 4.5", hint: "Rápido y económico" },
  ] as ModelOption[],
  claudeVision: [
    { id: "claude-sonnet-5", label: "Claude Sonnet 5" },
    { id: "claude-opus-4-8", label: "Claude Opus 4.8" },
    { id: "claude-haiku-4-5", label: "Claude Haiku 4.5" },
  ] as ModelOption[],
  claudeCodeText: [
    { id: "sonnet", label: "Claude Sonnet", hint: "Recomendado — equilibrio calidad/límites" },
    { id: "opus", label: "Claude Opus", hint: "Máxima calidad · consume más suscripción" },
    { id: "haiku", label: "Claude Haiku", hint: "Rápido" },
  ] as ModelOption[],
  /** Vacío: el CLI de Claude Code no acepta imágenes por stdin — usa otro proveedor para visión. */
  claudeCodeVision: [] as ModelOption[],
  codexText: [] as ModelOption[],
  codexVision: [] as ModelOption[],
  openaiText: [
    { id: "gpt-4.1", label: "GPT-4.1", hint: "Recomendado" },
    { id: "gpt-4.1-mini", label: "GPT-4.1 mini", hint: "Más rápido" },
    { id: "gpt-4o", label: "GPT-4o" },
    { id: "o4-mini", label: "o4-mini", hint: "Razonamiento ligero" },
  ] as ModelOption[],
  openaiVision: [
    { id: "gpt-4.1", label: "GPT-4.1" },
    { id: "gpt-4.1-mini", label: "GPT-4.1 mini" },
    { id: "gpt-4o", label: "GPT-4o" },
  ] as ModelOption[],
  minimaxText: [
    { id: "MiniMax-M3", label: "MiniMax M3", hint: "Recomendado — agente y JSON" },
    { id: "MiniMax-M2.7", label: "MiniMax M2.7" },
    { id: "MiniMax-M2.7-highspeed", label: "M2.7 Highspeed", hint: "Más rápido" },
    { id: "MiniMax-M2.5", label: "MiniMax M2.5" },
  ] as ModelOption[],
  minimaxVision: [
    { id: "MiniMax-M3", label: "MiniMax M3", hint: "Multimodal imagen" },
    { id: "MiniMax-M2.7", label: "MiniMax M2.7" },
  ] as ModelOption[],
  /** Vacío = modelo en texto libre (ver CUSTOM_MODEL_SUGGESTIONS) */
  customText: [] as ModelOption[],
  customVision: [] as ModelOption[],
  whisper: [
    { id: "tiny", label: "Whisper tiny", hint: "~75 MB · menos preciso" },
    { id: "base", label: "Whisper base", hint: "~145 MB" },
    { id: "small", label: "Whisper small", hint: "~465 MB · recomendado" },
    { id: "medium", label: "Whisper medium", hint: "~1.5 GB · más preciso" },
  ] as ModelOption[],
  minimaxText2Video: [
    { id: "MiniMax-Hailuo-2.3", label: "Hailuo 2.3", hint: "M3 — calidad" },
    { id: "MiniMax-Hailuo-2.3-Fast", label: "Hailuo 2.3 Fast", hint: "Más rápido" },
    { id: "MiniMax-Hailuo-02", label: "Hailuo 02", hint: "Legacy" },
    { id: "T2V-01", label: "T2V-01" },
  ] as ModelOption[],
  minimaxImg2Video: [
    { id: "MiniMax-Hailuo-2.3", label: "Hailuo 2.3" },
    { id: "MiniMax-Hailuo-2.3-Fast", label: "Hailuo 2.3 Fast" },
    { id: "MiniMax-Hailuo-02", label: "Hailuo 02" },
    { id: "I2V-01", label: "I2V-01" },
  ] as ModelOption[],
  higgsfieldText2Image: [
    { id: "flux-pro/kontext/max/text-to-image", label: "Flux Pro Kontext Max", hint: "Máxima calidad" },
    { id: "flux-pro/kontext/text-to-image", label: "Flux Pro Kontext", hint: "Equilibrado" },
  ] as ModelOption[],
  higgsfieldImg2Video: [
    { id: "dop-turbo", label: "DoP Turbo", hint: "Rápido — recomendado" },
    { id: "dop-standard", label: "DoP Standard", hint: "Más detalle" },
    { id: "dop-lite", label: "DoP Lite", hint: "Económico" },
  ] as ModelOption[],
} as const;

/** Sugerencias para el datalist del proveedor personalizado (no es un catálogo cerrado). */
export const CUSTOM_MODEL_SUGGESTIONS: ModelOption[] = [
  { id: "llama3.3", label: "llama3.3", hint: "Ollama" },
  { id: "qwen2.5:14b", label: "qwen2.5:14b", hint: "Ollama" },
  { id: "gemma3:12b", label: "gemma3:12b", hint: "Ollama · visión" },
  { id: "llava", label: "llava", hint: "Ollama · visión" },
  { id: "deepseek-chat", label: "deepseek-chat", hint: "DeepSeek" },
  { id: "llama-3.3-70b-versatile", label: "llama-3.3-70b-versatile", hint: "Groq" },
  { id: "mistral-large-latest", label: "mistral-large-latest", hint: "Mistral" },
  { id: "gemini-2.5-flash", label: "gemini-2.5-flash", hint: "Gemini · visión" },
  { id: "gemini-2.5-pro", label: "gemini-2.5-pro", hint: "Gemini · visión" },
  { id: "anthropic/claude-sonnet-4.5", label: "anthropic/claude-sonnet-4.5", hint: "OpenRouter" },
  { id: "openai/gpt-4.1", label: "openai/gpt-4.1", hint: "OpenRouter" },
  { id: "grok-4", label: "grok-4", hint: "xAI" },
];

const DEFAULTS = {
  textProvider: "claude" as AiTextProvider,
  mediaProvider: "minimax" as MediaProvider,
  claudeText: "claude-sonnet-5",
  claudeVision: "claude-sonnet-5",
  claudeCodeText: "sonnet",
  claudeCodeVision: "",
  codexText: "",
  openaiText: "gpt-4.1",
  openaiVision: "gpt-4.1",
  minimaxText: "MiniMax-M3",
  minimaxVision: "MiniMax-M3",
  customText: "",
  customVision: "",
  whisper: "small" as WhisperModelId,
  minimaxText2Video: "MiniMax-Hailuo-2.3",
  minimaxImg2Video: "MiniMax-Hailuo-2.3",
  higgsfieldText2Image: "flux-pro/kontext/max/text-to-image",
  higgsfieldImg2Video: "dop-turbo",
};

/**
 * IDs de modelo obsoletos que quedaron guardados en configs/env antiguos y que
 * ya no existen en la API. Se remapean a los actuales para no romper llamadas.
 */
const DEPRECATED_MODEL_ALIASES: Record<string, string> = {
  "claude-sonnet-4-6": "claude-sonnet-5",
  "claude-opus-4-6": "claude-opus-4-8",
  "claude-sonnet-4-5": "claude-sonnet-5",
  "claude-opus-4-5": "claude-opus-4-8",
};

/** Traduce un ID de modelo obsoleto a su equivalente actual (o lo deja igual). */
export function migrateModelId(id: string): string {
  return DEPRECATED_MODEL_ALIASES[id] ?? id;
}

function envTextProvider(): AiTextProvider | undefined {
  const v = process.env.AI_TEXT_PROVIDER;
  return v === "openai" || v === "claude" || v === "claude-code" || v === "codex" || v === "minimax" || v === "custom" ? v : undefined;
}

function envMediaProvider(): MediaProvider | undefined {
  const v = process.env.AI_MEDIA_PROVIDER;
  return v === "minimax" || v === "higgsfield" ? v : undefined;
}

export function getResolvedAiModels(): Required<Omit<AiModelsPreferences, "taskProviders" | "taskModels">> & {
  taskProviders: Partial<Record<AiTaskId, AiTextProvider>>;
  taskModels: Partial<Record<AiTaskId, string>>;
} {
  const prefs = readConfig().preferences ?? {};
  const ai = prefs.aiModels ?? {};
  const legacyProvider = prefs.aiTextProvider ?? envTextProvider() ?? DEFAULTS.textProvider;
  // Precedencia: Ajustes (config.json) → .env → default. Así lo que el usuario cambia en la UI siempre manda.
  const env = (k: string) => process.env[k]?.trim() || undefined;

  return {
    textProvider: ai.textProvider ?? legacyProvider,
    mediaProvider: ai.mediaProvider ?? envMediaProvider() ?? DEFAULTS.mediaProvider,
    taskProviders: ai.taskProviders ?? {},
    taskModels: ai.taskModels ?? {},
    claudeText: ai.claudeText ?? env("CLAUDE_TEXT_MODEL") ?? DEFAULTS.claudeText,
    claudeVision: ai.claudeVision ?? env("CLAUDE_VISION_MODEL") ?? DEFAULTS.claudeVision,
    claudeCodeText: ai.claudeCodeText ?? env("CLAUDE_CODE_TEXT_MODEL") ?? DEFAULTS.claudeCodeText,
    claudeCodeVision: ai.claudeCodeVision ?? DEFAULTS.claudeCodeVision,
    codexText: ai.codexText ?? env("CODEX_TEXT_MODEL") ?? DEFAULTS.codexText,
    openaiText: ai.openaiText ?? env("OPENAI_TEXT_MODEL") ?? DEFAULTS.openaiText,
    openaiVision: ai.openaiVision ?? env("OPENAI_VISION_MODEL") ?? DEFAULTS.openaiVision,
    minimaxText: ai.minimaxText ?? env("MINIMAX_TEXT_MODEL") ?? DEFAULTS.minimaxText,
    minimaxVision: ai.minimaxVision ?? env("MINIMAX_VISION_MODEL") ?? DEFAULTS.minimaxVision,
    customText: ai.customText ?? env("LLM_MODEL") ?? env("CUSTOM_TEXT_MODEL") ?? DEFAULTS.customText,
    customVision: ai.customVision ?? env("LLM_VISION_MODEL") ?? env("CUSTOM_VISION_MODEL") ?? ai.customText ?? env("LLM_MODEL") ?? DEFAULTS.customVision,
    whisper: ai.whisper ?? (env("WHISPER_MODEL") as WhisperModelId | undefined) ?? DEFAULTS.whisper,
    minimaxText2Video: ai.minimaxText2Video ?? env("MINIMAX_MODEL") ?? DEFAULTS.minimaxText2Video,
    minimaxImg2Video: ai.minimaxImg2Video ?? env("MINIMAX_IMG2VID_MODEL") ?? DEFAULTS.minimaxImg2Video,
    higgsfieldText2Image: ai.higgsfieldText2Image ?? DEFAULTS.higgsfieldText2Image,
    higgsfieldImg2Video: ai.higgsfieldImg2Video ?? DEFAULTS.higgsfieldImg2Video,
  };
}

export function getTextProvider(): AiTextProvider {
  return getResolvedAiModels().textProvider;
}

export function getMediaProvider(): MediaProvider {
  return getResolvedAiModels().mediaProvider;
}

export const CUSTOM_MODEL_MISSING = "Configura el modelo del proveedor personalizado en Ajustes → IA (p.ej. llama3.3).";

export function resolveTextModel(provider?: AiTextProvider): string {
  const m = getResolvedAiModels();
  const p = provider ?? m.textProvider;
  if (p === "openai") return m.openaiText;
  if (p === "minimax") return m.minimaxText;
  if (p === "custom") return m.customText;
  if (p === "claude-code") return m.claudeCodeText;
  if (p === "codex") return m.codexText;
  return migrateModelId(m.claudeText);
}

export function resolveVisionModel(provider?: AiTextProvider): string {
  const m = getResolvedAiModels();
  const p = provider ?? m.textProvider;
  if (p === "openai") return m.openaiVision;
  if (p === "minimax") return m.minimaxVision;
  if (p === "custom") return m.customVision;
  if (p === "claude-code") return m.claudeCodeVision;
  if (p === "codex") return "";
  return migrateModelId(m.claudeVision);
}

/**
 * Respeta la asignación de la tarea. Una conexión o capacidad ausente se informa
 * al usuario; nunca se cambia de proveedor o cuenta de consumo automáticamente.
 */
export function resolveTaskProvider(task: AiTaskId): AiTextProvider {
  const m = getResolvedAiModels();
  const wanted = m.taskProviders[task] ?? m.textProvider;
  return wanted; // Never silently switch provider or billing account.
}

export function resolveTaskModel(task: AiTaskId): { provider: AiTextProvider; model: string } {
  const m = getResolvedAiModels();
  const wanted = m.taskProviders[task] ?? m.textProvider;
  const provider = resolveTaskProvider(task);
  const override = m.taskModels[task];
  // El modelo fijado por tarea pertenece al proveedor asignado explícitamente.
  if (override && provider === wanted) return { provider, model: migrateModelId(override) };
  const model = task === "vision"
    ? resolveVisionModel(provider)
    : resolveTextModel(provider);
  return { provider, model };
}

export { getMinimaxApiBase } from "./llmConfig.js";

function providerLabel(p: AiTextProvider): string {
  if (p === "openai") return "OpenAI";
  if (p === "minimax") return "MiniMax";
  if (p === "custom") return getProviderCreds("custom").name;
  if (p === "claude-code") return "Claude Code";
  if (p === "codex") return "Codex local";
  return "Claude";
}

export function textModelKey(p: AiTextProvider): keyof typeof AI_MODEL_CATALOG {
  if (p === "openai") return "openaiText";
  if (p === "minimax") return "minimaxText";
  if (p === "custom") return "customText";
  if (p === "claude-code") return "claudeCodeText";
  if (p === "codex") return "codexText";
  return "claudeText";
}

export function visionModelKey(p: AiTextProvider): keyof typeof AI_MODEL_CATALOG {
  if (p === "openai") return "openaiVision";
  if (p === "minimax") return "minimaxVision";
  if (p === "custom") return "customVision";
  if (p === "claude-code") return "claudeCodeVision";
  if (p === "codex") return "codexVision";
  return "claudeVision";
}

export function modelLabel(category: keyof typeof AI_MODEL_CATALOG, id: string): string {
  if (category === "codexText" && !id) return "Predeterminado de Codex";
  return AI_MODEL_CATALOG[category].find(o => o.id === id)?.label ?? (id || "(sin modelo)");
}

/** Estado por proveedor para la UI (tarjetas de Ajustes, wizard, pickers). */
export function getProvidersStatus() {
  const active = getResolvedAiModels();
  return PROVIDER_DEFS.map(def => {
    const creds = getProviderCreds(def.id);
    const textModel = def.id === "custom" ? active.customText : resolveTextModel(def.id);
    const visionModel = def.id === "custom" ? active.customVision : resolveVisionModel(def.id);
    return {
      id: def.id,
      label: def.label,
      vendor: def.vendor,
      desc: def.desc,
      docUrl: def.docUrl,
      kind: def.kind,
      freeModel: def.freeModel,
      keyOptional: def.keyOptional,
      name: creds.name,
      configured: creds.configured,
      capabilities: providerCapabilities(creds, textModel),
      hasKey: Boolean(creds.apiKey),
      keySource: creds.keySource,
      keyMask: maskKey(creds.keySource === "env" ? null : creds.apiKey),
      baseUrl: creds.baseUrl,
      baseUrlSource: creds.baseUrlSource,
      defaultBaseUrl: def.defaultBaseUrl,
      baseUrlPresets: def.baseUrlPresets ?? [],
      textModel,
      visionModel,
      models: {
        text: AI_MODEL_CATALOG[textModelKey(def.id)],
        vision: AI_MODEL_CATALOG[visionModelKey(def.id)],
      },
      suggestions: def.id === "custom" ? CUSTOM_MODEL_SUGGESTIONS : undefined,
      /** Estado del CLI local (solo claude-code): instalado, versión y error de detección */
      cli: def.id === "codex" ? codexCliStatusSync() : def.kind === "claude-cli" ? claudeCliStatusSync() : undefined,
      supportsVision: def.id !== "codex" && def.id !== "claude-code",
    };
  });
}

export type ProviderStatus = ReturnType<typeof getProvidersStatus>[number];

/** true si el proveedor activo (predeterminado) tiene credenciales suficientes. */
export function isTextProviderReady(): boolean {
  return getProviderCreds(getTextProvider()).configured;
}

export function getAiModelsStatus() {
  const active = getResolvedAiModels();
  const tp = active.textProvider;

  const taskIds: AiTaskId[] = ["chat", "montaje", "graficos", "elementos", "textos", "vision"];
  const tasks: Record<string, { provider: AiTextProvider; model: string; label: string; ready: boolean }> = {};
  for (const id of taskIds) {
    const { provider, model } = resolveTaskModel(id);
    const cat = id === "vision" ? visionModelKey(provider) : textModelKey(provider);
    tasks[id] = {
      provider,
      model,
      ready: getProviderCreds(provider).configured && !(id === "vision" && (provider === "codex" || provider === "claude-code")),
      label: `${providerLabel(provider)} · ${modelLabel(cat, model)}`,
    };
  }

  return {
    catalog: AI_MODEL_CATALOG,
    active,
    tasks,
    providers: getProvidersStatus(),
    textProviderReady: isTextProviderReady(),
    labels: {
      text: `${providerLabel(tp)} · ${modelLabel(textModelKey(tp), resolveTextModel(tp))}`,
      vision: `${providerLabel(resolveTaskProvider("vision"))} · ${modelLabel(visionModelKey(resolveTaskProvider("vision")), resolveTaskModel("vision").model)}`,
      media: modelLabel("mediaProvider", active.mediaProvider),
      whisper: modelLabel("whisper", active.whisper),
      minimaxT2v: modelLabel("minimaxText2Video", active.minimaxText2Video),
      minimaxI2v: modelLabel("minimaxImg2Video", active.minimaxImg2Video),
      higgsfieldT2i: modelLabel("higgsfieldText2Image", active.higgsfieldText2Image),
      higgsfieldI2v: modelLabel("higgsfieldImg2Video", active.higgsfieldImg2Video),
    },
  };
}
