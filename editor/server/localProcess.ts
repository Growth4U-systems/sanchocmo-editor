import { spawn, execFile } from "node:child_process";

export async function runLocalProcess(bin: string, args: string[], opts: {
  cwd: string; env: NodeJS.ProcessEnv; input: string; signal?: AbortSignal; timeoutMs: number;
}): Promise<string> {
  opts.signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd: opts.cwd, env: opts.env, stdio: ["pipe", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32" });
    let output = "";
    let failure: Error | undefined;
    const stop = (err: Error) => {
      if (failure) return;
      failure = err;
      if (child.pid && process.platform === "win32") execFile("taskkill", ["/pid", String(child.pid), "/T", "/F"], () => child.kill("SIGKILL"));
      else { try { if (child.pid) process.kill(-child.pid, "SIGKILL"); } catch { child.kill("SIGKILL"); } }
    };
    const abort = () => stop(new DOMException("Solicitud cancelada", "AbortError"));
    const timer = setTimeout(() => stop(new Error("El CLI superó el tiempo de espera.")), opts.timeoutMs);
    const cleanup = () => { clearTimeout(timer); opts.signal?.removeEventListener("abort", abort); };
    opts.signal?.addEventListener("abort", abort, { once: true });
    if (opts.signal?.aborted) abort();
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      output += chunk;
      if (Buffer.byteLength(output) > 4 * 1024 * 1024) stop(new Error("La respuesta del CLI supera el tamaño permitido."));
    });
    child.stderr.resume(); // Never echo diagnostics that may contain secrets.
    child.stdin.on("error", () => {});
    child.on("error", () => { cleanup(); reject(new Error("No se pudo iniciar el CLI.")); });
    child.on("close", code => {
      cleanup();
      if (failure) reject(failure);
      else if (code !== 0) reject(new Error("El CLI no pudo completar la solicitud. Comprueba sesión, cuota y conexión."));
      else resolve(output);
    });
    child.stdin.end(opts.input);
  });
}
