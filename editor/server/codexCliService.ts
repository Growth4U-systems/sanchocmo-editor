import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type CodexCliStatus = {
  installed: boolean;
  compatible: boolean;
  authenticated: boolean;
  authMethod: "chatgpt" | "api-key" | "unknown";
  bin: string | null;
  version: string | null;
  error?: string;
};

/** Terminal failures must not trigger generateJson's paid/repeated retries. */
export class CodexCliError extends Error {
  readonly retryable = false;
}

type Command = { bin: string; prefixArgs?: string[] };
type Options = { command?: Command; timeoutMs?: number; maxOutputBytes?: number; probeTimeoutMs?: number };
type ChatOptions = { model: string; prompt: string; jsonMode?: boolean; signal?: AbortSignal };

/** Preserve local auth lookup, not API keys or credentials from AIEditor's .env. */
export function codexEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  const allowed = /^(PATH|PATHEXT|HOME|USERPROFILE|APPDATA|LOCALAPPDATA|SYSTEMROOT|WINDIR|COMSPEC|TEMP|TMP|TMPDIR|LANG|LC_ALL|CODEX_HOME)$/i;
  for (const [key, value] of Object.entries(process.env)) if (allowed.test(key)) env[key] = value;
  return env;
}

function candidates(): Command[] {
  const explicit = process.env.AIEDITOR_CODEX_BIN?.trim();
  const executable = (bin: string): Command => /\.m?js$/i.test(bin)
    ? { bin: process.execPath, prefixArgs: [bin] }
    : { bin };
  if (explicit) return [executable(explicit)];
  const names = process.platform === "win32" ? ["codex.exe"] : ["codex"];
  const fallbacks = [
    path.join(os.homedir(), ".local/bin/codex"),
    "/opt/homebrew/bin/codex", "/usr/local/bin/codex",
    "/Applications/Codex.app/Contents/Resources/codex",
    "/Applications/ChatGPT.app/Contents/Resources/codex",
  ];
  // npm's Windows .cmd shim needs a shell. Invoke its JS entry point with Node instead.
  if (process.platform === "win32") {
    for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
      if (dir) fallbacks.push(path.join(dir, "node_modules/@openai/codex/bin/codex.js"));
    }
  }
  return [...names.map(executable), ...fallbacks.filter(p => existsSync(p)).map(executable)];
}

const EMPTY: CodexCliStatus = {
  installed: false, compatible: false, authenticated: false, authMethod: "unknown", bin: null, version: null,
};

function friendlyError(raw: string): CodexCliError {
  if (/rate.?limit|usage.?limit|quota|limit reached|credits/i.test(raw)) {
    return new CodexCliError("Codex ha alcanzado su límite de uso. Espera o elige otro proveedor en Ajustes → IA; no se cambiará automáticamente a una API de pago.");
  }
  if (/login|logged|auth|unauthorized|401|token.*expired/i.test(raw)) {
    return new CodexCliError("Configura la sesión de Codex: ejecuta `codex login` en una terminal e inicia sesión con ChatGPT. Después vuelve a comprobar la conexión.");
  }
  // Do not echo raw CLI diagnostics: they can contain prompts, tokens or local paths.
  return new CodexCliError("Codex no pudo completar la respuesta. Comprueba la conexión, el modelo y la versión del CLI en Ajustes → IA.");
}

