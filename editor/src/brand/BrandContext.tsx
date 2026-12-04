import React, { createContext, useContext, useMemo } from "react";
import { staticFile } from "remotion";
import { brand as defaultBrand } from "./config";
import { colors as defaultColors } from "./colors";

/** Marca efectiva (defaults + overrides del usuario guardados en config.json → brand). */
export type BrandOverrides = {
  name?: string;
  tagline?: string;
  web?: string;
  /** URL (absoluta o relativa al servidor) del logo del usuario; vacío = logo por defecto */
  logo?: string;
  primary?: string;
  secondary?: string;
  accent?: string;
  text?: string;
  teal?: string;
  charcoal?: string;
  beige?: string;
  cream?: string;
  white?: string;
};

export type BrandTheme = {
  name: string;
  tagline: string;
  web: string;
  logoSrc: string;
  colors: typeof defaultColors;
};

function clean(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

export function resolveBrand(overrides?: BrandOverrides | null): BrandTheme {
  const o = overrides ?? {};
  const c = { ...defaultColors };
  for (const k of Object.keys(c) as (keyof typeof defaultColors)[]) {
    const v = clean(o[k as keyof BrandOverrides]);
    if (v && /^#[0-9a-f]{3,8}$/i.test(v)) (c as Record<string, string>)[k] = v;
  }
  return {
    name: clean(o.name) ?? defaultBrand.name,
    tagline: clean(o.tagline) ?? defaultBrand.tagline,
    web: clean(o.web) ?? defaultBrand.social.web,
    logoSrc: clean(o.logo) ?? staticFile(defaultBrand.logo.white.replace(/^\//, "")),
    colors: c,
  };
}

const BrandContext = createContext<BrandTheme | null>(null);

export const BrandProvider: React.FC<{ brand?: BrandOverrides | null; children: React.ReactNode }> = ({ brand, children }) => {
  const value = useMemo(() => resolveBrand(brand), [brand]);
  return <BrandContext.Provider value={value}>{children}</BrandContext.Provider>;
};

/** Marca efectiva; fuera de un provider devuelve los defaults. */
export function useBrand(): BrandTheme {
  const ctx = useContext(BrandContext);
  return ctx ?? resolveBrand(null);
}
