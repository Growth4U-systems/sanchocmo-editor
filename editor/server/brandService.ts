/**
 * Marca del usuario (config.json → brand): nombre, web, eslogan, logo y colores.
 * - `brandForRender` → inputProps.brand para el render headless (logo con URL absoluta)
 * - `brandPromptContext` → contexto para los prompts IA
 * - `saveBrandLogo` → guarda el logo subido en {workspace}/brand/
 */
import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { DIRS, readConfig } from "./userDataService.js";
import type { BrandContext } from "../src/registry/aiPrompts.js";

export function BRAND_ASSETS_DIR(): string {
  return path.join(DIRS.workspace, "brand");
}

export type BrandOverrides = NonNullable<ReturnType<typeof readConfig>["brand"]> & { tagline?: string };

const COLOR_KEYS = ["primary", "secondary", "accent", "text", "teal", "charcoal", "beige", "cream", "white"] as const;

export function getBrand(): BrandOverrides {
  return (readConfig().brand ?? {}) as BrandOverrides;
}

/** Marca para el render: el logo relativo (/brand-assets/…) se absolutiza al servidor. */
export function brandForRender(serverUrl: string): BrandOverrides {
  const b = { ...getBrand() };
  if (b.logo && b.logo.startsWith("/")) b.logo = `${serverUrl}${b.logo}`;
  return b;
}

export function brandPromptContext(): BrandContext {
  const b = getBrand();
  const colors: Record<string, string> = {};
  const rec = b as Record<string, unknown>;
  for (const k of COLOR_KEYS) {
    const v = rec[k];
    if (typeof v === "string" && v.trim()) colors[k] = v.trim();
  }
  return {
    name: typeof b.name === "string" ? b.name.trim() : "",
    web: typeof b.web === "string" ? b.web.trim() : "",
    colors: Object.keys(colors).length ? colors : undefined,
  };
}

const LOGO_EXT = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp"]);

export async function saveBrandLogo(tmpPath: string, originalName: string): Promise<string> {
  const ext = path.extname(originalName).toLowerCase();
  if (!LOGO_EXT.has(ext)) {
    await fsp.unlink(tmpPath).catch(() => {});
    throw new Error("Formato no soportado: usa SVG, PNG, JPG o WebP");
  }
  const dir = BRAND_ASSETS_DIR();
  fs.mkdirSync(dir, { recursive: true });
  const name = `logo-${Date.now()}${ext}`;
  await fsp.copyFile(tmpPath, path.join(dir, name));
  await fsp.unlink(tmpPath).catch(() => {});
  return `/brand-assets/${name}`;
}
