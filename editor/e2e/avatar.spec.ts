import { test, expect } from "@playwright/test";

const API = "http://127.0.0.1:3302";

test("avatar HeyGen: elegir avatar y voz, generar desde un guion y añadirlo al timeline en el formato del proyecto", async ({ page, request }) => {
  await request.post(`${API}/api/config`, { data: { anthropicKey: "mock-key", preferences: { onboardingDone: true, autoSave: false } } });
  const res = await request.post(`${API}/api/projects/create`, { data: { name: "QA avatar", clips: [] } });
  expect(res.ok()).toBeTruthy();
  const project = await res.json() as { id: string };

  await page.goto("/");
  await page.getByRole("button", { name: /^QA avatar/ }).click();
  await expect(page.getByTitle("Guardar proyecto (⌘S)")).toBeVisible();
  const tip = page.locator(".onboarding-tip--timeline").getByRole("button", { name: "Entendido" });
  if (await tip.isVisible().catch(() => false)) await tip.click();

  await page.getByRole("navigation", { name: "Panel lateral" }).getByRole("button", { name: "IA", exact: true }).click();
  await page.getByRole("button", { name: /Media IA/ }).click();
  await page.getByRole("radio", { name: /Avatar que habla/ }).click();

  const generate = page.getByRole("button", { name: /Generar avatar/ });
  await expect(generate).toBeDisabled();

  // El avatar propio trae su voz: al elegirlo queda seleccionada sin tocar el desplegable.
  await page.getByRole("radio", { name: "Avatar de prueba" }).click();
  await expect(page.getByLabel("Voz", { exact: true })).toHaveValue("voice_mock_es");
  await expect(generate).toBeDisabled();

  await page.getByPlaceholder(/Hola, soy Marta/).fill("Hola, esto es una prueba del avatar dentro del editor.");
  await expect(page.getByText(/caracteres · ≈ \d+ s/)).toBeVisible();

  const sent = page.waitForRequest(r => r.url().endsWith("/api/heygen/avatar"));
  await generate.click();
  const body = (await sent).postDataJSON() as Record<string, unknown>;
  expect(body).toMatchObject({ avatarId: "lk_mock_1", voiceId: "voice_mock_es", aspectRatio: "16:9", projectId: project.id });

  await expect(page.getByRole("button", { name: "+ Añadir al timeline" })).toBeVisible({ timeout: 20_000 });
  if (process.env.AVATAR_SHOT) await page.screenshot({ path: process.env.AVATAR_SHOT, fullPage: false });
  await page.getByRole("button", { name: "+ Añadir al timeline" }).click();
  await expect(page.locator(".tl-segment").first()).toBeVisible();

  const assets = await (await request.get(`${API}/api/assets?type=video&projectId=${project.id}`)).json() as { name: string }[];
  expect(assets.some(a => /^heygen_mock_\d+\.mp4$/.test(a.name))).toBeTruthy();
});