/** Isolated instance also permits subprocess tests without touching the user's session. */
export function createCodexCliService(options: Options = {}) {
  let cached: CodexCliStatus | null = null;
  let cachedAt = 0;
  let detecting: Promise<CodexCliStatus> | null = null;
  let command: Command | undefined;
  let running = false;
  const timeoutMs = options.timeoutMs ?? Math.max(30_000, Number(process.env.LLM_TIMEOUT_MS) || 240_000);
  const maxOutputBytes = options.maxOutputBytes ?? 4 * 1024 * 1024;

  const probe = (cmd: Command, args: string[]) => new Promise<{ ok: boolean; text: string }>(resolve => {
    execFile(cmd.bin, [...(cmd.prefixArgs ?? []), ...args], {
      env: codexEnvironment(), cwd: os.tmpdir(), timeout: options.probeTimeoutMs ?? 8000,
      maxBuffer: 256 * 1024, windowsHide: true,
    }, (err, stdout, stderr) => resolve({ ok: !err, text: `${stdout}\n${stderr}`.trim() }));
  });

  async function detect(force = false): Promise<CodexCliStatus> {
    if (detecting) return detecting;
    if (cached && !force && Date.now() - cachedAt < 15_000) return cached;
    detecting = (async () => {
      for (const candidate of options.command ? [options.command] : candidates()) {
        const version = await probe(candidate, ["--version"]);
        if (!version.ok) continue;
        const help = await probe(candidate, ["exec", "--help"]);
        const compatible = help.ok && ["--ignore-user-config", "--ephemeral", "--output-schema", "--json"].every(flag => help.text.includes(flag));
        const auth = await probe(candidate, ["login", "status"]);
        const authMethod = /logged in using chatgpt/i.test(auth.text) ? "chatgpt"
          : /logged in using.*api|api key/i.test(auth.text) ? "api-key" : "unknown";
        command = candidate;
        return {
          ...EMPTY, installed: true, compatible, authenticated: auth.ok && authMethod === "chatgpt", authMethod,
          bin: candidate.prefixArgs?.[0] ?? candidate.bin,
          version: version.text.match(/codex-cli\s+[\w.+-]+/)?.[0] ?? "Codex instalado",
          ...(!compatible ? { error: "Actualiza Codex CLI: esta versión no admite la ejecución aislada requerida por AIEditor." }
            : authMethod === "api-key" ? { error: "Codex tiene sesión con API key. Esta conexión requiere ChatGPT: ejecuta `codex login`. Para pagar por API, usa la tarjeta OpenAI." }
              : !auth.ok || authMethod !== "chatgpt" ? { error: "Inicia sesión con ChatGPT ejecutando `codex login` y vuelve a comprobar." } : {}),
        };
      }
      command = undefined;
      return { ...EMPTY, error: "No se encontró Codex. Instala Codex CLI, ejecuta `codex login` y vuelve a comprobar. También puedes indicar AIEDITOR_CODEX_BIN en el entorno del servidor." };
    })();
    try { cached = await detecting; cachedAt = Date.now(); return cached; }
    finally { detecting = null; }
  }

  function status(): CodexCliStatus {
    if (!cached || Date.now() - cachedAt >= 15_000) void detect().catch(() => {});
    return cached ?? { ...EMPTY, error: "Comprobando instalación y sesión de Codex…" };
  }

  async function chat(opts: ChatOptions): Promise<string> {
    opts.signal?.throwIfAborted();
    if (running) throw new CodexCliError("Codex ya está trabajando en otra solicitud. Espera a que termine o cancélala.");
    running = true;
    let dir: string | undefined;
    try {
      const state = await detect(true);
      opts.signal?.throwIfAborted();
      if (!state.compatible || !state.authenticated || !command) throw new CodexCliError(state.error ?? "Configura Codex en Ajustes → IA.");
      dir = await mkdtemp(path.join(os.tmpdir(), "aieditor-codex-"));
      const schema = path.join(dir, "response.schema.json");
      // A fixed strict envelope works with all existing task payloads (whose props are open-ended).
      await writeFile(schema, JSON.stringify({ type: "object", properties: { result: { type: "string" } }, required: ["result"], additionalProperties: false }), { mode: 0o600 });
      const config = [
        'forced_login_method="chatgpt"', 'model_provider="openai"', 'approval_policy="never"',
        'web_search="disabled"', "project_doc_max_bytes=0", 'history.persistence="none"',
        "features.shell_tool=false", "features.unified_exec=false", "features.multi_agent=false",
        "features.plugins=false", "features.remote_plugin=false", "features.memories=false",
        "features.shell_snapshot=false", "features.code_mode=false", "features.code_mode_host=false",
        "apps._default.enabled=false",
      ];
      const args = [
        ...(command.prefixArgs ?? []), "exec", "--ignore-user-config", "--ephemeral", "--skip-git-repo-check",
        "--sandbox", "read-only", "--color", "never", "--json", "--output-schema", schema,
        ...config.flatMap(value => ["-c", value]),
        ...(opts.model.trim() ? ["--model", opts.model.trim()] : []), "-",
      ];
      const prompt = `${opts.prompt}\n\nDevuelve el resultado final dentro del campo string "result" del esquema de salida.${opts.jsonMode ? " El string debe contener el objeto JSON solicitado, válido y sin markdown." : " El string debe contener el texto solicitado."} Usa exclusivamente el contexto recibido; no ejecutes herramientas ni leas archivos.`;
      const output = await new Promise<string>((resolve, reject) => {
        const child = spawn(command!.bin, args, {
          env: codexEnvironment(), cwd: dir, stdio: ["pipe", "pipe", "pipe"], windowsHide: true,
          detached: process.platform !== "win32",
        });
        let buffer = "";
        let bytes = 0;
        let final = "";
        let completed = false;
        let failure: Error | undefined;
        let stderr = "";
        const stop = (error: Error) => {
          if (failure) return;
          failure = error;
          // npm installations wrap the native CLI in Node: terminate the whole tree.
          if (child.pid && process.platform === "win32") {
            execFile("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true }, () => child.kill("SIGKILL"));
          } else {
            try { if (child.pid) process.kill(-child.pid, "SIGKILL"); }
            catch { child.kill("SIGKILL"); }
          }
        };
        const abort = () => stop(new DOMException("Solicitud cancelada", "AbortError"));
        const timer = setTimeout(() => stop(new CodexCliError("Codex ha superado el tiempo de espera. Reintenta o elige otro proveedor.")), timeoutMs);
        opts.signal?.addEventListener("abort", abort, { once: true });
        if (opts.signal?.aborted) abort();
        const cleanup = () => { clearTimeout(timer); opts.signal?.removeEventListener("abort", abort); };
        const line = (value: string) => {
          if (!value.trim() || failure) return;
          try {
            const event = JSON.parse(value) as { type?: string; error?: { message?: string }; message?: string; item?: { type?: string; text?: string } };
            if (event.type === "turn.failed" || event.type === "error") stop(friendlyError(event.error?.message ?? event.message ?? ""));
            if (event.type === "turn.completed") completed = true;
            if (event.type === "item.completed" && event.item?.type === "agent_message") final = event.item.text ?? "";
            if (event.item && ["command_execution", "file_change", "mcp_tool_call", "web_search"].includes(event.item.type ?? "")) {
              stop(new CodexCliError("Codex intentó usar herramientas externas. AIEditor ha detenido la solicitud."));
            }
          } catch { stop(new CodexCliError("Codex devolvió eventos ilegibles. Actualiza el CLI y vuelve a intentarlo.")); }
        };
        child.stdout.setEncoding("utf8");
        child.stdout.on("data", (chunk: string) => {
          bytes += Buffer.byteLength(chunk);
          if (bytes > maxOutputBytes) return stop(new CodexCliError("La respuesta de Codex supera el tamaño permitido. Divide la solicitud."));
          buffer += chunk;
          const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
          for (const value of lines) line(value);
        });
        child.stderr.on("data", (chunk: Buffer) => { stderr = (stderr + chunk.toString()).slice(-4096); });
        child.stdin.on("error", () => { /* EPIPE: close/error below provides the authoritative result. */ });
        child.on("error", () => { cleanup(); reject(new CodexCliError("No se pudo iniciar Codex. Comprueba su instalación.")); });
        child.on("close", code => {
          cleanup(); line(buffer);
          if (failure) return reject(failure);
          if (code !== 0) return reject(friendlyError(stderr));
          if (!completed || !final) return reject(new CodexCliError("Codex terminó sin una respuesta completa."));
          resolve(final);
        });
        child.stdin.end(prompt);
      });
      try {
        const envelope: unknown = JSON.parse(output);
        if (!envelope || typeof envelope !== "object" || !("result" in envelope) || typeof envelope.result !== "string" || !envelope.result.trim()) throw new Error();
        if (opts.jsonMode) {
          const value: unknown = JSON.parse(envelope.result);
          if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
          return JSON.stringify(value);
        }
        return envelope.result;
      } catch { throw new CodexCliError("Codex devolvió una respuesta que no cumple el formato solicitado. Prueba una instrucción más concreta."); }
    } finally {
      try { if (dir) await rm(dir, { recursive: true, force: true }); }
      finally { running = false; }
    }
  }

  return { detect, status, chat };
}

const service = createCodexCliService();
export const detectCodexCli = service.detect;
export const codexCliStatusSync = service.status;
export const codexCliChat = service.chat;
