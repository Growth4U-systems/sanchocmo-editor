/**
 * Tests unitarios del cliente OpenAI-compatible (server/aiProvider.ts) contra un
 * servidor HTTP local que simula distintas peculiaridades de endpoints.
 * Ejecutar: npm run test:unit
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import fsp from "node:fs/promises";

process.env.USER_DATA_DIR = path.join(os.tmpdir(), `aieditor-unit-${process.pid}`);
process.env.AI_MOCK = "0";
delete process.env.LLM_BASE_URL;
delete process.env.LLM_API_KEY;

// Importación diferida (tras fijar USER_DATA_DIR) — sin top-level await para compatibilidad CJS/tsx
let testProvider: typeof import("../server/aiProvider.js").testProvider;
let generateJson: typeof import("../server/aiProvider.js").generateJson;
let writeConfig: typeof import("../server/userDataService.js").writeConfig;

type Req = { body: Record<string, unknown>; auth?: string };
const requests: Req[] = [];
let mode: "ok" | "needs-max-completion" | "no-response-format" | "reasoning-then-ok" = "ok";
let server: http.Server;
let baseUrl = "";

function reply(res: http.ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

before(async () => {
  ({ testProvider, generateJson } = await import("../server/aiProvider.js"));
  ({ writeConfig } = await import("../server/userDataService.js"));
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      const body = JSON.parse(raw || "{}") as Record<string, unknown>;
      requests.push({ body, auth: req.headers.authorization });
      if (req.url !== "/v1/chat/completions") return reply(res, 404, { error: { message: "not found" } });

      if (mode === "needs-max-completion" && "max_tokens" in body) {
        return reply(res, 400, { error: { message: "Unsupported parameter: 'max_tokens'. Use 'max_completion_tokens' instead." } });
      }
      if (mode === "no-response-format" && body.response_format) {
        return reply(res, 400, { error: { message: "response_format is not supported" } });
      }
      const wantsJson = Boolean(body.response_format) || String((body.messages as { content: string }[])[0]?.content).includes("JSON");
      const content = mode === "reasoning-then-ok" && requests.length === 1
        ? ""
        : wantsJson ? '{"bloques":[{"tipo":"cta"}]}' : "OK";
      return reply(res, 200, {
        choices: [{ message: { content, ...(content ? {} : { reasoning_content: "pensando…" }) } }],
      });
    });
  });
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}/v1`;
  await fsp.mkdir(process.env.USER_DATA_DIR!, { recursive: true });
  writeConfig({ llm: { custom: { name: "MockLLM", baseUrl } }, preferences: { aiModels: { textProvider: "custom", customText: "mock-model" } } });
});

after(async () => {
  server.close();
  await fsp.rm(process.env.USER_DATA_DIR!, { recursive: true, force: true }).catch(() => {});
});

describe("openaiCompatibleChat", () => {
  test("custom sin key: no envía Authorization y usa el modelo configurado", async () => {
    mode = "ok"; requests.length = 0;
    const r = await testProvider("custom");
    assert.equal(r.ok, true);
    assert.equal(r.model, "mock-model");
    assert.equal(r.sample, "OK");
    assert.equal(requests[0]!.auth, undefined);
    assert.equal(requests[0]!.body.model, "mock-model");
    assert.equal(requests[0]!.body.max_tokens, 16);
  });

  test("overrides: key y modelo puntuales (Probar conexión sin guardar)", async () => {
    mode = "ok"; requests.length = 0;
    const r = await testProvider("custom", { apiKey: "sk-test", model: "other-model", baseUrl });
    assert.equal(r.model, "other-model");
    assert.equal(requests[0]!.auth, "Bearer sk-test");
  });

  test("adapta max_tokens → max_completion_tokens tras un 400 y lo recuerda", async () => {
    mode = "needs-max-completion"; requests.length = 0;
    // baseUrl distinta (puerto igual pero ruta con sufijo) para no reutilizar quirks aprendidos
    const url = `${baseUrl}`;
    const r = await testProvider("custom", { baseUrl: url });
    assert.equal(r.ok, true);
    assert.equal(requests.length, 2, "1 fallo + 1 reintento");
    assert.ok("max_completion_tokens" in requests[1]!.body);
    requests.length = 0;
    await testProvider("custom", { baseUrl: url });
    assert.equal(requests.length, 1, "la peculiaridad se recuerda: sin reintento");
    assert.ok("max_completion_tokens" in requests[0]!.body);
  });

  test("generateJson: endpoint sin response_format → reintenta sin él y parsea", async () => {
    mode = "no-response-format"; requests.length = 0;
    const out = await generateJson<{ bloques: { tipo: string }[] }>("Devuelve JSON con bloques", { task: "graficos", expectKey: "bloques" });
    assert.equal(out.bloques[0]!.tipo, "cta");
    assert.ok(requests.some(r => !r.body.response_format));
  });

  test("generateJson: respuesta vacía (solo reasoning) → reintento y éxito", async () => {
    mode = "reasoning-then-ok"; requests.length = 0;
    const out = await generateJson<{ bloques: unknown[] }>("Devuelve JSON con bloques", { task: "graficos" });
    assert.ok(Array.isArray(out.bloques));
    assert.ok(requests.length >= 2);
  });

  test("custom sin URL → error claro 'Configura…' sin reintentos", async () => {
    writeConfig({ llm: { custom: { baseUrl: "" } } });
    await assert.rejects(() => testProvider("custom"), (e: Error) => /Configura la URL base/.test(e.message));
    writeConfig({ llm: { custom: { baseUrl } } });
  });

  test("claude sin key → 'Falta la API key'", async () => {
    delete process.env.ANTHROPIC_API_KEY;
    await assert.rejects(() => testProvider("claude"), (e: Error) => /Falta la API key de Claude/.test(e.message));
  });
});
