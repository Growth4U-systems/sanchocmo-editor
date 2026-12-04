/**
 * Fuente única de verdad para credenciales y metadatos de los proveedores LLM.
 *
 * Orden de resolución de cada valor: overrides (petición) → config.json (Ajustes) → .env → default.
 * La UI gana sobre .env para que lo que el usuario cambie en Ajustes tenga efecto siempre;
 * `keySource`/`baseUrlSource` permiten a la UI indicar de dónde sale cada valor.
 */
import { readConfig, type AiTextProvider } from "./userDataService.js";
import { codexCliStatusSync } from "./codexCliService.js";
import { claudeCliStatusSync } from "./claudeCliService.js";

export type ValueSource = "override" | "config" | "env" | "default" | "none";

export type ProviderCreds = {
  provider: AiTextProvider;
  apiKey: string | null;
  keySource: ValueSource;
  baseUrl: string;
  baseUrlSource: ValueSource;
  /** Nombre a mostrar (custom: el que ponga el usuario) */
  name: string;
  /** true si el proveedor tiene lo mínimo para funcionar */
  configured: boolean;
};

export type ProviderDef = {
  id: AiTextProvider;
  label: string;
  vendor: string;
  desc: string;
  docUrl?: string;
  kind: "anthropic" | "openai-compatible" | "claude-cli" | "codex-cli";
  /** true = modelo en texto libre (sin catálogo cerrado) */
  freeModel: boolean;
  /** true = puede funcionar sin API key (Ollama, LM Studio…) */
  keyOptional: boolean;
  defaultBaseUrl?: string;
  baseUrlPresets?: { label: string; url: string; hint?: string }[];
  envKey?: string;
  envBaseUrl?: string;
};

export const CUSTOM_BASE_URL_PRESETS: NonNullable<ProviderDef["baseUrlPresets"]> = [
  { label: "Ollama (local)", url: "http://localhost:11434/v1", hint: "Sin API key" },
  { label: "LM Studio (local)", url: "http://localhost:1234/v1", hint: "Sin API key" },
  { label: "OpenRouter", url: "https://openrouter.ai/api/v1" },
  { label: "Groq", url: "https://api.groq.com/openai/v1" },
  { label: "DeepSeek", url: "https://api.deepseek.com/v1" },
  { label: "Mistral", url: "https://api.mistral.ai/v1" },
  { label: "Together", url: "https://api.together.xyz/v1" },
  { label: "xAI (Grok)", url: "https://api.x.ai/v1" },
  { label: "Google Gemini (OpenAI-compat)", url: "https://generativelanguage.googleapis.com/v1beta/openai" },
];

export const PROVIDER_DEFS: ProviderDef[] = [
  {
    id: "claude",
    label: "Claude",
    vendor: "Anthropic",
    desc: "Recomendado para montaje y JSON fiable (tool-use nativo).",
    docUrl: "https://console.anthropic.com/settings/keys",
    kind: "anthropic",
    freeModel: false,
    keyOptional: false,
    envKey: "ANTHROPIC_API_KEY",
    envBaseUrl: "ANTHROPIC_BASE_URL",
  },
  {
    id: "claude-code",
    label: "Claude Code",
    vendor: "Tu suscripción",
    desc: "Usa el CLI `claude` logueado en este equipo — sin API key, con tu suscripción Pro/Max. Solo local · experimental.",
    docUrl: "https://claude.com/claude-code",
    kind: "claude-cli",
    freeModel: false,
    keyOptional: true,
  },
  {
    id: "codex",
    label: "Codex local",
    vendor: "OpenAI · ChatGPT",
    desc: "Usa tu sesión local de ChatGPT en Codex. Texto y propuestas de edición; referencias visuales con otro proveedor. Consume los límites de tu cuenta.",
    docUrl: "https://developers.openai.com/codex/cli",
    kind: "codex-cli",
    freeModel: true,
    keyOptional: true,
  },
  {
    id: "openai",
    label: "OpenAI",
    vendor: "GPT",
    desc: "Texto y visión con los modelos GPT.",
    docUrl: "https://platform.openai.com/api-keys",
    kind: "openai-compatible",
    freeModel: false,
    keyOptional: false,
    defaultBaseUrl: "https://api.openai.com/v1",
    envKey: "OPENAI_API_KEY",
    envBaseUrl: "OPENAI_BASE_URL",
  },
  {
    id: "minimax",
    label: "MiniMax",
    vendor: "M3 / Hailuo",
    desc: "Una sola key para texto, visión y generación de vídeo.",
    docUrl: "https://platform.minimax.io/",
    kind: "openai-compatible",
    freeModel: false,
    keyOptional: false,
    defaultBaseUrl: "https://api.minimax.io/v1",
    envKey: "MINIMAX_API_KEY",
    envBaseUrl: "MINIMAX_API_BASE",
  },
  {
    id: "custom",
    label: "Personalizado",
    vendor: "OpenAI-compatible",
    desc: "Ollama, LM Studio, OpenRouter, Groq, DeepSeek, Gemini… cualquier endpoint /v1/chat/completions.",
    kind: "openai-compatible",
    freeModel: true,
    keyOptional: true,
    baseUrlPresets: CUSTOM_BASE_URL_PRESETS,
    envKey: "LLM_API_KEY",
    envBaseUrl: "LLM_BASE_URL",
  },
];

