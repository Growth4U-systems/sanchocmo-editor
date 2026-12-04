import type { AiTextProvider } from "./userDataService.js";

const PROVIDER_NAMES: Record<AiTextProvider, string> = {
  claude: "Claude (Anthropic)",
  "claude-code": "Claude Code (local)",
  codex: "Codex local",
  openai: "OpenAI",
  minimax: "MiniMax",
  custom: "el proveedor personalizado",
};

export function isAuthErrorMessage(msg: string): boolean {
  const m = msg.toLowerCase();
  return (
    m.includes("authentication_error")
    || m.includes("invalid x-api-key")
    || m.includes("incorrect api key")
    || m.includes("invalid_api_key")
    || /\b401\b/.test(m)
  );
}

/**
 * Clasificación de errores de IA (T12 item 5, "errores tipados" — antes el log
 * (`aiLog.ts` → `IaActivityPanel.tsx`) solo distinguía ok/cancelado/fallo
 * genérico, con el mensaje crudo como único detalle; para entender SIN leer el
 * mensaje completo si un fallo fue "arregla tu API key" vs "espera y
 * reintenta" vs "sin conexión", hace falta una categoría, no solo texto libre.
 * Reutilizado tanto para el código HTTP de respuesta (`httpStatusForAiError`)
 * como para el tipo guardado en cada entrada del log.
 */
export type AiErrorType = "auth" | "quota" | "network" | "other";

export function classifyAiError(err: unknown): AiErrorType {
  const msg = err instanceof Error ? err.message : String(err);
  if (isAuthErrorMessage(msg) || msg.includes("no es válida")) return "auth";
  if (
    msg.includes("credit balance") || msg.includes("billing")
    || /\b429\b/.test(msg) || /rate.?limit/i.test(msg) || /quota/i.test(msg)
  ) return "quota";
  if (/ECONNREFUSED|fetch failed|ENOTFOUND|ETIMEDOUT/i.test(msg)) return "network";
  return "other";
}

export function formatAiProviderError(provider: AiTextProvider, err: unknown, displayName?: string): Error {
  const raw = err instanceof Error ? err.message : String(err);
  const name = displayName ?? PROVIDER_NAMES[provider];

  if (isAuthErrorMessage(raw)) {
    return new Error(
      `La API key de ${name} no es válida. `
      + "Ve a ⚙ Ajustes → IA, corrige la key o cambia el proveedor de texto.",
    );
  }

  if (raw.includes("credit balance") || raw.includes("billing")) {
    return new Error(
      `Sin crédito en ${name}. Revisa tu cuenta o cambia de proveedor en Ajustes → IA.`,
    );
  }

  return new Error(raw.length > 280 ? `${raw.slice(0, 280)}…` : raw);
}

export function httpStatusForAiError(err: unknown): number {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("Falta ") && msg.includes("API")) return 503;
  if (msg.startsWith("Configura ")) return 503;
  switch (classifyAiError(err)) {
    case "auth": return 401;
    case "network": return 502;
    default: return 500;
  }
}
