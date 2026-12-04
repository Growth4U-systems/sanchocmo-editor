import type { ElementPack, LegacyCustomElement } from "../registry/elementPack";
import {
  elementPackToLegacy,
  exportElementPacksPayload,
  legacyToElementPack,
  newElementId,
  normalizeElementPack,
  parseElementPackImport,
} from "../registry/elementPack";

/** @deprecated Use ElementPack — alias para compatibilidad */
export type CustomElement = LegacyCustomElement;

const STORAGE_KEY = "aieditor-custom-elements";

function loadRaw(): LegacyCustomElement[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]") as unknown[];
    if (!Array.isArray(raw)) return [];
    return raw
      .map(item => {
        const pack = normalizeElementPack(item);
        return pack ? elementPackToLegacy({ ...pack, source: "user" }) : null;
      })
      .filter((e): e is LegacyCustomElement => e !== null);
  } catch {
    return [];
  }
}

export function loadCustomElements(): CustomElement[] {
  return loadRaw();
}

export function saveCustomElements(items: CustomElement[]): void {
  const packs = items.map(legacyToElementPack);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(packs));
}

export function addCustomElement(el: CustomElement): CustomElement[] {
  const items = [el, ...loadCustomElements().filter(e => e.id !== el.id)];
  saveCustomElements(items);
  return items;
}

export function updateCustomElement(id: string, patch: Partial<Pick<CustomElement, "name" | "icon">>): CustomElement[] {
  const items = loadCustomElements().map(e => e.id === id ? { ...e, ...patch } : e);
  saveCustomElements(items);
  return items;
}

export function replaceCustomElement(el: CustomElement): CustomElement[] {
  const items = loadCustomElements().map(e => e.id === el.id ? el : e);
  if (!items.some(e => e.id === el.id)) {
    items.unshift(el);
  }
  saveCustomElements(items);
  return items;
}

export function duplicateCustomElement(id: string): CustomElement[] {
  const el = loadCustomElements().find(e => e.id === id);
  if (!el) return loadCustomElements();
  const copy: CustomElement = {
    ...el,
    id: newElementId(),
    name: `${el.name} (copia)`,
    props: { ...el.props },
    transform: el.transform ? { ...el.transform } : undefined,
    createdAt: Date.now(),
  };
  return addCustomElement(copy);
}

export function deleteCustomElement(id: string): CustomElement[] {
  const items = loadCustomElements().filter(e => e.id !== id);
  saveCustomElements(items);
  return items;
}

function isCustomElement(v: unknown): v is CustomElement {
  return normalizeElementPack(v) !== null;
}

export function exportCustomElementsPayload(elements: CustomElement[]): string {
  return exportElementPacksPayload(elements.map(legacyToElementPack));
}

export function parseCustomElementsImport(json: string): CustomElement[] {
  return parseElementPackImport(json).map(elementPackToLegacy);
}

export function mergeCustomElements(imported: CustomElement[]): CustomElement[] {
  const byId = new Map(loadCustomElements().map(e => [e.id, e]));
  for (const el of imported) {
    byId.set(el.id, el);
  }
  const items = [...byId.values()].sort((a, b) => b.createdAt - a.createdAt);
  saveCustomElements(items);
  return items;
}

export function mergeElementPacks(imported: ElementPack[]): CustomElement[] {
  return mergeCustomElements(imported.map(elementPackToLegacy));
}

export type ProjectFile = {
  version?: number;
  name: string;
  clips: unknown[];
  customElements?: CustomElement[];
  exportedAt?: string;
};

export function parseProjectFile(json: string): ProjectFile {
  const parsed = JSON.parse(json) as ProjectFile;
  if (!parsed.name || !Array.isArray(parsed.clips)) {
    throw new Error("Archivo de proyecto inválido: debe contener { name, clips }");
  }
  const elements = Array.isArray(parsed.customElements)
    ? parsed.customElements.filter(isCustomElement)
    : [];
  return { ...parsed, customElements: elements };
}

export function buildProjectFile(name: string, clips: unknown[], elements: CustomElement[]): ProjectFile {
  return {
    version: 2,
    name,
    clips,
    customElements: elements,
    exportedAt: new Date().toISOString(),
  };
}

export type { ElementPack };
