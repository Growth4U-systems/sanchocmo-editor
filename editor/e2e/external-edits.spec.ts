import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
const API = "http://127.0.0.1:3302";
const titleClip = { id: "title-1", type: "text", track: 2, startFrame: 0, durationFrames: 180, props: { titulo: "Título original", subtitulo: "Conservar" } };
const addBadge = { ops: [{ name: "addClip", args: { type: "badge", startSec: 1, durationSec: 3, track: 3 } }] };

async function seed(page: Page, request: APIRequestContext, name: string) {
  await request.post(`${API}/api/config`, { data: { anthropicKey: "mock-key", preferences: { onboardingDone: true, autoSave: false } } });
  const res = await request.post(`${API}/api/projects/create`, { data: { name, clips: [titleClip], scenes: [{ id: "scene-a", name: "Escena A", clips: [titleClip] }], activeSceneId: "scene-a" } });
  expect(res.ok()).toBeTruthy(); const project = await res.json();
  await page.goto("/");
  await page.getByRole("button", { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByTitle("Guardar proyecto (⌘S)")).toBeVisible();
  await page.locator(".onboarding-tip--timeline").getByRole("button", { name: "Entendido" }).click();
  return project.id as string;
}
async function save(page: Page) {
  const saved = page.waitForResponse(r => r.url().endsWith("/api/projects") && r.request().method() === "POST");
  await page.getByTitle("Guardar proyecto (⌘S)").click(); return saved;
}
async function load(request: APIRequestContext, id: string) { return (await request.get(`${API}/api/projects/${id}`)).json(); }

test("una edición externa aparece sin recargar, se puede deshacer y no se pierde al guardar", async ({ page, request }) => {
  const id = await seed(page, request, "QA externo");
  await expect(page.locator(".tl-segment")).toHaveCount(1);

  const applied = await request.post(`${API}/api/projects/${id}/ops`, { data: addBadge });
  expect(applied.ok()).toBeTruthy();
  await expect(page.locator(".tl-segment")).toHaveCount(2);
  await expect(page.getByText("Proyecto actualizado desde fuera del editor")).toBeVisible();
  await expect(page.locator(".external-change-banner")).toHaveCount(0);

  // Guardar tras la recarga no choca (el editor ya conoce la revisión nueva) ni pisa el clip externo.
  expect((await save(page)).status()).toBe(200);
  expect((await load(request, id)).clips).toHaveLength(2);

  await page.keyboard.press("Meta+z");
  await expect(page.locator(".tl-segment")).toHaveCount(1);
});

test("con cambios sin guardar, la edición externa avisa en vez de pisar; se puede cargar o mantener", async ({ page, request }) => {
  const id = await seed(page, request, "QA conflicto");
  await page.locator(".topbar-project-name").fill("QA conflicto editado");

  expect((await request.post(`${API}/api/projects/${id}/ops`, { data: addBadge })).ok()).toBeTruthy();
  const banner = page.locator(".external-change-banner");
  await expect(banner).toBeVisible();
  await expect(page.locator(".tl-segment")).toHaveCount(1);

  await banner.getByRole("button", { name: "Cargar cambios externos" }).click();
  await expect(page.locator(".tl-segment")).toHaveCount(2);
  await expect(banner).toHaveCount(0);

  // Segundo cambio externo con el editor otra vez sucio: esta vez gana la versión local.
  await page.locator(".topbar-project-name").fill("QA conflicto local");
  expect((await request.post(`${API}/api/projects/${id}/ops`, { data: { ops: [{ name: "addClip", args: { type: "badge", startSec: 5, durationSec: 2, track: 4 } }] } })).ok()).toBeTruthy();
  await expect(banner).toBeVisible();
  await banner.getByRole("button", { name: "Mantener los míos" }).click();
  expect((await save(page)).status()).toBe(200);
  const data = await load(request, id);
  expect(data.name).toBe("QA conflicto local");
  expect(data.clips).toHaveLength(2);
});

test("guardar sobre una revisión obsoleta pregunta antes de sobrescribir", async ({ page, request }) => {
  const id = await seed(page, request, "QA obsoleto");
  // Sin eventos del servidor: el editor no se entera del cambio externo hasta que guarda.
  await page.route("**/api/projects/*/events", route => route.abort());
  await page.reload();
  await page.getByRole("button", { name: /^QA obsoleto/ }).click();
  await expect(page.getByTitle("Guardar proyecto (⌘S)")).toBeVisible();
  expect((await request.post(`${API}/api/projects/${id}/ops`, { data: addBadge })).ok()).toBeTruthy();

  await page.locator(".topbar-project-name").fill("QA obsoleto editado");
  page.once("dialog", dialog => void dialog.dismiss());
  expect((await save(page)).status()).toBe(409);
  await expect(page.locator(".external-change-banner")).toBeVisible();
  expect((await load(request, id)).clips).toHaveLength(2);
});

test("stills devuelve fotogramas reales de la escena en el formato del proyecto", async ({ request }) => {
  const created = await request.post(`${API}/api/projects/create`, { data: { name: "QA stills", clips: [titleClip], renderPresetId: "vertical" } });
  const { id } = await created.json();
  const res = await request.post(`${API}/api/projects/${id}/stills`, { data: { seconds: [0.5, 3] }, timeout: 150_000 });
  expect(res.ok()).toBeTruthy();
  const data = await res.json();
  expect([data.width, data.height, data.totalFrames]).toEqual([1080, 1920, 180]);
  expect(data.frames.map((f: { frame: number }) => f.frame)).toEqual([15, 90]);
  for (const f of data.frames) expect(Buffer.from(f.image.split(",")[1], "base64").length).toBeGreaterThan(2000);
  expect(data.frames[0].image.startsWith("data:image/jpeg;base64,")).toBeTruthy();
});

test("capas animadas: se crean con un preset, se editan a mano y se guardan como keyframes explícitos", async ({ page, request }) => {
  await request.post(`${API}/api/config`, { data: { anthropicKey: "mock-key", preferences: { onboardingDone: true, autoSave: false } } });
  const clip = { id: "fb-1", type: "freeblock", track: 2, startFrame: 0, durationFrames: 120,
    props: { html: '<div class="card"><h1 data-layer="titulo">Edita con IA</h1><p data-layer="sub">Termina a mano</p></div>', css: ".card{color:#fff;font-size:6cqw}" } };
  const created = await request.post(`${API}/api/projects/create`, { data: { name: "QA capas", clips: [clip], scenes: [{ id: "scene-a", name: "Escena A", clips: [clip] }], activeSceneId: "scene-a" } });
  const { id } = await created.json();
  await page.goto("/");
  await page.getByRole("button", { name: /^QA capas/ }).click();
  await page.locator(".onboarding-tip--timeline").getByRole("button", { name: "Entendido" }).click();
  await page.locator(".tl-segment").first().click();

  await page.getByRole("button", { name: "+ Animar «titulo»" }).click();
  await expect(page.locator(".layer-card")).toHaveCount(1);
  await page.locator(".layer-body").getByLabel("Animar por").selectOption("word");
  await page.getByLabel("Opacidad: valor del keyframe 1").fill("0.2");
  await page.getByLabel("Opacidad: curva hasta el siguiente keyframe").first().selectOption("spring-bouncy");
  if (process.env.LAYERS_SHOT) await page.screenshot({ path: process.env.LAYERS_SHOT });

  expect((await save(page)).status()).toBe(200);
  const layers = (await load(request, id)).clips[0].props.layers;
  expect(layers).toHaveLength(1);
  expect([layers[0].target, layers[0].split, layers[0].stagger.frames]).toEqual(["titulo", "word", 3]);
  expect(layers[0].tracks.opacity[0]).toEqual({ frame: 6, value: 0.2, ease: { spring: { damping: 12, stiffness: 180 } } });
  expect(layers[0].tracks.selfY.map((k: { frame: number }) => k.frame)).toEqual([6, 21]);

  // Lo que hace la IA por la puerta externa aparece en el mismo editor de capas.
  const ops = await request.post(`${API}/api/projects/${id}/ops`, { data: { ops: [{ name: "setLayerMotion", args: { clipId: "fb-1", layers: [{ target: "sub", preset: "wipe-right", at: 0.6 }] } }] } });
  expect(ops.ok()).toBeTruthy();
  await expect(page.locator(".layer-card")).toHaveCount(2);
});

test("revisión de oficio sin IA y dirección de arte del proyecto", async ({ page, request }) => {
  await request.post(`${API}/api/config`, { data: { anthropicKey: "mock-key", preferences: { onboardingDone: true, autoSave: false } } });
  const transform = (x: number) => ({ x, y: 20, w: 10, h: 8, rotation: 0, opacity: 1, lockAspect: false });
  const badges = [0, 1, 2, 3, 4].map(i => ({ id: `b${i}`, type: "badge", track: 2, startFrame: i * 70, durationFrames: 60, props: { texto: `Dato ${i}`, motion: "hero" }, transform: transform(15 + i * 14) }));
  const design = { id: "fb-1", type: "freeblock", track: 3, startFrame: 0, durationFrames: 120, transform: { ...transform(50), y: 70, w: 60, h: 30 },
    props: { html: '<h1 data-layer="titulo">Edita con IA</h1>', css: "h1{color:#fff;font-size:8cqw}" } };
  const clips = [...badges, design];
  const created = await request.post(`${API}/api/projects/create`, { data: { name: "QA oficio", clips, scenes: [{ id: "scene-a", name: "Escena A", clips }], activeSceneId: "scene-a" } });
  const { id } = await created.json();
  await page.goto("/");
  await page.getByRole("button", { name: /^QA oficio/ }).click();
  await page.locator(".onboarding-tip--timeline").getByRole("button", { name: "Entendido" }).click();

  await page.getByRole("button", { name: /Revisar oficio/ }).click();
  const review = page.getByRole("region", { name: "Revisión de oficio" });
  await expect(review).toContainText("5 de 5 gráficos entran igual");
  if (process.env.CRAFT_SHOT) await page.screenshot({ path: process.env.CRAFT_SHOT });
  await review.getByRole("button", { name: /3 gráficos seguidos con la misma entrada/ }).click();
  await expect(page.locator(".tl-segment.selected, .tl-segment.is-selected")).toHaveCount(1);

  // Variar las entradas a mano hace desaparecer el aviso: la revisión se recalcula sola.
  await request.post(`${API}/api/projects/${id}/ops`, { data: { ops: ["kpi", "panel", "cta"].map((motion, i) => ({ name: "setClipProps", args: { clipId: `b${i}`, props: { motion } } })) } });
  await expect(review).not.toContainText("gráficos entran igual");

  // Dirección de arte: la entrada creada a mano usa la duración del estilo elegido y se guarda con el proyecto.
  await page.locator(".tl-segment", { hasText: "Diseño libre" }).click();
  await page.getByLabel("Dirección de arte del proyecto").selectOption("elegante");
  await page.getByRole("button", { name: "+ Animar «titulo»" }).click();
  expect((await save(page)).status()).toBe(200);
  const saved = await load(request, id);
  expect(saved.motionStyle).toEqual({ preset: "elegante" });
  const opacity = saved.clips.find((c: { id: string }) => c.id === "fb-1").props.layers[0].tracks.opacity;
  expect(opacity[1].frame - opacity[0].frame).toBe(24);
});

test("keyframes: se arrastran en la línea de tiempo y su curva se edita a mano", async ({ page, request }) => {
  await request.post(`${API}/api/config`, { data: { anthropicKey: "mock-key", preferences: { onboardingDone: true, autoSave: false } } });
  const layers = [
    { target: "titulo", tracks: { opacity: [{ frame: 30, value: 0, ease: { bezier: [0.16, 1, 0.3, 1] } }, { frame: 60, value: 1 }] } },
    { target: "sub", tracks: { scale: [{ frame: 30, value: 1 }] } },
  ];
  const clip = { id: "fb-1", type: "freeblock", track: 2, startFrame: 30, durationFrames: 150,
    transform: { x: 50, y: 50, w: 80, h: 60, rotation: 0, opacity: 1, lockAspect: false },
    props: { html: '<h1 data-layer="titulo">Edita con IA</h1><p data-layer="sub">Termina a mano</p>', css: "h1{color:#fff;font-size:8cqw;margin:0}p{color:#fff;font-size:5cqw;margin:6cqh 0 0}", layers } };
  const created = await request.post(`${API}/api/projects/create`, { data: { name: "QA keyframes", clips: [clip], scenes: [{ id: "scene-a", name: "Escena A", clips: [clip] }], activeSceneId: "scene-a" } });
  const { id } = await created.json();
  await page.goto("/");
  await page.getByRole("button", { name: /^QA keyframes/ }).click();
  await page.locator(".onboarding-tip--timeline").getByRole("button", { name: "Entendido" }).click();

  const markers = page.locator(".tl-kf-marker");
  await expect(markers).toHaveCount(2);
  const first = await markers.nth(0).boundingBox();
  const second = await markers.nth(1).boundingBox();
  const pxPerFrame = (second!.x - first!.x) / 30;
  expect(pxPerFrame).toBeGreaterThan(0.5);

  // Arrastra el segundo keyframe 20 frames a la derecha.
  await page.mouse.move(second!.x + second!.width / 2, second!.y + second!.height / 2);
  await page.mouse.down();
  await page.mouse.move(second!.x + second!.width / 2 + pxPerFrame * 20, second!.y + second!.height / 2, { steps: 6 });
  await page.mouse.up();
  expect((await save(page)).status()).toBe(200);
  let opacity = (await load(request, id)).clips[0].props.layers[0].tracks.opacity;
  expect(opacity.map((k: { frame: number }) => k.frame)).toEqual([30, 80]);
  expect(opacity[0].ease).toEqual({ bezier: [0.16, 1, 0.3, 1] });

  // Deshacer devuelve el keyframe a su sitio.
  await page.keyboard.press("Meta+z");
  expect((await save(page)).status()).toBe(200);
  expect((await load(request, id)).clips[0].props.layers[0].tracks.opacity.map((k: { frame: number }) => k.frame)).toEqual([30, 60]);

  // Doble clic sobre un elemento del lienzo abre su capa en el inspector.
  await page.locator(".tl-segment").first().click();
  await page.locator(".tl-kf-marker").nth(1).click();
  await expect(page.locator(".layer-card").nth(1).locator(".layer-body")).toHaveCount(0);
  const sub = await page.locator('[data-layer="sub"]').first().boundingBox();
  await page.mouse.dblclick(sub!.x + sub!.width / 2, sub!.y + sub!.height / 2);
  await expect(page.locator(".layer-card").nth(1).locator(".layer-body")).toBeVisible();
  await page.locator(".layer-card").first().locator(".layer-name").click();

  // Editor de curva: pasar a muelle y ajustar la amortiguación.
  await page.getByRole("button", { name: "Opacidad: editar la curva del keyframe 1" }).click();
  await page.getByRole("button", { name: "Muelle", exact: true }).click();
  await page.getByLabel(/Amortiguación/).fill("9");
  if (process.env.EASE_SHOT) await page.locator(".layer-card").first().screenshot({ path: process.env.EASE_SHOT });
  expect((await save(page)).status()).toBe(200);
  opacity = (await load(request, id)).clips[0].props.layers[0].tracks.opacity;
  expect(opacity[0].ease).toEqual({ spring: { damping: 9, stiffness: 200 } });
});
