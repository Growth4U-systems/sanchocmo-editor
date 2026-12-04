import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
const API = "http://127.0.0.1:3302";
const titleClip = { id: "title-1", type: "text", track: 2, startFrame: 0, durationFrames: 180, props: { titulo: "Título original", subtitulo: "Conservar" } };
async function seed(page: Page, request: APIRequestContext, name: string, html = false) {
  await request.post(`${API}/api/config`, { data: { anthropicKey: "mock-key", preferences: { onboardingDone: true, autoSave: false } } });
  const clip = html ? { ...titleClip, type: "freeblock", props: { html: '<h1 class="title">Texto editable</h1>', css: '.title{font-size:42px;color:#fff}' } } : titleClip;
  const res = await request.post(`${API}/api/projects/create`, { data: { name, clips: [clip], scenes: [{ id: "scene-a", name: "Escena A", clips: [clip] }], activeSceneId: "scene-a" } });
  expect(res.ok()).toBeTruthy(); const project = await res.json();
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByTitle("Guardar proyecto (⌘S)")).toBeVisible();
  await expect.poll(() => page.evaluate(() => Array.from(document.fonts).some(f => f.family.replace(/['\"]/g, "") === "Figtree" && f.status === "loaded"))).toBe(true);
  await page.locator(".onboarding-tip--timeline").getByRole("button", { name: "Entendido" }).click();
  return project.id as string;
}
async function chat(page: Page) { await page.getByRole("navigation", { name: "Panel lateral" }).getByRole("button", { name: "IA", exact: true }).click(); }
async function save(page: Page) {
  const saved = page.waitForResponse(r => r.url().endsWith("/api/projects") && r.request().method() === "POST");
  await page.getByTitle("Guardar proyecto (⌘S)").click(); expect((await saved).ok()).toBeTruthy();
}
async function load(request: APIRequestContext, id: string) { return (await request.get(`${API}/api/projects/${id}`)).json(); }

test("selección, borrador, guardar/reabrir, aplicar y deshacer conservan el proyecto", async ({ page, request }) => {
  const id = await seed(page, request, "QA borrador");
  let selected: string | undefined;
  let failRefinement = false;
  await page.route("**/api/agent-step", async route => {
    if (failRefinement) { await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Proveedor temporalmente indisponible" }) }); return; }
    const body = route.request().postDataJSON(); selected = body.selectedClipId;
    const toolTurn = body.messages.some((m: { role: string }) => m.role === "tool");
    await route.fulfill({ contentType: "text/event-stream", body: `data: ${JSON.stringify(toolTurn ? { done: true, text: "Propuesta preparada.", toolCalls: [] } : { done: true, text: "", toolCalls: [{ id: "call-a", name: "setClipProps", args: { clipId: "title-1", props: { titulo: "Título mejorado" } } }] })}\n\n` });
  });
  await page.locator(".tl-segment").first().click(); await chat(page);
  await page.getByPlaceholder("Escribe una instrucción para el agente…").fill("Mejora este título");
  await page.getByRole("button", { name: "Enviar →", exact: true }).click();
  await expect(page.getByRole("button", { name: "Aplicar al timeline", exact: true })).toBeVisible();
  expect(selected).toBe("title-1");
  failRefinement = true;
  await page.getByPlaceholder("Escribe una instrucción para el agente…").fill("Refina el diseño");
  await page.getByRole("button", { name: "Enviar →", exact: true }).click();
  await expect(page.getByText("Proveedor temporalmente indisponible", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Aplicar al timeline", exact: true })).toBeVisible();
  await save(page);
  let data = await load(request, id); expect(data.clips[0].props.titulo).toBe("Título original");
  expect(Object.keys(data.chat.drafts)).toHaveLength(1);
  await page.reload(); await page.getByRole("button", { name: /^QA borrador/ }).click(); await chat(page);
  await page.getByRole("button", { name: "Aplicar al timeline", exact: true }).click(); await save(page);
  data = await load(request, id); expect(data.clips[0].props.titulo).toBe("Título mejorado"); expect(data.clips[0].props.subtitulo).toBe("Conservar");
  await page.keyboard.press("Meta+z"); await save(page);
  data = await load(request, id); expect(data.clips[0].props.titulo).toBe("Título original");
});

test("convertir HTML, editar su campo y reabrir mantiene contenido y original", async ({ page, request }) => {
  const id = await seed(page, request, "QA editable", true);
  await page.locator(".tl-segment").first().click();
  await page.getByRole("button", { name: "Convertir textos e imágenes en campos editables" }).click();
  await page.getByLabel("Texto 1", { exact: true }).fill("Contenido actualizado"); await save(page);
  let data = await load(request, id); expect(data.clips[0].props.editable[0].value).toBe("Contenido actualizado");
  expect(data.clips[0].props.originalHtml).toContain("Texto editable");
  await page.reload(); await page.getByRole("button", { name: /^QA editable/ }).click(); await page.locator(".tl-segment").first().click();
  await expect(page.getByLabel("Texto 1", { exact: true })).toHaveValue("Contenido actualizado");
  await page.getByRole("button", { name: "Restaurar HTML original" }).click(); await save(page);
  data = await load(request, id); expect(data.clips[0].props.html).toContain("Texto editable");
});

test("revisión genera muestras reales en horizontal, vertical y cuadrado", async ({ request }) => {
  test.setTimeout(180_000);
  for (const [width, height] of [[640, 360], [360, 640], [480, 480]]) {
    const response = await request.post(`${API}/api/ai/review-render`, { data: { clips: [titleClip], width, height }, timeout: 120_000 });
    const data = await response.json(); expect(response.ok(), JSON.stringify(data)).toBeTruthy();
    expect(data.rendered).toBe(true); expect(data.frames).toHaveLength(3);
    expect(data.frames[1].image).toMatch(/^data:image\/jpeg;base64,/);
  }
});


test("la skill de sistema activa en el Chat sobrevive a guardar, recargar y reabrir", async ({ page, request }) => {
  const id = await seed(page, request, "QA skill persist");
  await chat(page);
  // Recetas ahora viven bajo "Más opciones" (colapsado por defecto, ver
  // IaAdvancedOptions) — hay que abrirlo antes de que exista una receta activa.
  await page.locator(".ia-advanced-head").click();
  const chip = page.locator(".skill-chip", { hasText: "Reel Ventas" });
  await chip.click();
  await expect(chip).toHaveClass(/active/);
  await save(page);
  const data = await load(request, id);
  expect(Object.values(data.chat.activeSkills ?? {})).toContain("sys-reel-ventas");
  await page.reload();
  await page.getByRole("button", { name: /^QA skill persist/ }).click();
  await chat(page);
  // Con una receta ya activa, "Más opciones" se abre solo (mismo criterio que
  // "Director IA" cuando ya hay sugerencias pendientes) — no hace falta abrirlo.
  await expect(page.locator(".skill-chip", { hasText: "Reel Ventas" })).toHaveClass(/active/);
});

test("QualityReview prioriza los frames del clip cambiado y limita las reparaciones automáticas a 2 (T05)", async ({ page, request }) => {
  await seed(page, request, "QA calidad");
  let call = 0;
  let lastFocusClipIds: string[] | undefined;
  await page.route("**/api/agent-step", async route => {
    const body = route.request().postDataJSON();
    const toolTurn = body.messages.some((m: { role: string }) => m.role === "tool");
    if (toolTurn) {
      await route.fulfill({ contentType: "text/event-stream", body: `data: ${JSON.stringify({ done: true, text: "Propuesta preparada.", toolCalls: [] })}\n\n` });
      return;
    }
    call += 1;
    await route.fulfill({ contentType: "text/event-stream", body: `data: ${JSON.stringify({ done: true, text: "", toolCalls: [{ id: `call-${call}`, name: "setClipProps", args: { clipId: "title-1", props: { titulo: `Versión ${call}` } } }] })}\n\n` });
  });
  await page.route("**/api/ai/review-render", async route => {
    lastFocusClipIds = route.request().postDataJSON().focusClipIds;
    await route.fulfill({ contentType: "application/json", body: JSON.stringify({ rendered: true, frames: [], issues: [{ clipId: "title-1", level: "warning", message: "aviso de prueba" }] }) });
  });
  await chat(page);
  await page.getByPlaceholder("Escribe una instrucción para el agente…").fill("Mejora este título");
  await page.getByRole("button", { name: "Enviar →", exact: true }).click();
  await expect(page.getByRole("button", { name: "Aplicar al timeline", exact: true })).toBeVisible();

  const quality = page.locator("details.inspector-details").filter({ hasText: "Comprobar calidad" });
  const openQuality = () => page.getByText("Comprobar calidad", { exact: true }).click();
  const renderSamples = async () => {
    await quality.getByRole("button", { name: /^Renderizar muestras/ }).click();
    await expect(quality.getByText("aviso de prueba")).toBeVisible();
  };

  await openQuality();
  await renderSamples();
  expect(lastFocusClipIds).toEqual(["title-1"]); // prioriza el clip que cambió la propuesta, no toda la escena
  await expect(quality.getByRole("button", { name: /^Preparar corrección \(2 disponibles\)$/ })).toBeVisible();
  await quality.getByRole("button", { name: /^Preparar corrección/ }).click();

  await expect(page.getByRole("button", { name: "Aplicar al timeline", exact: true })).toBeVisible();
  await openQuality();
  await renderSamples();
  await expect(quality.getByRole("button", { name: /^Preparar corrección \(1 disponible\)$/ })).toBeVisible();
  await quality.getByRole("button", { name: /^Preparar corrección/ }).click();

  await expect(page.getByRole("button", { name: "Aplicar al timeline", exact: true })).toBeVisible();
  await openQuality();
  await renderSamples();
  await expect(quality.getByRole("button", { name: /^Preparar corrección/ })).toHaveCount(0);
  await expect(quality.getByText(/límite de correcciones automáticas/)).toBeVisible();
});

test("el editor de filas añade/reordena/quita filas de datos sin pipes ni JSON, y persiste al guardar (T06)", async ({ page, request }) => {
  await request.post(`${API}/api/config`, { data: { anthropicKey: "mock-key", preferences: { onboardingDone: true, autoSave: false } } });
  const barChip = { id: "bars-1", type: "barchart", track: 2, startFrame: 0, durationFrames: 180, props: { titulo: "Resultados", datos: "Ejemplo A|35\nEjemplo B|65" } };
  const res = await request.post(`${API}/api/projects/create`, { data: { name: "QA filas", clips: [barChip], scenes: [{ id: "scene-a", name: "Escena A", clips: [barChip] }], activeSceneId: "scene-a" } });
  expect(res.ok()).toBeTruthy();
  const project = await res.json();
  await page.goto("/");
  await page.getByRole("button", { name: /^QA filas/ }).click();
  await expect(page.getByTitle("Guardar proyecto (⌘S)")).toBeVisible();
  await page.locator(".onboarding-tip--timeline").getByRole("button", { name: "Entendido" }).click();

  await page.locator(".tl-segment").first().click();
  const editor = page.locator(".row-list-editor");
  await expect(editor.locator(".row-list-item")).toHaveCount(2);

  // Añadir fila: no debe desaparecer al soltar el foco (bug encontrado y corregido).
  await editor.getByRole("button", { name: "+ Añadir fila" }).click();
  await expect(editor.locator(".row-list-item")).toHaveCount(3);
  const third = editor.locator(".row-list-item").nth(2);
  await third.getByPlaceholder("Etiqueta").fill("Marzo");
  await third.getByPlaceholder("Valor").fill("91");
  await expect(editor.locator(".row-list-item")).toHaveCount(3); // sigue sin desaparecer tras escribir

  // Reordenar: sube la fila nueva una posición (de 3ª a 2ª).
  await third.getByRole("button", { name: "Subir" }).click();
  await expect(editor.locator(".row-list-item").nth(1).getByPlaceholder("Etiqueta")).toHaveValue("Marzo");

  // Eliminar la fila "Ejemplo A" original (1ª posición).
  await editor.locator(".row-list-item").first().getByRole("button", { name: "Eliminar fila" }).click();
  await expect(editor.locator(".row-list-item")).toHaveCount(2);

  await save(page);
  const data = await load(request, project.id as string);
  expect(data.clips[0].props.datos).toBe("Marzo|91\nEjemplo B|65");
});

test("exporta a MP4 un diseño con texto vinculado y rechaza clips inválidos", async ({ request }) => {
  test.setTimeout(180_000);
  const clip = { ...titleClip, type: "freeblock", durationFrames: 30, props: { html: "<h1>{{title}}</h1>", css: "h1{color:white;font-size:60px}", editable: [{ key: "title", label: "Título", type: "text", value: "Exportación editable" }] } };
  const response = await request.post(`${API}/api/render`, { data: { compositionId: "DynamicSequence", inputProps: { clips: [clip], totalFrames: 30 } }, timeout: 150_000 });
  const data = await response.json(); expect(response.ok(), JSON.stringify(data)).toBeTruthy();
  const movie = await request.get(`${API}${data.downloadUrl}`); expect(movie.ok()).toBeTruthy();
  expect((await movie.body()).length).toBeGreaterThan(1000);
  const bad = await request.post(`${API}/api/ai/review-render`, { data: { clips: [{ ...clip, durationFrames: -3 }] } });
  expect(bad.status()).toBe(400);
});
