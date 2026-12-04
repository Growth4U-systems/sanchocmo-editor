import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
process.env.USER_DATA_DIR = path.join(os.tmpdir(), `aieditor-execution-${process.pid}`);
process.env.AI_MOCK = "0";
let provider: typeof import("../server/aiProvider");
let agent: typeof import("../server/agentService");
let execution: typeof import("../server/aiExecution");
let context: typeof import("../server/llmRequestContext");
let config: typeof import("../server/userDataService");
let server: http.Server;
let baseUrl: string;
let mode = "text";
const requests: { url: string; body: Record<string, unknown> }[] = [];
before(async () => {
  provider = await import("../server/aiProvider"); agent = await import("../server/agentService");
  execution = await import("../server/aiExecution"); context = await import("../server/llmRequestContext"); config = await import("../server/userDataService");
  await fs.mkdir(process.env.USER_DATA_DIR!, { recursive: true });
  server = http.createServer((req, res) => {
    let raw = ""; req.on("data", c => { raw += c; }); req.on("end", () => {
      const body = JSON.parse(raw); requests.push({ url: req.url!, body });
      const reply = (status: number, data: unknown) => { res.writeHead(status, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };
      if (mode === "hold") return;
      if (mode === "quota") return reply(429, { error: { message: "quota exhausted" } });
      if (req.url === "/v1/chat/completions") {
        if ("max_tokens" in body) return reply(400, { error: { message: "Use max_completion_tokens" } });
        return reply(200, { choices: [{ message: { content: "Propuesta", tool_calls: [] } }] });
      }
      const output = mode === "tools" ? [{ type: "reasoning", id: "rs_1", encrypted_content: "opaque", summary: [] },
        { type: "function_call", call_id: "call_1", name: "getClip", arguments: '{"clipId":"a"}' }] :
        [{ type: "message", role: "assistant", content: [{ type: "output_text", text: mode === "json" ? (requests.length === 1 ? '{"n":"bad"}' : '{"n":2}') : "OK" }] }];
      reply(200, { status: "completed", output, usage: { input_tokens: 12, output_tokens: 3 } });
    });
  });
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`;
  config.writeConfig({ openaiKey: "test-key", llm: { openai: { baseUrl }, custom: { baseUrl } }, preferences: { aiModels: { textProvider: "openai", taskProviders: { chat: "openai" }, taskModels: { chat: "test-model" } } } });
});
after(async () => { server.closeAllConnections(); server.close(); await fs.rm(process.env.USER_DATA_DIR!, { recursive: true, force: true }); });
test("OpenAI usa Responses sin almacenamiento y registra tokens", async () => {
  mode = "text"; requests.length = 0;
  assert.equal(await provider.generateText("Hola", { provider: "openai", model: "test-model" }), "OK");
  assert.equal(requests[0].url, "/v1/responses"); assert.equal(requests[0].body.store, false);
  const { getAiLog } = await import("../server/aiLog");
  assert.equal(getAiLog()[0].usage?.inputTokens, 12); assert.equal(getAiLog()[0].usage?.costUsd, null);
});
test("Responses conserva llamadas, outputs y razonamiento cifrado en la siguiente vuelta", async () => {
  mode = "tools"; requests.length = 0;
  const input = { projectState: { totalSec: 1, clips: [] }, tools: [{ name: "getClip", description: "read", input_schema: { type: "object" } }], messages: [{ role: "user" as const, content: "Consulta a" }] };
  const step = await agent.agentStep(input);
  assert.equal(step.toolCalls[0].id, "call_1");
  mode = "text";
  await agent.agentStep({ ...input, messages: [...input.messages, { role: "assistant", toolCalls: step.toolCalls, responseOutput: step.responseOutput }, { role: "tool", results: [{ id: "call_1", name: "getClip", content: '{"ok":true}' }] }] });
  const sent = requests[1].body.input as Record<string, unknown>[];
  assert.ok(sent.some(i => i.encrypted_content === "opaque"));
  assert.ok(sent.some(i => i.type === "function_call_output" && i.call_id === "call_1"));
});
test("cuota no dispara reparaciones JSON ni fallback", async () => {
  mode = "quota"; requests.length = 0;
  await assert.rejects(provider.generateJson("JSON", { provider: "openai", model: "test-model" }), /429/);
  assert.equal(requests.length, 1);
});
test("reparación de esquema devuelve el error al mismo proveedor", async () => {
  mode = "json"; requests.length = 0;
  const result = await provider.generateJson("JSON", { provider: "openai", model: "test-model", validate: value => {
    const o = value as { n: unknown }; if (typeof o.n !== "number") throw new Error("n debe ser número"); return o.n;
  } });
  assert.equal(result, 2); assert.equal(requests.length, 2); assert.match(String(requests[1].body.input), /n debe ser número/);
});
test("proveedor y modelo permanecen fijados entre vueltas", async () => {
  const id = "pinned-run-123";
  const route = await execution.withAiRun(id, "chat", async () => execution.runRoute("chat"));
  config.writeConfig({ preferences: { aiModels: { taskProviders: { chat: "custom" }, taskModels: { chat: "second" } } } });
  const next = await execution.withAiRun(id, "chat", async () => execution.runRoute("chat"));
  assert.deepEqual(next, route);
  config.writeConfig({ preferences: { aiModels: { taskProviders: { chat: "openai" }, taskModels: { chat: "test-model" } } } });
});
test("se propaga AbortSignal a Responses y se libera la plaza", async () => {
  mode = "hold"; const ctrl = new AbortController();
  const promise = provider.generateText("Hola", { provider: "openai", model: "test-model", signal: ctrl.signal });
  setTimeout(() => ctrl.abort(), 40);
  await assert.rejects(promise, e => e instanceof Error && e.name === "AbortError");
  assert.equal(execution.aiQueueStatus().active, 0);
});
test("cancelar en cola impide empezar el trabajo y conserva las plazas activas", async () => {
  let release!: () => void; const gate = new Promise<void>(r => { release = r; });
  const a = execution.withAiCall(() => gate), b = execution.withAiCall(() => gate);
  const ctrl = new AbortController(); let ran = false;
  const pending = context.llmRequestContext.run(ctrl.signal, () => execution.withAiCall(async () => { ran = true; }));
  ctrl.abort(); await assert.rejects(pending); assert.equal(ran, false); assert.equal(execution.aiQueueStatus().queued, 0);
  release(); await Promise.all([a, b]); assert.equal(execution.aiQueueStatus().active, 0);
});
test("chat compatible comparte adaptación max_completion_tokens", async () => {
  mode = "text"; requests.length = 0;
  config.writeConfig({ preferences: { aiModels: { taskProviders: { chat: "custom" }, taskModels: { chat: "compatible-tools" } } } });
  await agent.agentStep({ projectState: { totalSec: 1, clips: [] }, tools: [{ name: "getClip", description: "read", input_schema: { type: "object" } }], messages: [{ role: "user", content: "Hola" }] });
  assert.equal(requests.length, 2); assert.equal(requests[1].body.max_completion_tokens, 8000);
});
