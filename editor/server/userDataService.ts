import fs from "fs";
import {
  DIRS,
  WORKSPACE_DIR,
  ensureWorkspaceStructure,
  refreshWorkspace,
} from "./workspaceService.js";

export { WORKSPACE_DIR as USER_DATA_DIR, DIRS, ensureWorkspaceStructure as ensureUserDataDir, refreshWorkspace } from "./workspaceService.js";

export function getConfigFile(): string {
  return DIRS.config;
}

export function isFirstRun(): boolean {
  return !fs.existsSync(DIRS.config);
}

/**
 * Proveedores de texto/visión.
 * - claude: API Anthropic (SDK oficial, baseUrl opcional para proxies)
 * - claude-code: CLI `claude` local con la sesión/suscripción del usuario (sin API key; experimental)
 * - openai: API OpenAI (baseUrl opcional)
 * - minimax: MiniMax (API OpenAI-compatible)
 * - custom: cualquier endpoint OpenAI-compatible (Ollama, LM Studio, OpenRouter, Groq, DeepSeek, Gemini…)
 */
export type AiTextProvider = "claude" | "claude-code" | "codex" | "openai" | "minimax" | "custom";

/** Ajustes por proveedor LLM (las keys de claude/openai/minimax viven en los campos legacy de UserConfig). */
export type LlmProviderSettings = {
  claude?: { baseUrl?: string };
  /** Sin ajustes propios: el CLI usa la sesión local. Reservado por simetría. */
  "claude-code"?: Record<string, never>;
  codex?: Record<string, never>;
  openai?: { baseUrl?: string };
  minimax?: { baseUrl?: string };
  custom?: { name?: string; baseUrl?: string; apiKey?: string };
};
export type MediaProvider = "minimax" | "higgsfield";

export type AiTaskId = "montaje" | "graficos" | "elementos" | "textos" | "vision" | "chat";

export type AiModelsPreferences = {
  textProvider?: AiTextProvider;
  mediaProvider?: MediaProvider;
  /** Proveedor por tarea (vacío = usar textProvider) */
  taskProviders?: Partial<Record<AiTaskId, AiTextProvider>>;
  /** Modelo por tarea (vacío = modelo por defecto del proveedor) */
  taskModels?: Partial<Record<AiTaskId, string>>;
  claudeText?: string;
  claudeVision?: string;
  /** Alias de modelo para el CLI de Claude Code (sonnet | opus | haiku) */
  claudeCodeText?: string;
  claudeCodeVision?: string;
  codexText?: string;
  openaiText?: string;
  openaiVision?: string;
  minimaxText?: string;
  minimaxVision?: string;
  /** Modelo libre del proveedor personalizado (p.ej. llama3.3, deepseek-chat) */
  customText?: string;
  customVision?: string;
  whisper?: "tiny" | "base" | "small" | "medium";
  minimaxText2Video?: string;
  minimaxImg2Video?: string;
  higgsfieldText2Image?: string;
  higgsfieldImg2Video?: string;
};

export type UserConfig = {
  anthropicKey?: string;
  openaiKey?: string;
  minimaxKey?: string;
  /** Formato KEY_ID:KEY_SECRET desde cloud.higgsfield.ai */
  higgsfieldCredentials?: string;
  /** API key de HeyGen (avatares) — app.heygen.com → API */
  heygenKey?: string;
  /** Base URL / nombre / key del proveedor personalizado y base URLs opcionales */
  llm?: LlmProviderSettings;
  brand?: {
    name?: string;
    tagline?: string;
    web?: string;
    logo?: string;
    primary?: string;
    secondary?: string;
    accent?: string;
    teal?: string;
    charcoal?: string;
    beige?: string;
    cream?: string;
    white?: string;
  };
    preferences?: {
    fps?: number;
    defaultResolution?: string;
    autoSave?: boolean;
    autoSaveIntervalMs?: number;
    aiTextProvider?: AiTextProvider;
    aiModels?: AiModelsPreferences;
    keybindings?: Record<string, string>;
    onboardingDone?: boolean;
  };
};

/** Fusiona `llm` por proveedor; un string vacío borra el campo. */
function mergeLlm(existing?: LlmProviderSettings, partial?: LlmProviderSettings): LlmProviderSettings | undefined {
  if (!partial) return existing;
  const out: Record<string, Record<string, string | undefined>> = { ...(existing as Record<string, Record<string, string>> | undefined) };
  for (const [provider, values] of Object.entries(partial)) {
    if (!values) continue;
    const merged: Record<string, string | undefined> = { ...(out[provider] ?? {}) };
    for (const [k, v] of Object.entries(values as Record<string, string | undefined>)) {
      if (v === undefined) continue;
      if (typeof v === "string" && v.trim() === "") delete merged[k];
      else if (typeof v === "string") merged[k] = k === "baseUrl" ? v.trim().replace(/\/+$/, "") : v.trim();
      else merged[k] = v;
    }
    out[provider] = merged;
  }
  return out as LlmProviderSettings;
}

export function readConfig(): UserConfig {
  const configFile = getConfigFile();
  if (!fs.existsSync(configFile)) return {};
  try {
    return JSON.parse(fs.readFileSync(configFile, "utf-8")) as UserConfig;
  } catch {
    return {};
  }
}

export function writeConfig(partial: UserConfig): UserConfig {
  ensureWorkspaceStructure();
  const configFile = getConfigFile();
  const existing = readConfig();
  // Un campo ausente no es «borrar»: sin esto, guardar Ajustes sin reescribir una key la eliminaba.
  const defined = Object.fromEntries(Object.entries(partial).filter(([, v]) => v !== undefined)) as UserConfig;
  const merged: UserConfig = {
    ...existing,
    ...defined,
    llm: mergeLlm(existing.llm, partial.llm),
    brand: { ...existing.brand, ...partial.brand },
    preferences: {
      ...existing.preferences,
      ...partial.preferences,
      aiModels: { ...existing.preferences?.aiModels, ...partial.preferences?.aiModels },
    },
  };
  fs.writeFileSync(configFile, JSON.stringify(merged, null, 2), { encoding: "utf-8", mode: 0o600 });
  try { fs.chmodSync(configFile, 0o600); } catch { /* Windows / FS sin permisos POSIX */ }
  return merged;
}

// Inicializar estructura al importar
refreshWorkspace(WORKSPACE_DIR);