export function getProviderDef(provider: AiTextProvider): ProviderDef {
  const def = PROVIDER_DEFS.find(p => p.id === provider);
  if (!def) throw new Error(`Proveedor desconocido: ${provider}`);
  return def;
}

export function isAiTextProvider(v: unknown): v is AiTextProvider {
  return v === "claude" || v === "claude-code" || v === "codex" || v === "openai" || v === "minimax" || v === "custom";
}

/** Normaliza una base URL OpenAI-compatible: sin barra final; MiniMax acepta con o sin /v1. */
export function normalizeBaseUrl(url: string | undefined, def?: ProviderDef): string | undefined {
  const t = url?.trim().replace(/\/+$/, "");
  if (!t) return undefined;
  if (def?.id === "minimax" && !/\/v1$/.test(t)) return `${t}/v1`;
  return t;
}

function clean(v: string | undefined | null): string | undefined {
  const t = v?.trim();
  return t ? t : undefined;
}

function legacyKey(provider: AiTextProvider): string | undefined {
  const cfg = readConfig();
  if (provider === "codex" || provider === "claude-code") return undefined;
  if (provider === "claude") return clean(cfg.anthropicKey);
  if (provider === "openai") return clean(cfg.openaiKey);
  if (provider === "minimax") return clean(cfg.minimaxKey);
  return clean(cfg.llm?.custom?.apiKey);
}

export type CredsOverrides = { apiKey?: string; baseUrl?: string; name?: string };

export function getProviderCreds(provider: AiTextProvider, overrides: CredsOverrides = {}): ProviderCreds {
  const def = getProviderDef(provider);
  const cfg = readConfig();
  const llm = cfg.llm?.[provider] as { baseUrl?: string; name?: string } | undefined;

  let apiKey: string | null = null;
  let keySource: ValueSource = "none";
  const envKey = def.envKey ? clean(process.env[def.envKey]) : undefined;
  if (clean(overrides.apiKey)) { apiKey = clean(overrides.apiKey)!; keySource = "override"; }
  else if (legacyKey(provider)) { apiKey = legacyKey(provider)!; keySource = "config"; }
  else if (envKey) { apiKey = envKey; keySource = "env"; }

  let baseUrl: string | undefined;
  let baseUrlSource: ValueSource = "none";
  const envBase = def.envBaseUrl ? clean(process.env[def.envBaseUrl]) : undefined;
  if (normalizeBaseUrl(overrides.baseUrl, def)) { baseUrl = normalizeBaseUrl(overrides.baseUrl, def); baseUrlSource = "override"; }
  else if (normalizeBaseUrl(llm?.baseUrl, def)) { baseUrl = normalizeBaseUrl(llm?.baseUrl, def); baseUrlSource = "config"; }
  else if (normalizeBaseUrl(envBase, def)) { baseUrl = normalizeBaseUrl(envBase, def); baseUrlSource = "env"; }
  else if (def.defaultBaseUrl) { baseUrl = def.defaultBaseUrl; baseUrlSource = "default"; }

  const name = clean(overrides.name)
    ?? (provider === "custom" ? clean(cfg.llm?.custom?.name) ?? clean(process.env.LLM_NAME) : undefined)
    ?? def.label;

  const configured = provider === "custom"
    ? Boolean(baseUrl)
    : provider === "codex"
      ? codexCliStatusSync().compatible && codexCliStatusSync().authenticated
    : provider === "claude-code"
      ? (claudeCliStatusSync().installed && !!claudeCliStatusSync().authenticated && !!claudeCliStatusSync().compatible)
      : Boolean(apiKey);

  return { provider, apiKey, keySource, baseUrl: baseUrl ?? "", baseUrlSource, name, configured };
}

export function getMinimaxApiBase(): string {
  return getProviderCreds("minimax").baseUrl.replace(/\/v1$/, "");
}

export function maskKey(key?: string | null): string | undefined {
  if (!key) return undefined;
  return `****${key.slice(-4)}`;
}
