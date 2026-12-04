/**
 * E2E API tests — arranca el servidor en un workspace temporal.
 * Ejecutar: npm run test:e2e
 * MiniMax live (opcional): E2E_LIVE_MINIMAX=1 MINIMAX_API_KEY=... npm run test:e2e
 */
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import fsp from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import "dotenv/config";

const ROOT = process.cwd();
const TEST_DIR = path.join(os.tmpdir(), `aieditor-e2e-${process.pid}-${Date.now()}`);
const PORT = 30_000 + Math.floor(Math.random() * 5_000);
const BASE = `http://127.0.0.1:${PORT}`;

const LIVE_MINIMAX = process.env.E2E_LIVE_MINIMAX === "1";

let proc: ChildProcess | null = null;

async function waitForServer(maxMs = 45_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const res = await fetch(`${BASE}/api/status`);
      if (res.ok) return;
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 400));
  }
  throw new Error("Servidor no respondió a tiempo");
}


before(async () => {
  await fsp.mkdir(TEST_DIR, { recursive: true });
  // process.execPath + --import tsx: funciona igual en macOS/Linux/Windows (sin depender de `npx` en PATH)
  proc = spawn(process.execPath, ["--import", "tsx", "server/index.ts"], {
    cwd: ROOT,
    env: {
      ...process.env,
      USER_DATA_DIR: TEST_DIR,
      PORT: String(PORT),
      AI_MOCK: "1",
      MINIMAX_MOCK: LIVE_MINIMAX ? "0" : "1",
      // Precedencia config > env (ver test «precedencia»)
      ANTHROPIC_API_KEY: "env-key-0000",
      LLM_BASE_URL: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  });
  proc.stderr?.on("data", (d: Buffer) => {
    const msg = d.toString();
    if (msg.includes("Error") || msg.includes("EADDRINUSE")) console.error("[e2e-server]", msg.trim());
  });
  await waitForServer();
});

after(async () => {
  if (proc?.pid) {
    try {
      if (process.platform === "win32") proc.kill("SIGKILL");
      else process.kill(-proc.pid, "SIGKILL");
    } catch {
      proc.kill("SIGKILL");
    }
    await new Promise(r => setTimeout(r, 250));
  }
  await fsp.rm(TEST_DIR, { recursive: true, force: true }).catch(() => {});
});

describe("API E2E", () => {
  test("GET /api/status — workspace temporal", async () => {
    const res = await fetch(`${BASE}/api/status`);
    assert.equal(res.status, 200);
    const data = await res.json() as {
      apiVersion: number;
      aiMock?: boolean;
      minimaxMock?: boolean;
      workspaceDir: string;
      storage: { scope: string; assets: { video: string } };
      minimax: boolean;
    };
    assert.equal(data.apiVersion, 2);
    assert.equal(data.aiMock, true);
    assert.equal(data.minimaxMock, !LIVE_MINIMAX);
    if (LIVE_MINIMAX && process.env.MINIMAX_API_KEY?.trim()) {
      assert.equal(data.minimax, true);
    }
    assert.ok(data.workspaceDir.includes("aieditor-e2e"));
    assert.equal(data.storage.scope, "workspace");
    assert.ok(data.storage.assets.video.includes(data.workspaceDir));
  });

  test("POST /api/config — guarda preferencias", async () => {
    const res = await fetch(`${BASE}/api/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferences: { autoSave: false } }),
    });
    assert.equal(res.status, 200);
    const cfg = await fetch(`${BASE}/api/config`).then(r => r.json()) as { preferences?: { autoSave?: boolean } };
    assert.equal(cfg.preferences?.autoSave, false);
  });

  test("POST /api/montar-proyecto — validación 400", async () => {
    const res = await fetch(`${BASE}/api/montar-proyecto`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief: "", assets: [] }),
    });
    assert.equal(res.status, 400);
  });

  test("POST /api/generar-bloques — validación 400", async () => {
    const res = await fetch(`${BASE}/api/generar-bloques`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
  });

  test("POST /api/minimax/text2video — mock genera assetUrl", async () => {
    if (process.env.E2E_LIVE_MINIMAX === "1" && process.env.MINIMAX_API_KEY) {
      return;
    }
    const res = await fetch(`${BASE}/api/minimax/text2video`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "test scene", durationSeconds: 4 }),
    });
    let assetUrl = "";
    if (!res.body) throw new Error("Sin body SSE");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (const line of buffer.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const p = JSON.parse(line.slice(5).trim()) as { error?: string; assetUrl?: string; done?: boolean };
        if (p.error) throw new Error(p.error);
        if (p.assetUrl) assetUrl = p.assetUrl;
      }
      if (assetUrl) break;
    }
    assert.ok(assetUrl.includes("/videos/") || assetUrl.includes("gen_"));
  });

  test("POST /api/minimax/text2video — usa projectId explícito, no el proyecto activo global (T10)", async () => {
    const createA = await fetch(`${BASE}/api/projects/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "T10 Media A", clips: [] }),
    });
    const projectA = await createA.json() as { id: string; dir: string };
    const createB = await fetch(`${BASE}/api/projects/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "T10 Media B", clips: [] }),
    });
    const projectB = await createB.json() as { id: string; dir: string };

    // A es el proyecto activo global (simula al usuario con A abierto en el editor)
    // mientras la generación se pide explícitamente para B — igual que el escenario
    // real: el usuario lanza una generación que tarda minutos y cambia de proyecto
    // antes de que termine. Antes del fix, el vídeo se habría guardado en los assets
    // de A porque saveVideoBuffer() leía el global.
    await fetch(`${BASE}/api/project/active`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: projectA.id }),
    });

    const res = await fetch(`${BASE}/api/minimax/text2video`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "test scene", durationSeconds: 4, projectId: projectB.id }),
    });
    let assetUrl = "";
    let filename = "";
    if (!res.body) throw new Error("Sin body SSE");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (const line of buffer.split("\n")) {
        if (!line.startsWith("data:")) continue;
        const p = JSON.parse(line.slice(5).trim()) as { error?: string; assetUrl?: string; filename?: string; done?: boolean };
        if (p.error) throw new Error(p.error);
        if (p.assetUrl) { assetUrl = p.assetUrl; filename = p.filename ?? ""; }
      }
      if (assetUrl) break;
    }
    assert.ok(assetUrl.includes(`/project-assets/${projectB.id}/`), `assetUrl debería apuntar a project-assets/${projectB.id}, fue: ${assetUrl}`);

    const bFile = path.join(projectB.dir, "assets", "videos", filename);
    const aFile = path.join(projectA.dir, "assets", "videos", filename);
    assert.equal(await fsp.access(bFile).then(() => true, () => false), true, "el vídeo debería estar en assets/videos de B");
    assert.equal(await fsp.access(aFile).then(() => true, () => false), false, "el vídeo NO debería estar en assets/videos de A (proyecto activo global)");
  });

  test("POST /api/higgsfield/text2image — mock genera imagen", async () => {
    const res = await fetch(`${BASE}/api/higgsfield/text2image`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "premium product photo", aspectRatio: "16:9" }),
    });
    let assetUrl = "";
    if (!res.body) throw new Error("Sin body SSE");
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
    assert.ok(assetUrl.includes("/images/") || assetUrl.includes("hf_img"));
  });

  test("HeyGen — mock lista avatares y voces, y genera el avatar en los assets", async () => {
    const avatars = await fetch(`${BASE}/api/heygen/avatars`).then(r => r.json()) as { items: { id: string; defaultVoiceId: string | null }[] };
    assert.ok(avatars.items.length > 0);
    const voices = await fetch(`${BASE}/api/heygen/voices?language=Spanish`).then(r => r.json()) as { items: { id: string }[] };
    assert.ok(voices.items.length > 0);

    const res = await fetch(`${BASE}/api/heygen/avatar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ script: "Hola, esto es una prueba.", avatarId: avatars.items[0]!.id, voiceId: voices.items[0]!.id, aspectRatio: "9:16" }),
    });
    const events = (await res.text()).split("\n").filter(l => l.startsWith("data:")).map(l => JSON.parse(l.slice(5).trim()) as { error?: string; done?: boolean; assetUrl?: string; type?: string; videoId?: string });
    const done = events.find(e => e.done);
    assert.ok(done, JSON.stringify(events));
    assert.equal(done.type, "video");
    assert.match(done.assetUrl ?? "", /heygen_mock_\d+\.mp4$/);
    assert.ok(done.videoId);
    const file = await fetch(`${BASE}${done.assetUrl!}`);
    assert.equal(file.status, 200);
  });

  test("HeyGen — sin guion no se encarga nada", async () => {
    const res = await fetch(`${BASE}/api/heygen/avatar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ script: "  ", avatarId: "lk_mock_1", voiceId: "voice_mock_es" }),
    });
    const text = await res.text();
    assert.match(text, /guion/);
    assert.ok(!text.includes('"done"'));
  });

  test("POST /api/media/img2video — mock enruta proveedor", async () => {
    const res = await fetch(`${BASE}/api/media/img2video`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        imageUrl: "http://127.0.0.1:3002/user-assets/images/mock.jpg",
        prompt: "slow pan",
        provider: "higgsfield",
      }),
    });
    let assetUrl = "";
    if (!res.body) throw new Error("Sin body SSE");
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
        if (p.error && !p.assetUrl) throw new Error(p.error);
        if (p.assetUrl) assetUrl = p.assetUrl;
      }
      if (assetUrl) break;
    }
    assert.ok(assetUrl.includes("/videos/") || assetUrl.includes("hf_vid") || assetUrl.includes("gen_"));
  });

  test("POST /api/generar-bloques — mock IA devuelve bloques", async () => {
    const res = await fetch(`${BASE}/api/generar-bloques`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief: "3 tips de ventas", duracionSeg: 60 }),
    });
    assert.equal(res.status, 200);
    const data = await res.json() as { bloques?: unknown[] };
    assert.ok(Array.isArray(data.bloques) && data.bloques.length > 0);
  });

  test("POST /api/generar-elemento — mock IA devuelve elemento", async () => {
    const res = await fetch(`${BASE}/api/generar-elemento`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief: "Badge premium", count: 1 }),
    });
    assert.equal(res.status, 200);
    const data = await res.json() as { elementos?: unknown[] };
    assert.ok(Array.isArray(data.elementos) && data.elementos.length > 0);
  });

  test("POST /api/generar-proyecto — mock IA devuelve propuesta", async () => {
    const res = await fetch(`${BASE}/api/generar-proyecto`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transcripcion: "Hola bienvenidos a esta lección de ventas",
        duracionSeg: 60,
        segmentos: [{ inicio: 0, fin: 3, texto: "Hola bienvenidos" }],
      }),
    });
    assert.equal(res.status, 200);
    const data = await res.json() as { propuesta?: { bloques?: unknown[] } };
    assert.ok(data.propuesta?.bloques?.length);
  });

  test("assets — upload workspace y proyecto activo", async () => {
    const createRes = await fetch(`${BASE}/api/projects/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "E2E Test", clips: [] }),
    });
    assert.equal(createRes.status, 200);
    const project = await createRes.json() as { id: string; dir: string };

    const activeRes = await fetch(`${BASE}/api/project/active`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: project.id }),
    });
    assert.equal(activeRes.status, 200);

    const status = await fetch(`${BASE}/api/status`).then(r => r.json()) as {
      storage: { scope: string; projectId: string; assets: { image: string } };
    };
    assert.equal(status.storage.scope, "project");
    assert.equal(status.storage.projectId, project.id);

    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    );
    const form = new FormData();
    form.append("file", new Blob([png], { type: "image/png" }), "e2e-pixel.png");

    const uploadRes = await fetch(`${BASE}/api/assets/upload?type=image`, { method: "POST", body: form });
    assert.equal(uploadRes.status, 200);
    const upload = await uploadRes.json() as { url?: string };
    assert.ok(upload.url);

    const projectImageDir = path.join(project.dir, "assets", "images");
    const files = await fsp.readdir(projectImageDir);
    assert.ok(files.some(f => f.includes("e2e-pixel")));
  });

  test("POST /api/render-stream — usa projectId explícito, no el proyecto activo global (T10)", async () => {
    const createA = await fetch(`${BASE}/api/projects/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "T10 Proyecto A", clips: [] }),
    });
    const projectA = await createA.json() as { id: string; dir: string };
    const createB = await fetch(`${BASE}/api/projects/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "T10 Proyecto B", clips: [] }),
    });
    const projectB = await createB.json() as { id: string; dir: string };

    // A es el proyecto activo global — simula al usuario con A abierto en el editor —
    // pero el render se pide explícitamente para B (p.ej. un export en curso que
    // sobrevive a un cambio de proyecto en otra pestaña). Antes de T10, el archivo
    // se habría escrito en renders/ de A porque el endpoint leía el global.
    const activeRes = await fetch(`${BASE}/api/project/active`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: projectA.id }),
    });
    assert.equal(activeRes.status, 200);

    const res = await fetch(`${BASE}/api/render-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        compositionId: "DynamicSequence",
        inputProps: { clips: [], totalFrames: 5 },
        width: 320,
        height: 180,
        projectId: projectB.id,
      }),
    });
    assert.ok(res.body);
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let filename = "";
    let downloadUrl = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const p = JSON.parse(line.slice(5).trim()) as { error?: string; done?: boolean; filename?: string; downloadUrl?: string };
        if (p.error) throw new Error(p.error);
        if (p.done) { filename = p.filename ?? ""; downloadUrl = p.downloadUrl ?? ""; }
      }
      if (filename) break;
    }
    assert.ok(filename, "el render no terminó con un filename");
    assert.ok(downloadUrl.includes(`/project-renders/${projectB.id}/`), `downloadUrl debería apuntar a project-renders/${projectB.id}, fue: ${downloadUrl}`);

    const bFile = path.join(projectB.dir, "renders", filename);
    const aFile = path.join(projectA.dir, "renders", filename);
    assert.equal(await fsp.access(bFile).then(() => true, () => false), true, "el render debería estar en renders/ de B");
    assert.equal(await fsp.access(aFile).then(() => true, () => false), false, "el render NO debería estar en renders/ de A (proyecto activo global)");
  });

  test("POST /api/detect-silences — resuelve rutas /project-assets/ (T10, antes daba 404)", async () => {
    const createRes = await fetch(`${BASE}/api/projects/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "T10 Silencios", clips: [] }),
    });
    const project = await createRes.json() as { id: string; dir: string };
    await fetch(`${BASE}/api/project/active`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: project.id }),
    });

    const fixture = path.join(ROOT, "test", "fixtures", "minimal.mp4");
    const projectVideoDir = path.join(project.dir, "assets", "videos");
    await fsp.mkdir(projectVideoDir, { recursive: true });
    const destName = "e2e-detect-silences.mp4";
    await fsp.copyFile(fixture, path.join(projectVideoDir, destName));

    const res = await fetch(`${BASE}/api/detect-silences`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoUrl: `/project-assets/${project.id}/video/${destName}` }),
    });
    // Antes del fix: 404 "No se encontró el vídeo en el servidor" porque
    // resolveMediaPathFromUrl no reconocía /project-assets/. Ahora debe llegar a
    // ffmpeg (200 con silencios, o 500 si ffmpeg no está disponible en esta
    // máquina) — lo que importa es que NUNCA es 404.
    assert.notEqual(res.status, 404, `no debería dar 404: ${JSON.stringify(await res.json())}`);
  });

  test("POST /api/autopilot-lite-stream — ordena vídeo+audio sin llamar a ningún LLM (T14)", async () => {
    const badRes = await fetch(`${BASE}/api/autopilot-lite-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(badRes.status, 400, "sin assets debe rechazar con 400");

    const createRes = await fetch(`${BASE}/api/projects/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "T14 Autopilot Lite", clips: [] }),
    });
    const project = await createRes.json() as { id: string; dir: string };
    await fetch(`${BASE}/api/project/active`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: project.id }),
    });

    const fixture = path.join(ROOT, "test", "fixtures", "minimal.mp4");
    const projectVideoDir = path.join(project.dir, "assets", "videos");
    await fsp.mkdir(projectVideoDir, { recursive: true });
    const videoName = "e2e-autopilot-lite.mp4";
    await fsp.copyFile(fixture, path.join(projectVideoDir, videoName));

    const logBefore = await fetch(`${BASE}/api/ai/log`).then(r => r.json()) as { calls?: { kind: string }[] };
    const textCallsBefore = (logBefore.calls ?? []).filter(c => c.kind === "text").length;

    const res = await fetch(`${BASE}/api/autopilot-lite-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assets: [
          { url: `/project-assets/${project.id}/video/${videoName}`, type: "video", name: "Vídeo principal", prompt: "" },
        ],
        opciones: { captions: "none" },
      }),
    });
    assert.ok(res.body);
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let propuesta: { clips?: { type: string; startSec: number }[] } | null = null;
    let sseError = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const p = JSON.parse(line.slice(5).trim()) as { error?: string; done?: boolean; propuesta?: typeof propuesta };
        if (p.error) sseError = p.error;
        if (p.done) propuesta = p.propuesta ?? null;
      }
      if (propuesta || sseError) break;
    }
    assert.equal(sseError, "", `no debería fallar: ${sseError}`);
    assert.ok(propuesta?.clips?.length, "debería devolver al menos un clip");
    assert.equal(propuesta!.clips![0]!.type, "video");
    assert.equal(propuesta!.clips![0]!.startSec, 0);

    const logAfter = await fetch(`${BASE}/api/ai/log`).then(r => r.json()) as { calls?: { kind: string }[] };
    const textCallsAfter = (logAfter.calls ?? []).filter(c => c.kind === "text").length;
    assert.equal(textCallsAfter, textCallsBefore, "el autopilot ligero no debe hacer ninguna llamada de texto a un LLM");
  });

  test("POST /api/normalize-volume — resuelve rutas /project-assets/ y nunca da 404 (T09)", async () => {
    const badRes = await fetch(`${BASE}/api/normalize-volume`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(badRes.status, 400, "sin videoUrl debe rechazar con 400");

    const createRes = await fetch(`${BASE}/api/projects/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "T09 Normalizar", clips: [] }),
    });
    const project = await createRes.json() as { id: string; dir: string };
    await fetch(`${BASE}/api/project/active`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: project.id }),
    });

    const fixture = path.join(ROOT, "test", "fixtures", "minimal.mp4");
    const projectVideoDir = path.join(project.dir, "assets", "videos");
    await fsp.mkdir(projectVideoDir, { recursive: true });
    const destName = "e2e-normalize-volume.mp4";
    await fsp.copyFile(fixture, path.join(projectVideoDir, destName));

    const res = await fetch(`${BASE}/api/normalize-volume`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoUrl: `/project-assets/${project.id}/video/${destName}` }),
    });
    // Igual que /api/detect-silences: lo que importa es que la ruta /project-assets/
    // se resuelve (nunca 404). 200 con la ganancia, o 500 si el fixture no tiene pista
    // de audio o ffmpeg no está disponible en esta máquina — ambos son aceptables aquí.
    assert.notEqual(res.status, 404, `no debería dar 404: ${JSON.stringify(await res.json())}`);
  });

  test("POST /api/generar-proyecto — validación 400 sin transcripción", async () => {
    const res = await fetch(`${BASE}/api/generar-proyecto`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
  });

  test("POST /api/generar-elemento — validación 400 sin brief", async () => {
    const res = await fetch(`${BASE}/api/generar-elemento`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(res.status, 400);
  });

  test("GET /api/status — detecta anthropic si está en env", async () => {
    const res = await fetch(`${BASE}/api/status`);
    const data = await res.json() as { anthropic?: boolean; openai?: boolean };
    assert.equal(data.anthropic, true);
    assert.equal(typeof data.openai, "boolean");
  });

  test("GET /api/ai/models — lista de proveedores data-driven", async () => {
    const data = await fetch(`${BASE}/api/ai/models`).then(r => r.json()) as {
      providers: { id: string; configured: boolean; freeModel: boolean; keySource: string; baseUrlPresets: unknown[] }[];
      textProviderReady: boolean;
    };
    const ids = data.providers.map(p => p.id);
    assert.deepEqual(ids, ["claude", "claude-code", "codex", "openai", "minimax", "custom"]);
    const claude = data.providers.find(p => p.id === "claude")!;
    assert.equal(claude.configured, true);
    assert.equal(claude.keySource, "env");
    const custom = data.providers.find(p => p.id === "custom")!;
    assert.equal(custom.freeModel, true);
    assert.equal(custom.configured, false);
    assert.ok(custom.baseUrlPresets.length >= 5);
    assert.equal(typeof data.textProviderReady, "boolean");
  });

  test("precedencia — config.json gana a .env para la key de Claude", async () => {
    const res = await fetch(`${BASE}/api/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ anthropicKey: "cfg-key-1234" }),
    });
    assert.equal(res.status, 200);
    const models = await fetch(`${BASE}/api/ai/models`).then(r => r.json()) as {
      providers: { id: string; keySource: string; keyMask?: string }[];
    };
    const claude = models.providers.find(p => p.id === "claude")!;
    assert.equal(claude.keySource, "config");
    assert.equal(claude.keyMask, "****1234");
    const cfg = await fetch(`${BASE}/api/config`).then(r => r.json()) as { anthropicKeyMask?: string };
    assert.equal(cfg.anthropicKeyMask, "****1234");
  });

  test("guardar Ajustes sin reescribir una key no la borra", async () => {
    const post = (body: unknown) => fetch(`${BASE}/api/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    await post({ heygenKey: "heygen-key-9876", anthropicKey: "cfg-key-1234" });
    await post({ brand: { name: "Marca" } });
    const cfg = await fetch(`${BASE}/api/config`).then(r => r.json()) as { anthropicKeyMask?: string; heygenKeyMask?: string; hasHeygen?: boolean };
    assert.equal(cfg.anthropicKeyMask, "****1234");
    assert.equal(cfg.heygenKeyMask, "****9876");
    assert.equal(cfg.hasHeygen, true);
    const status = await fetch(`${BASE}/api/status`).then(r => r.json()) as { heygen?: boolean };
    assert.equal(status.heygen, true);
  });

  test("proveedor personalizado (Ollama sin key) — listo y enrutado por tarea", async () => {
    const res = await fetch(`${BASE}/api/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        llm: { custom: { name: "Ollama", baseUrl: "http://localhost:11434/v1/" } },
        preferences: { aiModels: { textProvider: "custom", customText: "llama3.3" } },
      }),
    });
    assert.equal(res.status, 200);
    const cfg = await fetch(`${BASE}/api/config`).then(r => r.json()) as {
      hasCustom: boolean; textProviderReady: boolean; aiTextProvider: string;
      llm: { custom: { name: string; baseUrl: string } };
    };
    assert.equal(cfg.hasCustom, true);
    assert.equal(cfg.textProviderReady, true);
    assert.equal(cfg.aiTextProvider, "custom");
    assert.equal(cfg.llm.custom.name, "Ollama");
    assert.equal(cfg.llm.custom.baseUrl, "http://localhost:11434/v1");

    const models = await fetch(`${BASE}/api/ai/models`).then(r => r.json()) as {
      tasks: Record<string, { provider: string; model: string; label: string }>;
      labels: { text: string };
      providers: { id: string; name: string; configured: boolean; textModel: string }[];
    };
    assert.equal(models.tasks.montaje.provider, "custom");
    assert.equal(models.tasks.montaje.model, "llama3.3");
    assert.ok(models.labels.text.includes("llama3.3"));
    assert.ok(models.labels.text.includes("Ollama"));
    const custom = models.providers.find(p => p.id === "custom")!;
    assert.equal(custom.configured, true);
    assert.equal(custom.name, "Ollama");

    // Borrar la URL con string vacío → deja de estar configurado
    await fetch(`${BASE}/api/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ llm: { custom: { baseUrl: "" } }, preferences: { aiModels: { textProvider: "claude" } } }),
    });
    const after = await fetch(`${BASE}/api/config`).then(r => r.json()) as { hasCustom: boolean; llm: { custom: { name: string } } };
    assert.equal(after.hasCustom, false);
    assert.equal(after.llm.custom.name, "Ollama", "el nombre se conserva al borrar solo la URL");
  });

  test("POST /api/ai/test — mock OK y validación de proveedor", async () => {
    const ok = await fetch(`${BASE}/api/ai/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "custom", baseUrl: "http://localhost:11434/v1", model: "llama3.3" }),
    });
    assert.equal(ok.status, 200);
    const data = await ok.json() as { ok: boolean; model: string };
    assert.equal(data.ok, true);

    const bad = await fetch(`${BASE}/api/ai/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "nope" }),
    });
    assert.equal(bad.status, 400);
  });

  test("POST /api/agent-chat — eliminado (404)", async () => {
    const res = await fetch(`${BASE}/api/agent-chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    assert.equal(res.status, 404);
  });

  test("seguridad — path traversal rechazado en DELETE renders/assets", async () => {
    const r1 = await fetch(`${BASE}/api/renders/..%2F..%2Fpwned.txt`, { method: "DELETE" });
    assert.equal(r1.status, 400);
    const r2 = await fetch(`${BASE}/api/assets/image/..%2F..%2Fpwned.txt`, { method: "DELETE" });
    assert.equal(r2.status, 400);
    const r3 = await fetch(`${BASE}/api/assets/constructor/x.png`, { method: "DELETE" });
    assert.equal(r3.status, 400);
  });

  test("seguridad — import-url solo acepta http(s) a direcciones públicas", async () => {
    const post = (body: unknown) => fetch(`${BASE}/api/assets/import-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal((await post({})).status, 400);
    assert.equal((await post({ url: "file:///etc/passwd" })).status, 400);
    assert.equal((await post({ url: `${BASE}/api/status` })).status, 400);
    assert.equal((await post({ url: "http://169.254.169.254/latest/meta-data" })).status, 400);
    assert.equal((await post({ url: "https://example.com/a.mp4", type: "pdf" })).status, 400);
    assert.equal((await post({ url: "https://example.com/a.mp4", projectId: "no-existe-xyz" })).status, 404);
  });

  // T13 (higiene técnica, item 2): getProjectDir(projectId) unía projectId
  // directo a path.join sin sanear — un projectId con "../" llegado por estas
  // rutas públicas (GET /project-assets, /project-renders) podía resolver fuera
  // de la carpeta de proyectos. Fix: path.basename(projectId) en getProjectDir.
  test("seguridad — path traversal rechazado en GET /project-assets y /project-renders", async () => {
    const r1 = await fetch(`${BASE}/project-assets/..%2F..%2F..%2Fetc/image/passwd`);
    assert.equal(r1.status, 404);
    const r2 = await fetch(`${BASE}/project-renders/..%2F..%2F..%2Fetc/passwd`);
    assert.equal(r2.status, 404);
  });
});

