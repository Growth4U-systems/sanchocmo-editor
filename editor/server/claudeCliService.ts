import { mkdtemp, rm } from "node:fs/promises";
import { codexEnvironment } from "./codexCliService.js";
import { runLocalProcess } from "./localProcess.js";
import { llmRequestContext } from "./llmRequestContext.js";
/**
 * Proveedor "Claude Code (local)" — usa el CLI `claude` instalado y logueado en
 * la máquina del usuario, heredando su sesión (y por tanto su suscripción
 * Pro/Max) sin necesidad de API key.
 *
 * IMPORTANTE: es una vía LOCAL y experimental para uso personal. Anthropic no
 * permite que apps de terceros ofrezcan el login de claude.ai a sus usuarios;
 * la vía oficial para distribuir es que cada usuario ponga su propia API key.
 */
import { execFile } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

export function claudeEnvironment(): NodeJS.ProcessEnv {
  // macOS Keychain identifies the login account via USER/LOGNAME.
  const username = os.userInfo().username;
  return { ...codexEnvironment(), USER: username, LOGNAME: username };
}
class ClaudeCliError extends Error { readonly retryable = false; }

const CLI_TIMEOUT_MS = Math.max(60_000, Number(process.env.LLM_TIMEOUT_MS) || 240_000);

/** Rutas típicas donde vive el binario cuando el proceso no hereda el PATH del shell (launcher, doble clic). */
const FALLBACK_PATHS = [
  path.join(os.homedir(), ".local", "bin", "claude"),
  path.join(os.homedir(), ".claude", "local", "claude"),
  "/opt/homebrew/bin/claude",
  "/usr/local/bin/claude",
];

export type ClaudeCliStatus = {
  installed: boolean;
  authenticated?: boolean;
  compatible?: boolean;
  /** Ruta o comando con el que se invoca el binario */
  bin: string | null;
  version: string | null;
  /** Último error de detección (para diagnóstico en la UI) */
  error?: string;
};

let cached: ClaudeCliStatus | null = null;
let cachedAt = 0;
let running = false;
let detecting: Promise<ClaudeCliStatus> | null = null;

function tryVersion(bin: string): Promise<string | null> {
  return new Promise(resolve => {
    execFile(bin, ["--version"], { timeout: 8_000 }, (err, stdout) => {
      resolve(err ? null : stdout.trim() || "instalado");
    });
  });
}

/** Detecta el CLI (con caché). `force` re-detecta, p.ej. tras instalarlo. */
export async function detectClaudeCli(force = false): Promise<ClaudeCliStatus> {
  if (cached && !force && Date.now() - cachedAt < 15_000) return cached;
  if (detecting) return detecting;
  detecting = (async () => {
    const candidates = ["claude", ...FALLBACK_PATHS.filter(p => fs.existsSync(p))];
    for (const bin of candidates) {
      const version = await tryVersion(bin);
      if (version) {
        const probe = (args: string[]) => new Promise<string>(resolve => execFile(bin, args, { env: claudeEnvironment(), timeout: 8000, maxBuffer: 256 * 1024 }, (err, stdout) => resolve(err ? "" : stdout)));
        const help = await probe(["--help"]);
        const compatible = ["--restricted", "--tools", "--no-session-persistence"].every(flag => help.includes(flag));
        let authenticated = false;
        try { const auth = JSON.parse(await probe(["auth", "status", "--json"])); authenticated = auth.loggedIn === true && ["claude.ai", "oauth"].includes(auth.authMethod); } catch { /* unknown auth remains unavailable */ }
        cachedAt = Date.now();
        cached = { installed: true, bin, version, compatible, authenticated,
          ...(!compatible ? { error: "Actualiza Claude Code para usar ejecución restringida." } : !authenticated ? { error: "Inicia sesión con claude auth login y vuelve a comprobar." } : {}) };
        return cached;
      }
    }
    cached = {
      installed: false,
      bin: null,
      version: null,
      error: "No se encontró el comando `claude`. Instálalo: npm install -g @anthropic-ai/claude-code (o https://claude.com/claude-code) y reinicia el servidor.",
    };
    return cached;
  })();
  const out = await detecting;
  detecting = null;
  return out;
}

