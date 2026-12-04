/** Tareas IA con proveedor/modelo configurables */

// "textos" (POST /api/generar) se retiró del catálogo visible: no tiene ningún
// llamador en la UI hoy. El endpoint de servidor se deja intacto por si se
// reactiva más adelante (p.ej. botón ✨ "Reescribir con IA" en el Inspector).
export type AiTaskId = "montaje" | "graficos" | "elementos" | "vision" | "chat";

export type AiTextProvider = "claude" | "claude-code" | "codex" | "openai" | "minimax" | "custom";

export const IA_TEXT_TASKS: {
  id: AiTaskId;
  icon: string;
  title: string;
  where: string;
  usesVision?: boolean;
}[] = [
  { id: "chat", icon: "💬", title: "Chat del agente", where: "IA → Chat" },
  { id: "montaje", icon: "🎬", title: "Montar vídeo", where: "IA → Montar proyecto" },
  { id: "graficos", icon: "✨", title: "Gráficos", where: "IA → Añadir a la escena" },
  { id: "elementos", icon: "🧩", title: "Elementos", where: "Añadir → Mis elementos" },
  { id: "vision", icon: "👁", title: "Referencias visuales", where: "Análisis de imágenes", usesVision: true },
];

export const IA_MEDIA_MODES = [
  { id: "minimaxText2Video" as const, icon: "🎬", title: "Texto → Vídeo", provider: "MiniMax" },
  { id: "minimaxImg2Video" as const, icon: "🖼", title: "Imagen → Vídeo (MiniMax)", provider: "MiniMax" },
  { id: "higgsfieldText2Image" as const, icon: "🎨", title: "Texto → Imagen", provider: "Higgsfield" },
  { id: "higgsfieldImg2Video" as const, icon: "✨", title: "Imagen → Vídeo (Higgsfield)", provider: "Higgsfield" },
];

export function textModelCatalogKey(provider: AiTextProvider, vision: boolean): string {
  if (provider === "openai") return vision ? "openaiVision" : "openaiText";
  if (provider === "minimax") return vision ? "minimaxVision" : "minimaxText";
  if (provider === "custom") return vision ? "customVision" : "customText";
  if (provider === "codex") return vision ? "codexVision" : "codexText";
  if (provider === "claude-code") return vision ? "claudeCodeVision" : "claudeCodeText";
  return vision ? "claudeVision" : "claudeText";
}

/** Estado de un proveedor tal y como lo devuelve GET /api/ai/models → providers[] */
export type ProviderStatus = {
  id: AiTextProvider;
  label: string;
  vendor: string;
  desc: string;
  docUrl?: string;
  kind: "anthropic" | "openai-compatible" | "claude-cli" | "codex-cli";
  freeModel: boolean;
  keyOptional: boolean;
  name: string;
  configured: boolean;
  supportsVision?: boolean;
  capabilities?: { adapter: { text: string; json: string; tools: string; vision: string; streaming: string; cancellation: string }; textTest: { checkedAt: number; model: string; ms: number } | null };
  hasKey: boolean;
  keySource: "override" | "config" | "env" | "default" | "none";
  keyMask?: string;
  baseUrl: string;
  baseUrlSource: "override" | "config" | "env" | "default" | "none";
  defaultBaseUrl?: string;
  baseUrlPresets: { label: string; url: string; hint?: string }[];
  textModel: string;
  visionModel: string;
  models: { text: { id: string; label: string; hint?: string }[]; vision: { id: string; label: string; hint?: string }[] };
  suggestions?: { id: string; label: string; hint?: string }[];
  /** Estado del CLI local (solo claude-code) */
  cli?: { installed: boolean; bin: string | null; version: string | null; authenticated?: boolean; compatible?: boolean; authMethod?: "chatgpt" | "api-key" | "unknown"; error?: string };
};

/** Lista estática de respaldo cuando /api/ai/models aún no ha respondido. */
export const FALLBACK_PROVIDERS: Pick<ProviderStatus, "id" | "label" | "vendor" | "desc" | "freeModel" | "keyOptional">[] = [
  { id: "claude", label: "Claude", vendor: "Anthropic", desc: "Recomendado para montaje y JSON fiable.", freeModel: false, keyOptional: false },
  { id: "claude-code", label: "Claude Code", vendor: "Tu suscripción", desc: "CLI local con tu suscripción Pro/Max — sin API key. Experimental.", freeModel: false, keyOptional: true },
  { id: "codex", label: "Codex local", vendor: "OpenAI · ChatGPT", desc: "Usa tu sesión de ChatGPT en Codex para texto y propuestas de edición.", freeModel: true, keyOptional: true },
  { id: "openai", label: "OpenAI", vendor: "GPT", desc: "Texto y visión con los modelos GPT.", freeModel: false, keyOptional: false },
  { id: "minimax", label: "MiniMax", vendor: "M3 / Hailuo", desc: "Una sola key para texto, visión y vídeo.", freeModel: false, keyOptional: false },
  { id: "custom", label: "Personalizado", vendor: "OpenAI-compatible", desc: "Ollama, LM Studio, OpenRouter, Groq, DeepSeek, Gemini…", freeModel: true, keyOptional: true },
];

export function providerDisplayName(id: AiTextProvider, providers?: Pick<ProviderStatus, "id" | "name" | "label">[] | null): string {
  const p = providers?.find(x => x.id === id);
  if (p) return p.name || p.label;
  return FALLBACK_PROVIDERS.find(x => x.id === id)?.label ?? id;
}
