/**
 * Tests MiniMax M3 — routing (mock) + API real (texto y vídeo opcional).
 *
 * Mock (siempre):  npm run test:e2e:minimax
 * Live texto+vídeo: E2E_LIVE_MINIMAX=1 npm run test:e2e:minimax
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fsp from "node:fs/promises";
import path from "path";
import os from "os";
import "dotenv/config";

const ROOT = process.cwd();
const MINIMAX_KEY = process.env.MINIMAX_API_KEY?.trim() ?? "";
const LIVE = process.env.E2E_LIVE_MINIMAX === "1" && MINIMAX_KEY.length > 0;

type ServerHandle = { proc: ChildProcess; base: string; dir: string };

async function waitForServer(base: string, maxMs = 45_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const res = await fetch(`${base}/api/status`);
      if (res.ok) return;
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 400));
  }
  throw new Error("Servidor no respondió a tiempo");
}

async function startServer(opts: { aiMock: boolean; minimaxMock: boolean }): Promise<ServerHandle> {
  const dir = path.join(os.tmpdir(), `aieditor-minimax-m3-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
  await fsp.mkdir(dir, { recursive: true });
  const port = 30_000 + Math.floor(Math.random() * 5_000);
  const base = `http://127.0.0.1:${port}`;

  const proc = spawn("npx", ["tsx", "server/index.ts"], {
    cwd: ROOT,
    env: {
      ...process.env,
      USER_DATA_DIR: dir,
      PORT: String(port),
      AI_MOCK: opts.aiMock ? "1" : "0",
      MINIMAX_MOCK: opts.minimaxMock ? "1" : "0",
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });

  await waitForServer(base);
  return { proc, base, dir };
}

async function stopServer(handle: ServerHandle): Promise<void> {
  if (handle.proc.pid) {
    try {
      process.kill(-handle.proc.pid, "SIGKILL");
    } catch {
      handle.proc.kill("SIGKILL");
    }
    await new Promise(r => setTimeout(r, 250));
  }
  await fsp.rm(handle.dir, { recursive: true, force: true }).catch(() => {});
}

async function configureMinimaxM3(base: string, withKey = false): Promise<void> {
  const body: Record<string, unknown> = {
    preferences: {
      aiTextProvider: "minimax",
      aiModels: {
        textProvider: "minimax",
        mediaProvider: "minimax",
        minimaxText: "MiniMax-M3",
        minimaxVision: "MiniMax-M3",
        taskProviders: {
          montaje: "minimax",
          graficos: "minimax",
          elementos: "minimax",
          textos: "minimax",
          vision: "minimax",
        },
        taskModels: {
          montaje: "MiniMax-M3",
          graficos: "MiniMax-M3",
          elementos: "MiniMax-M3",
          textos: "MiniMax-M3",
          vision: "MiniMax-M3",
        },
      },
    },
  };
  if (withKey && MINIMAX_KEY) body.minimaxKey = MINIMAX_KEY;

  const res = await fetch(`${base}/api/config`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(res.status, 200);
}

async function assertTasksUseMinimax(base: string): Promise<void> {
  const models = await fetch(`${base}/api/ai/models`).then(r => r.json()) as {
    tasks?: Record<string, { provider?: string; model?: string; label?: string }>;
  };
  for (const id of ["montaje", "graficos", "elementos", "textos", "vision"]) {
    const t = models.tasks?.[id];
    assert.equal(t?.provider, "minimax", `task ${id} provider`);
    assert.equal(t?.model, "MiniMax-M3", `task ${id} model`);
    assert.ok(t?.label?.includes("MiniMax"), `task ${id} label: ${t?.label}`);
  }
}

const liveDescribe = LIVE ? describe : describe.skip;

describe("MiniMax M3 — routing (mock)", () => {
  let srv: ServerHandle;

  before(async () => {
    srv = await startServer({ aiMock: true, minimaxMock: true });
    await configureMinimaxM3(srv.base);
  });

  after(async () => {
    await stopServer(srv);
  });

  test("GET /api/ai/models — tareas resueltas a MiniMax M3", async () => {
    await assertTasksUseMinimax(srv.base);
  });

  test("POST /api/generar-bloques — gráficos", async () => {
    const res = await fetch(`${srv.base}/api/generar-bloques`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief: "3 tips ventas", duracionSeg: 30 }),
    });
    assert.equal(res.status, 200);
    const data = await res.json() as { bloques?: unknown[] };
    assert.ok(data.bloques?.length);
  });

  test("POST /api/generar-elemento — elementos", async () => {
    const res = await fetch(`${srv.base}/api/generar-elemento`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief: "Etiqueta con texto Hola que tal", count: 1 }),
    });
    assert.equal(res.status, 200);
    const data = await res.json() as { elementos?: { clipType?: string }[] };
    assert.ok(data.elementos?.length);
  });

  test("POST /api/generar — textos del vídeo", async () => {
    const res = await fetch(`${srv.base}/api/generar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcripcion: "Bienvenidos a esta lección sobre ventas B2B",
        plantilla: "leccion",
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json() as { titulo?: string };
    assert.ok(data.titulo);
  });

  test("POST /api/generar-proyecto — montaje propuesta", async () => {
    const res = await fetch(`${srv.base}/api/generar-proyecto`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcripcion: "Lección corta de prueba sobre ventas",
        duracionSeg: 30,
        segmentos: [{ inicio: 0, fin: 2, texto: "Hola" }],
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json() as { propuesta?: { bloques?: unknown[] } };
    assert.ok(data.propuesta?.bloques?.length);
  });

  test("POST /api/minimax/text2video — mock vídeo", async () => {
    const res = await fetch(`${srv.base}/api/minimax/text2video`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "test minimax mock", durationSeconds: 4 }),
    });
    let assetUrl = "";
    if (!res.body) throw new Error("Sin SSE");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (const line of buffer.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const p = JSON.parse(line.slice(5).trim()) as { error?: string; assetUrl?: string };
        if (p.error) throw new Error(p.error);
        if (p.assetUrl) assetUrl = p.assetUrl;
      }
      if (assetUrl) break;
    }
    assert.ok(assetUrl);
  });
});

liveDescribe("MiniMax M3 — texto live (API real)", () => {
  let srv: ServerHandle;

  before(async () => {
    srv = await startServer({ aiMock: false, minimaxMock: true });
    await configureMinimaxM3(srv.base, true);
  });

  after(async () => {
    if (srv) await stopServer(srv);
  });

  test("GET /api/status — key MiniMax detectada", async () => {
    const data = await fetch(`${srv.base}/api/status`).then(r => r.json()) as { minimax?: boolean; aiMock?: boolean };
    assert.equal(data.minimax, true);
    assert.equal(data.aiMock, false);
  });

  test("GET /api/ai/models — tareas en MiniMax M3", async () => {
    await assertTasksUseMinimax(srv.base);
  });

  test("POST /api/generar-elemento — etiqueta «Hola que tal»", { timeout: 120_000 }, async () => {
    const res = await fetch(`${srv.base}/api/generar-elemento`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brief: "Etiqueta (badge) con texto «Hola que tal», estilo neón",
        count: 1,
      }),
    });
    const data = await res.json() as { error?: string; elementos?: { name?: string; clipType?: string; props?: Record<string, unknown> }[] };
    if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
    assert.ok(data.elementos?.length, "Sin elementos");
    const el = data.elementos![0]!;
    console.log("[live] elemento:", el.name, el.clipType, JSON.stringify(el.props).slice(0, 120));
  });

  test("POST /api/generar-bloques — gráficos JSON", { timeout: 120_000 }, async () => {
    const res = await fetch(`${srv.base}/api/generar-bloques`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief: "Badge NUEVO y lista de 2 puntos", duracionSeg: 20 }),
    });
    const data = await res.json() as { error?: string; bloques?: unknown[] };
    if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
    assert.ok(data.bloques?.length);
    console.log("[live] bloques:", data.bloques!.length);
  });

  test("POST /api/generar — título desde transcripción", { timeout: 90_000 }, async () => {
    const res = await fetch(`${srv.base}/api/generar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcripcion: "En este vídeo aprenderás tres técnicas de cierre de ventas para B2B.",
        plantilla: "leccion",
      }),
    });
    const data = await res.json() as { error?: string; titulo?: string };
    if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
    assert.ok(data.titulo?.trim());
    console.log("[live] titulo:", data.titulo);
  });
});

liveDescribe("MiniMax M3 — vídeo live (opcional)", () => {
  let srv: ServerHandle;

  before(async () => {
    srv = await startServer({ aiMock: false, minimaxMock: false });
    await configureMinimaxM3(srv.base, true);
  });

  after(async () => {
    if (srv) await stopServer(srv);
  });

  test("POST /api/minimax/text2video — Hailuo real", { timeout: 300_000 }, async (t) => {
    const status = await fetch(`${srv.base}/api/status`).then(r => r.json()) as {
      minimaxQuota?: { hint?: string | null };
    };
    if (status.minimaxQuota?.hint) {
      t.skip(`Cuota vídeo: ${status.minimaxQuota.hint}`);
      return;
    }

    const res = await fetch(`${srv.base}/api/minimax/text2video`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "Soft blue gradient background, minimal motion, educational style",
        durationSeconds: 4,
        aspectRatio: "16:9",
      }),
    });

    let assetUrl = "";
    if (!res.body) throw new Error("Sin SSE");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const deadline = Date.now() + 280_000;
    while (Date.now() < deadline) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (const line of buffer.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const p = JSON.parse(line.slice(5).trim()) as { error?: string; assetUrl?: string; done?: boolean };
        if (p.error) throw new Error(p.error);
        if (p.assetUrl) assetUrl = p.assetUrl;
        if (p.done && assetUrl) break;
      }
      if (assetUrl) break;
    }
    assert.ok(assetUrl, "Sin assetUrl de MiniMax");
    console.log("[live] vídeo:", assetUrl);
  });
});
