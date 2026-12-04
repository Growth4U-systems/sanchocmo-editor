import { test, expect } from "@playwright/test";

const API = "http://127.0.0.1:3302";

test.describe("API (servidor :3302 — npm run ia o npm run dev)", () => {
  test("GET /api/status", async ({ request }) => {
    const res = await request.get(`${API}/api/status`);
    expect(res.ok()).toBeTruthy();
    const data = await res.json() as { apiVersion: number };
    expect(data.apiVersion).toBe(2);
  });

  test("POST /api/generar-bloques con AI_MOCK", async ({ request }) => {
    const status = await request.get(`${API}/api/status`);
    const flags = await status.json() as { aiMock?: boolean };
    test.skip(!flags.aiMock, "Arranca el servidor con AI_MOCK=1");

    const res = await request.post(`${API}/api/generar-bloques`, {
      data: { brief: "test playwright", duracionSeg: 30 },
    });
    expect(res.ok()).toBeTruthy();
    const body = await res.json() as { bloques?: unknown[] };
    expect((body.bloques?.length ?? 0)).toBeGreaterThan(0);
  });

  test("POST /api/minimax/text2video con MINIMAX_MOCK", async ({ request }) => {
    const status = await request.get(`${API}/api/status`);
    const flags = await status.json() as { minimaxMock?: boolean };
    test.skip(!flags.minimaxMock, "Arranca el servidor con MINIMAX_MOCK=1");

    const res = await request.post(`${API}/api/minimax/text2video`, {
      data: { prompt: "calm blue gradient", durationSeconds: 4 },
    });
    expect(res.ok()).toBeTruthy();
    const text = await res.text();
    expect(text).toContain("assetUrl");
  });
});

test.describe("Editor UI (opcional)", () => {
  test("carga localhost:3300", async ({ page, request }) => {
    const editorUp = await request.get("http://127.0.0.1:3300").catch(() => null);
    test.skip(!editorUp?.ok(), "Arranca npm run dev para test UI");

    await page.goto("/");
    await expect(page.locator("body")).toBeVisible();
  });
});
