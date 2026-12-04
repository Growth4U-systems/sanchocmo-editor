import { elementPackToLegacy, legacyToElementPack, parseElementPackImport } from "../registry/elementPack";
import type { CustomElement } from "./customElements";
import { mergeCustomElements, replaceCustomElement } from "./customElements";

export type ElementsApiResponse = {
  system: ReturnType<typeof legacyToElementPack>[];
  user: ReturnType<typeof legacyToElementPack>[];
};

export async function fetchElementPacksFromServer(): Promise<ElementsApiResponse> {
  const res = await fetch("/api/elements");
  if (!res.ok) throw new Error("No se pudieron cargar los elementos");
  return res.json() as Promise<ElementsApiResponse>;
}

export async function saveElementPackToServer(pack: ReturnType<typeof legacyToElementPack>): Promise<void> {
  const res = await fetch("/api/elements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pack),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error ?? "Error al guardar elemento");
  }
}

export async function deleteElementPackFromServer(id: string): Promise<void> {
  const res = await fetch(`/api/elements/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    throw new Error("Error al eliminar elemento");
  }
}

export async function importElementPacksJson(json: string): Promise<CustomElement[]> {
  const res = await fetch("/api/elements/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ json }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error ?? "JSON inválido");
  }
  const data = await res.json() as { imported: ReturnType<typeof legacyToElementPack>[] };
  const legacy = data.imported.map(elementPackToLegacy);
  return mergeCustomElements(legacy);
}

export function packsToCustomElements(packs: ReturnType<typeof legacyToElementPack>[]): CustomElement[] {
  return packs.map(elementPackToLegacy);
}

export async function persistCustomElement(el: CustomElement): Promise<void> {
  await saveElementPackToServer(legacyToElementPack(el));
  replaceCustomElement(el);
}

export { parseElementPackImport, elementPackToLegacy, legacyToElementPack };