describe("MiniMax live (opcional)", () => {
  test("POST /api/minimax/text2video — genera vídeo", async (t) => {
    if (process.env.E2E_LIVE_MINIMAX !== "1" || !process.env.MINIMAX_API_KEY) {
      t.skip("Define E2E_LIVE_MINIMAX=1 y MINIMAX_API_KEY para probar generación real");
      return;
    }
    await fetch(`${BASE}/api/config`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ minimaxKey: process.env.MINIMAX_API_KEY }),
    });

    const statusRes = await fetch(`${BASE}/api/status`);
    const status = await statusRes.json() as { minimaxQuota?: { hint?: string | null; videoIncluded?: boolean } };
    if (status.minimaxQuota?.hint) {
      t.skip(status.minimaxQuota.hint);
      return;
    }

    const res = await fetch(`${BASE}/api/minimax/text2video`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: "A calm blue gradient background, minimal motion, 2 seconds",
        durationSeconds: 4,
        aspectRatio: "16:9",
      }),
    });

    let assetUrl = "";
    if (!res.body) throw new Error("Sin body SSE");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const deadline = Date.now() + 300_000;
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
    assert.ok(assetUrl, "MiniMax no devolvió assetUrl");
    console.log("[e2e] MiniMax asset:", assetUrl);
  });
});

