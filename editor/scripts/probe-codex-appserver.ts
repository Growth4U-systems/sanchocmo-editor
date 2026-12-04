/** Offline protocol probe, isolated CODEX_HOME; never copies credentials or starts a turn. */
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codexEnvironment } from "../server/codexCliService.js";
async function main() {
  const dir = await mkdtemp(join(tmpdir(), "aieditor-appserver-probe-"));
  const bin = process.env.AIEDITOR_CODEX_BIN ?? "codex";
  const child = spawn(bin, ["app-server", "--stdio"], { cwd: dir, env: { ...codexEnvironment(), CODEX_HOME: dir }, stdio: ["pipe", "pipe", "pipe"] });
  let buffer = ""; let seq = 0;
  const waiting = new Map<number, { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void }>();
  child.stdout.on("data", data => {
    buffer += data.toString(); const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
    for (const line of lines) { try { const o = JSON.parse(line); const pending = waiting.get(o.id); if (!pending) continue;
      waiting.delete(o.id); if (o.error) pending.reject(new Error(o.error.message)); else pending.resolve(o.result);
    } catch { /* protocol notifications do not contain test results */ } }
  });
  child.stderr.resume();
  const request = (method: string, params: unknown) => new Promise<Record<string, unknown>>((resolve, reject) => {
    const id = ++seq; const timer = setTimeout(() => { waiting.delete(id); reject(new Error(`${method}: timeout`)); }, 8000);
    waiting.set(id, { resolve: v => { clearTimeout(timer); resolve(v); }, reject: e => { clearTimeout(timer); reject(e); } });
    child.stdin.write(JSON.stringify({ id, method, params }) + "\n");
  });
  child.on("error", e => { for (const p of waiting.values()) p.reject(e); waiting.clear(); });
  try {
    const init = await request("initialize", { clientInfo: { name: "aieditor_probe", version: "1" }, capabilities: { experimentalApi: true } });
    child.stdin.write('{"method":"initialized"}\n');
    const models = await request("model/list", {});
    const thread = await request("thread/start", { cwd: dir, approvalPolicy: "never", sandbox: "read-only", ephemeral: true,
      dynamicTools: [{ name: "aieditor_probe", description: "Read-only test tool; never executed by this probe", inputSchema: { type: "object", properties: {} } }] });
    console.log(JSON.stringify({ protocol: "initialized", userAgent: init.userAgent, modelsListed: Array.isArray(models.data) ? models.data.length : null,
      dynamicToolRegistration: Boolean(thread.thread), authenticatedTurn: "not-tested", decision: "Keep codex exec: App Server authentication/isolation and dynamic tool turns need separate validation." }, null, 2));
  } finally { child.kill("SIGTERM"); await new Promise<void>(r => child.once("close", () => r())); await rm(dir, { recursive: true, force: true }); }
}
void main().catch(e => { console.error(e.message); process.exitCode = 1; });
