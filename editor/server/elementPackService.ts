import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { DIRS, ensureWorkspaceStructure } from "./workspaceService.js";
import {
  normalizeElementPack,
  exportElementPacksPayload,
  parseElementPackImport,
  type ElementPack,
} from "../src/registry/elementPack.js";
import { exportClipTypesSchema, buildLlmTypesDoc } from "../src/registry/index.js";
import { elementPackSchemaDoc } from "../src/registry/elementPack.js";
import { SYSTEM_ELEMENT_PACKS } from "../src/elements/systemCatalog.js";

function elementFilePath(id: string): string {
  return path.join(DIRS.elements, `${id}.json`);
}

function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "elemento";
}

async function readUserPacks(): Promise<ElementPack[]> {
  ensureWorkspaceStructure();
  if (!fs.existsSync(DIRS.elements)) return [];
  const files = (await fsp.readdir(DIRS.elements)).filter(f => f.endsWith(".json"));
  const packs: ElementPack[] = [];
  for (const file of files) {
    try {
      const raw = JSON.parse(await fsp.readFile(path.join(DIRS.elements, file), "utf-8"));
      const pack = normalizeElementPack(raw);
      if (pack && pack.source !== "system") {
        packs.push({ ...pack, source: "user" });
      }
    } catch {
      // skip invalid files
    }
  }
  return packs.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}

export async function listAllElementPacks(): Promise<{ system: ElementPack[]; user: ElementPack[] }> {
  const user = await readUserPacks();
  return { system: SYSTEM_ELEMENT_PACKS, user };
}

export async function saveUserElementPack(pack: ElementPack): Promise<ElementPack> {
  ensureWorkspaceStructure();
  const normalized = normalizeElementPack({ ...pack, source: "user" });
  if (!normalized) throw new Error("Element Pack inválido");
  const id = normalized.id || `user-${slugify(normalized.name)}`;
  const toSave: ElementPack = { ...normalized, id, source: "user", createdAt: normalized.createdAt ?? Date.now() };
  await fsp.writeFile(elementFilePath(id), JSON.stringify(toSave, null, 2), "utf-8");
  return toSave;
}

export async function deleteUserElementPack(id: string): Promise<boolean> {
  const filePath = elementFilePath(id);
  if (!fs.existsSync(filePath)) return false;
  await fsp.unlink(filePath);
  return true;
}

export async function importUserElementPacks(json: string): Promise<ElementPack[]> {
  const imported = parseElementPackImport(json);
  const saved: ElementPack[] = [];
  for (const pack of imported) {
    saved.push(await saveUserElementPack(pack));
  }
  return saved;
}

export function getElementsSchema() {
  return {
    clipTypes: exportClipTypesSchema(),
    elementPack: elementPackSchemaDoc(),
    llmTypesDoc: buildLlmTypesDoc(),
  };
}

export { exportElementPacksPayload };