describe("Puerta de agentes externos — ops, revisión, lint y eventos", () => {
  const json = { "Content-Type": "application/json" };
  const post = (url: string, body: unknown) => fetch(`${BASE}${url}`, { method: "POST", headers: json, body: JSON.stringify(body) });
  type OpsResponse = { revision: string; changed: boolean; results: { name: string; data?: { clipId?: string } }[]; issues: unknown[]; error?: string; failedOp?: number; code?: string };

  async function newProject(name: string, extra: Record<string, unknown> = {}) {
    const res = await post("/api/projects/create", { name, clips: [], ...extra });
    assert.equal(res.status, 200);
    const { id } = await res.json() as { id: string };
    const full = await fetch(`${BASE}/api/projects/${id}`).then(r => r.json()) as { revision: string; clips: unknown[]; scenes?: { id: string; clips: unknown[] }[] };
    return { id, ...full };
  }

  test("GET /api/ops/schema — expone las tools del editor con JSON Schema", async () => {
    const data = await fetch(`${BASE}/api/ops/schema`).then(r => r.json()) as { fps: number; ops: { name: string; input_schema: unknown }[] };
    assert.equal(data.fps, 30);
    for (const name of ["addClip", "addMediaClip", "addTransition", "setKeyframes", "setLayerMotion", "setMotionStyle", "getClip"]) {
      assert.ok(data.ops.some(o => o.name === name && o.input_schema), `falta ${name}`);
    }
  });

  test("ops — aplica un lote por id de clip, cambia la revisión y se lee en segundos", async () => {
    const project = await newProject("Ops E2E");
    assert.ok(project.revision, "GET /api/projects/:id debe incluir revision");

    const add = await post(`/api/projects/${project.id}/ops`, { ops: [{ name: "addClip", args: { type: "badge", startSec: 1, durationSec: 3 } }] });
    assert.equal(add.status, 200);
    const added = await add.json() as OpsResponse;
    const clipId = added.results[0]?.data?.clipId;
    assert.ok(clipId, "la operación devuelve el clipId creado");
    assert.equal(added.changed, true);
    assert.notEqual(added.revision, project.revision);

    const move = await post(`/api/projects/${project.id}/ops`, {
      baseRevision: added.revision,
      ops: [
        { name: "setTransform", args: { clipId, x: 30, y: 80, w: 40, h: 12 } },
        { name: "setKeyframes", args: { clipId, opacity: [{ sec: 0, value: 0 }, { sec: 0.4, value: 1, easing: "ease-out" }] } },
      ],
    });
    assert.equal(move.status, 200);

    const state = await fetch(`${BASE}/api/projects/${project.id}/state`).then(r => r.json()) as {
      format: { width: number; height: number }; scenes: { clipCount: number; active: boolean }[];
      scene: { clips: { id: string; startSec: number; durationSec: number; transform?: { x: number }; animations?: Record<string, unknown> }[] };
    };
    assert.ok(state.format.width > 0 && state.format.height > 0);
    assert.equal(state.scenes.find(s => s.active)?.clipCount, 1);
    const clip = state.scene.clips[0]!;
    assert.deepEqual([clip.id, clip.startSec, clip.durationSec, clip.transform?.x], [clipId, 1, 3, 30]);
    assert.ok(clip.animations && Object.keys(clip.animations).length > 0);

    // El archivo guardado mantiene en sincronía la escena activa y `clips`.
    const saved = await fetch(`${BASE}/api/projects/${project.id}`).then(r => r.json()) as { clips: { id: string }[]; scenes?: { clips: { id: string }[] }[] };
    assert.equal(saved.clips[0]?.id, clipId);
    if (saved.scenes?.length) assert.equal(saved.scenes[0]!.clips[0]?.id, clipId);
  });

  test("ops — un lote con una operación inválida no escribe nada (422 con su posición)", async () => {
    const project = await newProject("Ops Atomic");
    const res = await post(`/api/projects/${project.id}/ops`, { ops: [
      { name: "addClip", args: { type: "badge", startSec: 0, durationSec: 2 } },
      { name: "setClipProps", args: { clipId: "no-existe", props: {} } },
    ] });
    assert.equal(res.status, 422);
    const data = await res.json() as OpsResponse;
    assert.equal(data.failedOp, 1);
    assert.match(data.error ?? "", /no-existe/);
    const after = await fetch(`${BASE}/api/projects/${project.id}`).then(r => r.json()) as { revision: string; clips: unknown[] };
    assert.equal(after.revision, project.revision);
    assert.equal(after.clips.length, 0);

    const dry = await post(`/api/projects/${project.id}/ops`, { dryRun: true, ops: [{ name: "addClip", args: { type: "badge", startSec: 0, durationSec: 2 } }] });
    assert.equal(((await dry.json()) as OpsResponse).revision, project.revision, "dryRun no guarda");

    const media = await post(`/api/projects/${project.id}/ops`, { ops: [{ name: "addMediaClip", args: { kind: "video", url: "/user-assets/videos/inventado.mp4", startSec: 0 } }] });
    assert.equal(media.status, 422, "un asset que no existe en disco se rechaza");
  });

  test("revisión — ops y guardado rechazan con 409 una revisión obsoleta; force sobrescribe", async () => {
    const project = await newProject("Ops Conflict");
    const first = await post(`/api/projects/${project.id}/ops`, { ops: [{ name: "addClip", args: { type: "badge", startSec: 0, durationSec: 2 } }] });
    const { revision } = await first.json() as OpsResponse;

    const staleOps = await post(`/api/projects/${project.id}/ops`, { baseRevision: project.revision, ops: [{ name: "removeGaps", args: { track: 2 } }] });
    assert.equal(staleOps.status, 409);
    assert.equal(((await staleOps.json()) as OpsResponse).revision, revision);

    // El editor guarda con la revisión con la que abrió: el cambio externo no se pisa en silencio.
    const editorSave = { id: project.id, name: "Ops Conflict", clips: [], baseRevision: project.revision };
    const stale = await post("/api/projects", editorSave);
    assert.equal(stale.status, 409);
    assert.equal(((await stale.json()) as OpsResponse).code, "REVISION_CONFLICT");
    const kept = await fetch(`${BASE}/api/projects/${project.id}`).then(r => r.json()) as { clips: unknown[] };
    assert.equal(kept.clips.length, 1, "el cambio externo sigue en disco");

    const forced = await post("/api/projects", { ...editorSave, force: true });
    assert.equal(forced.status, 200);
    const forcedData = await forced.json() as { revision?: string };
    assert.ok(forcedData.revision && forcedData.revision !== revision);

    // Sin baseRevision (clientes antiguos) el guardado sigue funcionando como siempre.
    assert.equal((await post("/api/projects", { id: project.id, name: "Ops Conflict", clips: [] })).status, 200);
  });

  test("guardar — rechaza clips estructuralmente rotos sin tocar el archivo", async () => {
    const project = await newProject("Ops Broken");
    const res = await post("/api/projects", { id: project.id, name: "Ops Broken", clips: [{ id: "x", type: "badge", startFrame: 0 }] });
    assert.equal(res.status, 400);
    const after = await fetch(`${BASE}/api/projects/${project.id}`).then(r => r.json()) as { revision: string };
    assert.equal(after.revision, project.revision);
  });

  test("dirección de arte — se cambia por ops, se lee en el estado y sobrevive a un guardado del editor", async () => {
    const project = await newProject("Ops Style");
    const res = await post(`/api/projects/${project.id}/ops`, { ops: [{ name: "setMotionStyle", args: { preset: "editorial" } }] });
    assert.equal(res.status, 200);
    const state = await fetch(`${BASE}/api/projects/${project.id}/state`).then(r => r.json()) as { motionStyle: string };
    assert.equal(state.motionStyle, "editorial");
    await post("/api/projects", { id: project.id, name: "Ops Style", clips: [], motionStyle: { preset: "elegante" } });
    const saved = await fetch(`${BASE}/api/projects/${project.id}`).then(r => r.json()) as { motionStyle?: { preset: string } };
    assert.deepEqual(saved.motionStyle, { preset: "elegante" });
  });

  test("lint — separa estructura (issues) de oficio (craft)", async () => {
    const project = await newProject("Ops Craft");
    const badge = (id: string, startFrame: number) => ({ id, type: "badge", track: 2, startFrame, durationFrames: 60, props: { texto: "Hola", motion: "hero" },
      transform: { x: 10 + startFrame / 10, y: 20, w: 8, h: 8, rotation: 0, opacity: 1, lockAspect: false } });
    await post("/api/projects", { id: project.id, name: "Ops Craft", clips: [0, 70, 140, 210, 280].map((f, i) => badge(`b${i}`, f)) });
    const lint = await fetch(`${BASE}/api/projects/${project.id}/lint`).then(r => r.json()) as {
      errors: number; craftWarnings: number; scenes: { craft: { rule: string }[] }[];
    };
    assert.equal(lint.errors, 0);
    assert.ok(lint.craftWarnings >= 2);
    assert.ok(lint.scenes[0]!.craft.some(i => i.rule === "entrada-dominante"));
  });

  test("captions y remove-silences — piden un vídeo en la escena y validan el estilo", async () => {
    const project = await newProject("Ops Media");
    const noVideo = await post(`/api/projects/${project.id}/captions`, {});
    assert.equal(noVideo.status, 400);
    assert.match(((await noVideo.json()) as { error: string }).error, /no tiene clips de vídeo/);
    assert.equal((await post(`/api/projects/${project.id}/remove-silences`, {})).status, 400);
    assert.equal((await post("/api/projects/no-existe/captions", {})).status, 404);

    await post("/api/projects", { id: project.id, name: "Ops Media", clips: [
      { id: "v", type: "video", track: 0, startFrame: 0, durationFrames: 90, props: { src: "/user-assets/videos/no-esta.mp4" } },
    ] });
    const badStyle = await post(`/api/projects/${project.id}/captions`, { style: { inventada: 1 } });
    assert.equal(badStyle.status, 400);
    const missing = await post(`/api/projects/${project.id}/captions`, {});
    assert.match(((await missing.json()) as { error: string }).error, /no está en disco/);
  });

  test("efectos de sonido — el catálogo se genera en local y addSfx los coloca sin errores de media", async () => {
    const status = await fetch(`${BASE}/api/status`).then(r => r.json()) as { ffmpeg?: { available?: boolean } };
    const sfx = await fetch(`${BASE}/api/sfx`).then(r => r.json()) as { id: string; url: string; available: boolean }[];
    assert.deepEqual(sfx.map(s => s.id), ["whoosh", "pop", "click", "impact", "riser"]);
    if (!status.ffmpeg?.available) return; // sin ffmpeg no hay archivos que comprobar
    assert.ok(sfx.every(s => s.available));
    const wav = await fetch(`${BASE}${sfx[0]!.url}`);
    assert.equal(wav.status, 200);
    assert.ok((await wav.arrayBuffer()).byteLength > 10_000);

    const project = await newProject("Ops Sfx");
    const res = await post(`/api/projects/${project.id}/ops`, { ops: [{ name: "addSfx", args: { kind: "impact", atSec: 1 } }] });
    assert.equal(res.status, 200);
    const data = await res.json() as OpsResponse;
    assert.deepEqual(data.issues, [], "el archivo del efecto existe en disco");

    const beats = await post("/api/music/beats", { url: sfx[0]!.url });
    assert.equal(beats.status, 200);
    assert.equal((await post("/api/music/beats", { url: "/user-assets/audio/no-esta.mp3" })).status, 404);
  });

  test("lint — cuenta errores y avisos por escena", async () => {
    const project = await newProject("Ops Lint");
    await post("/api/projects", { id: project.id, name: "Ops Lint", clips: [
      { id: "ok", type: "badge", track: 2, startFrame: 0, durationFrames: 90, props: { texto: "Hola" } },
      { id: "sinmedia", type: "video", track: 0, startFrame: 0, durationFrames: 90, props: { src: "", serverSrc: "" } },
      { id: "raro", type: "badge", track: 2, startFrame: 100, durationFrames: 90, props: { claveInventada: 1 } },
    ] });
    const lint = await fetch(`${BASE}/api/projects/${project.id}/lint`).then(r => r.json()) as {
      errors: number; warnings: number; scenes: { issues: { clipId: string; level: string; message: string }[] }[];
    };
    const issues = lint.scenes.flatMap(s => s.issues);
    assert.ok(lint.errors >= 1 && issues.some(i => i.clipId === "sinmedia" && i.level === "error"));
    assert.ok(issues.some(i => i.clipId === "raro" && i.level === "warning" && /contrato/.test(i.message)));
    assert.ok(!issues.some(i => i.clipId === "ok" && /contrato/.test(i.message)));
  });

  test("events — el SSE avisa con la nueva revisión cuando otro escribe el proyecto", async () => {
    const project = await newProject("Ops Events");
    const controller = new AbortController();
    const res = await fetch(`${BASE}/api/projects/${project.id}/events`, { signal: controller.signal });
    assert.equal(res.status, 200);
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    const seen: string[] = [];
    const pump = (async () => {
      let buffer = "";
      while (seen.length < 2) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";
        for (const part of parts) {
          if (part.startsWith("data:")) seen.push((JSON.parse(part.slice(5)) as { revision: string }).revision);
        }
      }
    })();
    const applied = await post(`/api/projects/${project.id}/ops`, { ops: [{ name: "addClip", args: { type: "badge", startSec: 0, durationSec: 2 } }] });
    const { revision } = await applied.json() as OpsResponse;
    await Promise.race([pump, new Promise((_, reject) => setTimeout(() => reject(new Error("sin evento SSE en 5s")), 5000))]);
    controller.abort();
    assert.deepEqual(seen, [project.revision, revision]);
  });
});
