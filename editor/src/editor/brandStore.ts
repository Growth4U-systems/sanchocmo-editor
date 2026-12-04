import { useEffect, useState } from "react";
import type { BrandOverrides } from "../brand/BrandContext";

/**
 * Marca del usuario (config.json → brand) cacheada en el cliente para que el
 * Player del editor y los previews rendericen intro/outro/watermark con el logo
 * y colores reales. `refreshEditorBrand()` tras guardar en Ajustes → Marca.
 */
let current: BrandOverrides | null = null;
let loading: Promise<BrandOverrides | null> | null = null;
const listeners = new Set<(b: BrandOverrides | null) => void>();

export function getEditorBrand(): BrandOverrides | null {
  return current;
}

export function refreshEditorBrand(): Promise<BrandOverrides | null> {
  loading = fetch("/api/config")
    .then(r => r.json())
    .then((cfg: { brand?: BrandOverrides }) => {
      current = cfg.brand && Object.keys(cfg.brand).length ? cfg.brand : null;
      listeners.forEach(l => l(current));
      return current;
    })
    .catch(() => current)
    .finally(() => { loading = null; });
  return loading;
}

export function useEditorBrand(): BrandOverrides | null {
  const [brand, setBrand] = useState<BrandOverrides | null>(current);
  useEffect(() => {
    listeners.add(setBrand);
    if (!current && !loading) void refreshEditorBrand();
    return () => { listeners.delete(setBrand); };
  }, []);
  return brand;
}
