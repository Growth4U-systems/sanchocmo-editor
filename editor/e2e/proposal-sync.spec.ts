import { test, expect, type Page, type APIRequestContext } from "@playwright/test";

const API = "http://127.0.0.1:3302";
const title = { id: "title-1", type: "text", track: 2, startFrame: 0, durationFrames: 240, props: { titulo: "Título original", subtitulo: "Conservar" } };
const badge = { id: "badge-1", type: "badge", track: 3, startFrame: 60, durationFrames: 120, props: { texto: "NUEVO" } };

async function open(page: Page, request: APIRequestContext, name: string) {
  await request.post(`${API}/api/config`, { data: { anthropicKey: "mock-key", preferences: { onboardingDone: true, autoSave: false } } });
  const clips = [title, badge];
  const res = await request.post(`${API}/api/projects/create`, { data: { name, clips, scenes: [{ id: "scene-a", name: "Escena A", clips }], activeSceneId: "scene-a" } });
  expect(res.ok()).toBeTruthy();
  const project = await res.json() as { id: string };
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByTitle("Guardar proyecto (⌘S)")).toBeVisible();
  const tip = page.locator(".onboarding-tip--timeline").getByRole("button", { name: "Entendido" });
  if (await tip.isVisible().catch(() => false)) await tip.click();
  return project.id;
}

/** La IA acorta y renombra el título, quita el badge y añade un CTA. */
async function mockAgent(page: Page, seen: Record<string, unknown>[]) {
  await page.route("**/api/agent-step", async route => {
    const body = route.request().postDataJSON() as { messages: { role: string }[] } & Record<string, unknown>;
    seen.push(body);
    const toolTurn = body.messages.some(m => m.role === "tool");
    const payload = toolTurn
      ? { done: true, text: "He ajustado la intro y cerrado con una llamada a la acción.", toolCalls: [] }
      : { done: true, text: "", toolCalls: [
          { id: "c1", name: "setClipProps", args: { clipId: "title-1", props: { titulo: "Título mejorado" } } },
          { id: "c2", name: "trimClip", args: { clipId: "title-1", durationSec: 5 } },
          { id: "c3", name: "deleteClip", args: { clipId: "badge-1" } },
          { id: "c4", name: "addClip", args: { type: "cta", startSec: 9, durationSec: 3, track: 2, props: { titulo: "Suscríbete" } } },
        ] };
    await route.fulfill({ contentType: "text/event-stream", body: `data: ${JSON.stringify(payload)}\n\n` });
  });
}

const openChat = (page: Page) => page.getByRole("navigation", { name: "Panel lateral" }).getByRole("button", { name: "IA", exact: true }).click();
const input = (page: Page) => page.getByPlaceholder("Escribe una instrucción para el agente…");

