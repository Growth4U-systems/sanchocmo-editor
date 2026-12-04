import { useCallback, useState } from "react";
import { formatAiError } from "../components/ia/formatAiError";
import type { RefItem } from "../components/ia/ReferenciasUpload";
import { detectAssetType, uploadAssetFile } from "../components/ia/uploadAsset";

export type IaGenState<T> = {
  result: T | null;
  busy: boolean;
  error: string;
  generate: (body: Record<string, unknown>, transform: (data: unknown) => T) => Promise<T | null>;
  reset: () => void;
  setResult: React.Dispatch<React.SetStateAction<T | null>>;
};

/** Patrón reutilizable: fetch JSON a un endpoint POST, maneja busy/error */
export function useIaGeneration<T>(endpoint: string): IaGenState<T> {
  const [result, setResult] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const generate = useCallback(async (
    body: Record<string, unknown>,
    transform: (data: unknown) => T,
  ): Promise<T | null> => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json() as { error?: string };
      if (!res.ok) throw new Error(data.error ?? "Error");
      const transformed = transform(data);
      setResult(transformed);
      return transformed;
    } catch (e) {
      setError(formatAiError(e instanceof Error ? e.message : "Error"));
      return null;
    } finally {
      setBusy(false);
    }
  }, [endpoint]);

  const reset = useCallback(() => {
    setResult(null);
    setError("");
  }, []);

  return { result, busy, error, generate, reset, setResult };
}

/** Sube un array de RefItem al servidor y devuelve las referencias listas para la API */
export async function uploadRefs(
  refs: RefItem[],
  max = 3,
): Promise<{ url: string; type: "video" | "image"; name: string; prompt: string }[]> {
  const out: { url: string; type: "video" | "image"; name: string; prompt: string }[] = [];
  for (const r of refs.slice(0, max)) {
    const assetType = detectAssetType(r.file);
    if (assetType === "audio") continue;
    const url = await uploadAssetFile(r.file, assetType === "video" ? "video" : "image");
    out.push({ url, type: assetType === "video" ? "video" : "image", name: r.name, prompt: r.prompt });
  }
  return out;
}