/** Estado según la última detección (sin bloquear). Lanza la detección si aún no se hizo. */
export function claudeCliStatusSync(): ClaudeCliStatus {
  if (!cached) {
    void detectClaudeCli().catch(() => {});
    return { installed: false, bin: null, version: null, error: "Detectando el CLI de Claude Code…" };
  }
  if (Date.now() - cachedAt > 15_000) void detectClaudeCli().catch(() => {});
  return cached;
}

// Detección temprana al arrancar el servidor para que la UI tenga el estado real.
void detectClaudeCli().catch(() => {});

function friendlyCliError(raw: string): Error {
  const m = raw.toLowerCase();
  if (m.includes("not logged in") || m.includes("please run /login") || m.includes("invalid api key") || m.includes("please log in") || m.includes("oauth")) {
    return new ClaudeCliError(
      "Claude Code no tiene sesión iniciada. Abre una terminal, ejecuta `claude` e inicia sesión con tu cuenta (suscripción Pro/Max); después vuelve a intentarlo.",
    );
  }
  if (m.includes("rate limit") || m.includes("limit reached") || m.includes("usage limit")) {
    return new ClaudeCliError(
      "Has alcanzado el límite de uso de tu suscripción de Claude. Espera un rato o cambia de proveedor en ⚙ Ajustes → IA.",
    );
  }
  return new ClaudeCliError("Claude Code no completó la solicitud. Comprueba la sesión, el modelo y los límites de tu cuenta.");
}

export type ClaudeCliChatOpts = {
  model: string;
  prompt: string;
  jsonMode?: boolean;
};

/**
 * Llamada one-shot al CLI en modo print (`claude -p --output-format json`).
 * El prompt entra por stdin (evita límites de argv con prompts largos).
 * Se limpia ANTHROPIC_API_KEY del entorno hijo para forzar la sesión de la
 * suscripción (si quedara la key, el CLI facturaría por API).
 */
export async function claudeCliChat(opts: ClaudeCliChatOpts): Promise<string> {
  let status = await detectClaudeCli();
  // Re-detecta si falló: el usuario puede haber instalado el CLI con el servidor ya arrancado.
  if (!status.installed) status = await detectClaudeCli(true);
  if (!status.installed || !status.bin) {
    throw new ClaudeCliError(status.error ?? "Claude Code no está instalado.");
  }

  if (!status.compatible || !status.authenticated) throw new ClaudeCliError(status.error ?? "Configura Claude Code.");
  if (running) throw new ClaudeCliError("Claude Code ya está trabajando en otra solicitud.");
  running = true;
  let dir: string | undefined;
  try {
    dir = await mkdtemp(path.join(os.tmpdir(), "aieditor-claude-"));
    const args = ["-p", "--output-format", "json", "--model", opts.model,
      "--max-turns", "1", "--strict-mcp-config", "--restricted", "--tools", "",
      "--no-session-persistence", "--settings", '{"disableAllHooks":true}'];
    const prompt = opts.prompt + "\nResponde directamente sin herramientas." + (opts.jsonMode ? " Devuelve únicamente JSON válido." : "");
    const output = await runLocalProcess(status.bin!, args, { cwd: dir, env: claudeEnvironment(), input: prompt,
      signal: llmRequestContext.getStore(), timeoutMs: CLI_TIMEOUT_MS });
    const parsed = JSON.parse(output) as { is_error?: boolean; result?: string; subtype?: string };
    if (parsed.is_error || parsed.subtype !== "success") throw friendlyCliError(parsed.result ?? "Claude no completó la solicitud.");
    if (!parsed.result?.trim()) throw new ClaudeCliError("Claude Code no devolvió contenido.");
    return parsed.result;
  } finally {
    running = false;
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}