test("la propuesta de la IA se ve en chat, timeline y lienzo, y se acepta cambio a cambio", async ({ page, request }) => {
  const id = await open(page, request, "QA propuesta");
  const seen: Record<string, unknown>[] = [];
  await mockAgent(page, seen);
  await openChat(page);

  // El panel de IA tiene su propio ancho: las pestañas se leen enteras.
  const panelWidth = await page.locator(".left-panel").evaluate(el => el.getBoundingClientRect().width);
  expect(panelWidth).toBeGreaterThanOrEqual(380);
  await expect(page.getByRole("button", { name: "🎬 Montar proyecto" })).toBeVisible();

  await input(page).fill("Acorta la intro y cierra con un CTA");
  await page.getByRole("button", { name: "Enviar →", exact: true }).click();

  // Chat: los cambios en lenguaje normal, sin nombres de herramientas.
  await expect(page.getByText("La IA propone 3 cambios")).toBeVisible();
  const list = page.locator(".ia-proposal-list");
  await expect(list.getByText(/Cambia .*«Título mejorado»/)).toBeVisible();
  await expect(list.getByText(/dura 8 s → 5 s/)).toBeVisible();
  await expect(list.getByText(/Quita .*NUEVO/)).toBeVisible();
  await expect(list.getByText(/Añade .*Suscríbete/)).toBeVisible();
  await expect(page.locator(".ia-panel")).not.toContainText(/setClipProps|trimClip|deleteClip|addClip/);

  // Timeline: lo que cambia y lo que se quita, marcados; lo nuevo y lo que se mueve, como fantasmas. Nada aplicado aún.
  await expect(page.locator(".tl-segment--ai-modified")).toHaveCount(1);
  await expect(page.locator(".tl-segment--ai-removed")).toHaveCount(1);
  await expect(page.locator(".tl-ai-ghost--added")).toHaveCount(1);
  await expect(page.locator(".tl-ai-ghost--moved")).toHaveCount(1);
  let data = await (await request.get(`${API}/api/projects/${id}`)).json();
  expect(data.clips).toHaveLength(2);

  // Lienzo: aviso con la propuesta y el conmutador Ahora / Con la propuesta.
  const banner = page.locator(".ai-proposal-banner");
  await expect(banner).toContainText("3 cambios");
  await expect(banner.getByRole("radio", { name: "Con la propuesta" })).toBeChecked();
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await banner.getByRole("radio", { name: "Ahora" }).click();
  await expect(banner.getByRole("radio", { name: "Ahora" })).toBeChecked();

  // Pulsar un cambio lleva al clip en el timeline.
  await list.getByRole("button", { name: /Cambia .*Título mejorado/ }).click();
  await expect(page.locator(".tl-segment.selected")).toHaveCount(1);

  // Desmarcar «Quita el badge»: desaparece su marca y el botón refleja la aceptación parcial.
  await list.getByRole("checkbox", { name: /Quita .*NUEVO/ }).uncheck();
  await expect(page.locator(".tl-segment--ai-removed")).toHaveCount(0);
  await expect(banner).toContainText("2 cambios de 3");
  await page.getByRole("button", { name: "Aplicar 2 de 3" }).click();
  await expect(page.locator(".ai-proposal-banner")).toHaveCount(0);
  await expect(page.locator(".tl-ai-ghost")).toHaveCount(0);

  const saved = page.waitForResponse(r => r.url().endsWith("/api/projects") && r.request().method() === "POST");
  await page.getByTitle("Guardar proyecto (⌘S)").click();
  expect((await saved).ok()).toBeTruthy();
  data = await (await request.get(`${API}/api/projects/${id}`)).json();
  const byId = new Map((data.clips as { id: string; type: string; durationFrames: number; props: Record<string, unknown> }[]).map(c => [c.id, c]));
  expect(byId.get("title-1")!.props.titulo).toBe("Título mejorado");
  expect(byId.get("title-1")!.durationFrames).toBe(150);
  expect(byId.has("badge-1")).toBeTruthy();
  expect(data.clips.some((c: { type: string }) => c.type === "cta")).toBeTruthy();
});

test("el chat muestra qué ve la IA y se puede pedir un cambio desde el propio clip", async ({ page, request }) => {
  await open(page, request, "QA contexto");
  const seen: Record<string, unknown>[] = [];
  await mockAgent(page, seen);

  // Clic derecho en el clip → «Pedir a la IA…» abre el chat con ese clip como contexto y el campo listo para escribir.
  await page.locator(".tl-segment").first().click({ button: "right" });
  await page.getByText("✨ Pedir a la IA…").click();
  await expect(input(page)).toBeFocused();
  const chip = page.locator(".ia-context-chip").first();
  await expect(chip).toContainText("Título original");
  await expect(chip).toHaveAttribute("aria-pressed", "true");

  await input(page).fill("Hazlo más corto");
  await page.getByRole("button", { name: "Enviar →", exact: true }).click();
  await expect(page.getByText(/La IA propone/)).toBeVisible();
  expect(seen[0]!.selectedClipId).toBe("title-1");
  expect(String(seen[0]!.aiContext)).toContain('Clips seleccionados: ["title-1"]');

  // Quitar el chip: el siguiente mensaje ya no lleva la selección.
  await page.getByRole("button", { name: "Descartar", exact: true }).first().click();
  await chip.click();
  await expect(chip).toHaveAttribute("aria-pressed", "false");
  const before = seen.length;
  await input(page).fill("Otra cosa");
  await page.getByRole("button", { name: "Enviar →", exact: true }).click();
  await expect.poll(() => seen.length).toBeGreaterThan(before);
  expect(seen[before]!.selectedClipId).toBeUndefined();
  expect(String(seen[before]!.aiContext)).not.toContain("Clips seleccionados");
});
