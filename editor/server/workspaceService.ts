import os from "os";
import path from "path";
import fs from "fs";
import fsp from "fs/promises";
import { execSync } from "child_process";
import { createHash } from "crypto";

export const LAUNCHER_DIR = path.join(os.homedir(), ".aieditor");
export const LAUNCHER_FILE = path.join(LAUNCHER_DIR, "launcher.json");
const DEFAULT_DIR = path.join(os.homedir(), "AIEditor");

export type LauncherConfig = {
  workspaceDir?: string;
};

export type ProjectRecord = {
  id: string;
  name: string;
  updatedAt: string;
  dir: string;
};

export const PROJECT_VERSION = 2;
export const AUTOSAVE_FILENAME = ".autosave.json";

/**
 * Escribe `contents` en `file` de forma atómica: escribe primero en un archivo
 * temporal en el MISMO directorio (mismo filesystem, requisito para que rename
 * sea atómico en POSIX) y lo renombra encima del destino. Si el proceso muere
 * a mitad de la escritura (OOM, kill -9, corte de luz), el archivo original
 * queda intacto o el temporal queda huérfano — nunca un project.json truncado
 * e irrecuperable a medio escribir.
 */
async function writeFileAtomic(file: string, contents: string): Promise<void> {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
  await fsp.writeFile(tmp, contents, "utf-8");
  await fsp.rename(tmp, file);
}

function writeFileAtomicSync(file: string, contents: string): void {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(tmp, contents, "utf-8");
  fs.renameSync(tmp, file);
}

export type TrackFlagsPayload = {
  muted?: boolean;
  hidden?: boolean;
};

export type BookmarkPayload = {
  id: string;
  frame: number;
  label?: string;
  color?: string;
  note?: string;
};

export type ScenePayload = {
  id: string;
  name: string;
  clips: unknown[];
};

export type SkillPayload = {
  id: string;
  name: string;
  icon: string;
  brief: string;
  hiddenInstructions?: string;
  description?: string;
  source: "system" | "user";
};

export type ChatEntryPayload = {
  role: "user" | "assistant";
  text: string;
  changes?: unknown[];
};

export type ChatPayload = {
  entries: ChatEntryPayload[];
  conversation: unknown[];
  drafts?: Record<string, unknown>;
  activeSkills?: Record<string, string>;
};

export type ProjectPayload = {
  version?: number;
  id: string;
  name: string;
  clips: unknown[];
  scenes?: ScenePayload[];
  activeSceneId?: string;
  customElements?: unknown[];
  trackNames?: Record<string, string>;
  trackState?: Record<string, TrackFlagsPayload>;
  bookmarks?: BookmarkPayload[];
  renderPresetId?: string;
  skills?: SkillPayload[];
  aiContext?: string;
  chat?: ChatPayload;
  /** Dirección de arte del movimiento (ver src/registry/motionStyle.ts). */
  motionStyle?: { preset: string };
  updatedAt: string;
};

export type ProjectSaveBody = {
  name: string;
  clips: unknown[];
  scenes?: ScenePayload[];
  activeSceneId?: string;
  customElements?: unknown[];
  trackNames?: Record<string, string>;
  trackState?: Record<string, TrackFlagsPayload>;
  bookmarks?: BookmarkPayload[];
  renderPresetId?: string;
  skills?: SkillPayload[];
  aiContext?: string;
  chat?: ChatPayload;
  motionStyle?: { preset: string };
};

let activeProjectId: string | null = null;
let activeProjectDir: string | null = null;

export function getActiveProject(): { id: string | null; dir: string | null } {
  return { id: activeProjectId, dir: activeProjectDir };
}

export function setActiveProject(id: string, dir: string): void {
  activeProjectId = id;
  activeProjectDir = dir;
}

export function clearActiveProject(): void {
  activeProjectId = null;
  activeProjectDir = null;
}

function readLauncher(): LauncherConfig {
  const file = LAUNCHER_FILE;
  if (!fs.existsSync(file)) return {};
  try {
    const cfg = JSON.parse(fs.readFileSync(file, "utf-8")) as LauncherConfig;
    return cfg;
  } catch {
    return {};
  }
}

function writeLauncher(cfg: LauncherConfig): void {
  fs.mkdirSync(LAUNCHER_DIR, { recursive: true });
  writeFileAtomicSync(LAUNCHER_FILE, JSON.stringify(cfg, null, 2));
}

export function resolveWorkspaceDir(): string {
  if (process.env.USER_DATA_DIR?.trim()) {
    return path.resolve(process.env.USER_DATA_DIR.trim());
  }
  const launcher = readLauncher();
  if (launcher.workspaceDir) {
    return path.resolve(launcher.workspaceDir);
  }
  return DEFAULT_DIR;
}

export function setWorkspaceDir(dir: string): string {
  const resolved = path.resolve(dir);
  writeLauncher({ workspaceDir: resolved });
  refreshWorkspace(resolved);
  return resolved;
}

export function needsWorkspaceSetup(): boolean {
  if (process.env.USER_DATA_DIR?.trim()) return false;
  const launcher = readLauncher();
  if (launcher.workspaceDir) return false;

  const hasData = (dir: string) =>
    fs.existsSync(path.join(dir, "config.json")) ||
    fs.existsSync(path.join(dir, "projects")) ||
    fs.existsSync(path.join(dir, "assets"));

  // Adopta la carpeta por defecto si ya tiene datos
  for (const dir of [DEFAULT_DIR]) {
    if (hasData(dir)) {
      setWorkspaceDir(dir);
      return false;
    }
  }
  return true;
}

function buildWorkspaceDirs(workspaceDir: string) {
  return {
    workspace: workspaceDir,
    config: path.join(workspaceDir, "config.json"),
    templates: path.join(workspaceDir, "templates"),
    projects: path.join(workspaceDir, "projects"),
    elements: path.join(workspaceDir, "elements"),
    models: path.join(workspaceDir, "models"),
    videos: path.join(workspaceDir, "assets", "videos"),
    images: path.join(workspaceDir, "assets", "images"),
    audio: path.join(workspaceDir, "assets", "audio"),
    renders: path.join(workspaceDir, "renders"),
  };
}

export let WORKSPACE_DIR = resolveWorkspaceDir();
export let DIRS = buildWorkspaceDirs(WORKSPACE_DIR);

export function refreshWorkspace(dir?: string): void {
  WORKSPACE_DIR = dir ? path.resolve(dir) : resolveWorkspaceDir();
  DIRS = buildWorkspaceDirs(WORKSPACE_DIR);
  ensureWorkspaceStructure();
}

export function ensureWorkspaceStructure(): void {
  fs.mkdirSync(DIRS.projects, { recursive: true });
  fs.mkdirSync(DIRS.templates, { recursive: true });
  fs.mkdirSync(DIRS.elements, { recursive: true });
  fs.mkdirSync(DIRS.models, { recursive: true });
  fs.mkdirSync(DIRS.videos, { recursive: true });
  fs.mkdirSync(DIRS.images, { recursive: true });
  fs.mkdirSync(DIRS.audio, { recursive: true });
  fs.mkdirSync(DIRS.renders, { recursive: true });
  fs.mkdirSync(path.join(DIRS.workspace, "cache", "speed"), { recursive: true });
}

// path.basename descarta cualquier componente de directorio (incluido "..") del
// projectId antes de unirlo a DIRS.projects — este resuelve projectId que llega
// directo de req.params en rutas públicas (GET /project-assets/:projectId/...,
// GET /project-renders/:projectId/...), sin sanear ahí (T13, revisión de
// referencias de archivos): un projectId como "../../../etc" quedaba contenido
// dentro de path.join solo por casualidad de necesitar además un project.json
// real en el destino, no por una guarda explícita. Mismo patrón ya usado en
// este archivo para nombres de fichero (path.basename(req.params.filename)).
export function getProjectDir(projectId: string): string {
  return path.join(DIRS.projects, path.basename(projectId));
}

export function getProjectPaths(projectDir: string) {
  return {
    root: projectDir,
    manifest: path.join(projectDir, "project.json"),
    videos: path.join(projectDir, "assets", "videos"),
    images: path.join(projectDir, "assets", "images"),
    audio: path.join(projectDir, "assets", "audio"),
    renders: path.join(projectDir, "renders"),
  };
}

export function ensureProjectStructure(projectDir: string): void {
  const p = getProjectPaths(projectDir);
  fs.mkdirSync(p.videos, { recursive: true });
  fs.mkdirSync(p.images, { recursive: true });
  fs.mkdirSync(p.audio, { recursive: true });
  fs.mkdirSync(p.renders, { recursive: true });
}

export function slugify(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return base || "proyecto";
}

export async function uniqueProjectId(name: string, parentDir?: string): Promise<string> {
  const base = slugify(name);
  let id = base;
  let n = 1;
  const parent = parentDir ?? DIRS.projects;
  while (fs.existsSync(path.join(parent, id))) {
    id = `${base}-${n++}`;
  }
  return id;
}

export function getActiveAssetDirs(): Record<string, string> {
  if (activeProjectDir) {
    const p = getProjectPaths(activeProjectDir);
    return { video: p.videos, image: p.images, audio: p.audio };
  }
  return { video: DIRS.videos, image: DIRS.images, audio: DIRS.audio };
}

export function getActiveRenderDir(): string {
  if (activeProjectDir) {
    return getProjectPaths(activeProjectDir).renders;
  }
  return DIRS.renders;
}

export function assetUrlFor(type: string, filename: string, projectId?: string | null): string {
  const pid = projectId ?? activeProjectId;
  if (pid) {
    return `/project-assets/${encodeURIComponent(pid)}/${type}/${encodeURIComponent(filename)}`;
  }
  const base: Record<string, string> = {
    video: "/user-assets/videos",
    image: "/user-assets/images",
    audio: "/user-assets/audio",
  };
  return `${base[type]}/${encodeURIComponent(filename)}`;
}

export function renderUrlFor(filename: string, projectId?: string | null): string {
  const pid = projectId ?? activeProjectId;
  if (pid) {
    return `/project-renders/${encodeURIComponent(pid)}/${encodeURIComponent(filename)}`;
  }
  return `/renders/${encodeURIComponent(filename)}`;
}

async function migrateLegacyProject(id: string, data: ProjectPayload, projectDir: string): Promise<void> {
  if (fs.existsSync(path.join(projectDir, "project.json"))) return;
  ensureProjectStructure(projectDir);
  const payload = { ...data, id: data.id ?? id, updatedAt: data.updatedAt ?? new Date().toISOString() };
  await writeFileAtomic(path.join(projectDir, "project.json"), JSON.stringify(payload, null, 2));
  const legacyPath = path.join(DIRS.projects, `${id}.json`);
  if (fs.existsSync(legacyPath)) await fsp.unlink(legacyPath);
}

function projectIndexFile(): string {
  const file = path.join(DIRS.workspace, ".aieditor-projects.json");
  return file;
}

type ProjectIndex = { entries: { id: string; dir: string }[] };

function readProjectIndex(): ProjectIndex {
  const file = projectIndexFile();
  if (!fs.existsSync(file)) return { entries: [] };
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8")) as ProjectIndex;
  } catch {
    return { entries: [] };
  }
}

function writeProjectIndex(index: ProjectIndex): void {
  writeFileAtomicSync(projectIndexFile(), JSON.stringify(index, null, 2));
}

export function registerProjectDir(id: string, dir: string): void {
  const index = readProjectIndex();
  const resolved = path.resolve(dir);
  const without = index.entries.filter(e => e.id !== id && e.dir !== resolved);
  without.unshift({ id, dir: resolved });
  writeProjectIndex({ entries: without });
}

function indexedProjectDirs(): { id: string; dir: string }[] {
  return readProjectIndex().entries.filter(e => fs.existsSync(path.join(e.dir, "project.json")));
}

export async function listProjects(): Promise<ProjectRecord[]> {
  const projects: ProjectRecord[] = [];
  const seen = new Set<string>();

  // Un project.json ilegible (escritura interrumpida antigua, disco corrupto) NO debe
  // hacer desaparecer TODO el listado ni tirar abajo el endpoint — el resto de proyectos
  // del usuario deben seguir siendo accesibles. El proyecto dañado se lista igualmente
  // (nombre marcado) para que: (a) el usuario lo vea en vez de que se esfume en silencio,
  // y (b) findRecoveryAutosave() lo siga examinando — su .autosave.json puede seguir
  // sano y ser la única copia recuperable (T11).
  const pushProject = async (projectDir: string, fallbackId: string) => {
    const manifest = path.join(projectDir, "project.json");
    if (!fs.existsSync(manifest)) return;
    const raw = await fsp.readFile(manifest, "utf-8");
    let data: ProjectPayload;
    try {
      data = JSON.parse(raw) as ProjectPayload;
    } catch {
      console.error(`[workspace] project.json ilegible, se omite del montaje normal: ${manifest}`);
      if (seen.has(fallbackId)) return;
      seen.add(fallbackId);
      projects.push({
        id: fallbackId,
        name: `⚠ Proyecto dañado (${fallbackId})`,
        updatedAt: (await fsp.stat(manifest)).mtime.toISOString(),
        dir: projectDir,
      });
      return;
    }
    if (data.name === "__autosave__") return;
    const id = data.id ?? fallbackId;
    if (seen.has(id)) return;
    seen.add(id);
    projects.push({
      id,
      name: data.name ?? fallbackId,
      updatedAt: data.updatedAt ?? (await fsp.stat(manifest)).mtime.toISOString(),
      dir: projectDir,
    });
  };

  if (fs.existsSync(DIRS.projects)) {
    const entries = await fsp.readdir(DIRS.projects, { withFileTypes: true });
    for (const ent of entries) {
      if (ent.isDirectory()) {
        await pushProject(path.join(DIRS.projects, ent.name), ent.name);
      } else if (ent.name.endsWith(".json")) {
        const id = ent.name.replace(/\.json$/, "");
        try {
          const raw = await fsp.readFile(path.join(DIRS.projects, ent.name), "utf-8");
          const data = JSON.parse(raw) as ProjectPayload;
          const projectDir = getProjectDir(id);
          await migrateLegacyProject(id, data, projectDir);
          await pushProject(projectDir, id);
        } catch {
          console.error(`[workspace] proyecto legacy ilegible, se omite: ${ent.name}`);
        }
      }
    }
  }

  for (const entry of indexedProjectDirs()) {
    if (!entry.dir.startsWith(DIRS.projects)) {
      await pushProject(entry.dir, entry.id);
    }
  }

  projects.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return projects;
}

async function parseProjectManifest(manifest: string, id: string): Promise<ProjectPayload> {
  const raw = await fsp.readFile(manifest, "utf-8");
  try {
    return JSON.parse(raw) as ProjectPayload;
  } catch {
    // Mensaje accionable en vez de un SyntaxError críptico: el usuario sabe qué hacer
    // (hay recuperación automática por autosave al reabrir el editor, T11).
    throw new Error(
      `El proyecto "${id}" tiene un archivo project.json dañado y no se puede abrir. ` +
        `Si tenía cambios recientes sin guardar, se ofrecerá recuperarlos desde el autoguardado al reabrir el editor.`,
    );
  }
}

export async function readProject(id: string): Promise<ProjectPayload & { dir: string }> {
  const all = await listProjects();
  const found = all.find(p => p.id === id);
  if (found) {
    const data = await parseProjectManifest(path.join(found.dir, "project.json"), id);
    return { ...data, id: data.id ?? id, dir: found.dir };
  }

  const projectDir = getProjectDir(id);
  const manifest = path.join(projectDir, "project.json");
  if (fs.existsSync(manifest)) {
    const data = await parseProjectManifest(manifest, id);
    return { ...data, id: data.id ?? id, dir: projectDir };
  }

  const legacyPath = path.join(DIRS.projects, `${id}.json`);
  if (fs.existsSync(legacyPath)) {
    const raw = await fsp.readFile(legacyPath, "utf-8");
    const data = JSON.parse(raw) as ProjectPayload;
    await migrateLegacyProject(id, data, projectDir);
    return { ...data, id: data.id ?? id, dir: projectDir };
  }

  throw new Error("Proyecto no encontrado");
}

function normalizeFolderPath(folderPath: string): string {
  return path.resolve(folderPath.trim().replace(/[/\\]+$/, ""));
}

function buildPayload(
  id: string,
  body: ProjectSaveBody,
  extra?: Partial<ProjectPayload>,
): ProjectPayload {
  return {
    version: PROJECT_VERSION,
    id,
    name: body.name,
    clips: body.clips,
    scenes: body.scenes,
    activeSceneId: body.activeSceneId,
    customElements: body.customElements,
    trackNames: body.trackNames,
    trackState: body.trackState,
    bookmarks: body.bookmarks,
    renderPresetId: body.renderPresetId,
    skills: body.skills,
    aiContext: body.aiContext,
    chat: body.chat,
    motionStyle: body.motionStyle,
    updatedAt: new Date().toISOString(),
    ...extra,
  };
}

export function getAutosavePath(projectDir: string): string {
  return path.join(projectDir, AUTOSAVE_FILENAME);
}

export async function writeAutosave(projectDir: string, body: ProjectSaveBody): Promise<void> {
  ensureProjectStructure(projectDir);
  const payload = {
    version: PROJECT_VERSION,
    ...body,
    updatedAt: new Date().toISOString(),
  };
  await writeFileAtomic(getAutosavePath(projectDir), JSON.stringify(payload, null, 2));
}

export async function readAutosave(projectDir: string): Promise<(ProjectSaveBody & { updatedAt?: string }) | null> {
  const file = getAutosavePath(projectDir);
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(await fsp.readFile(file, "utf-8")) as ProjectSaveBody & { updatedAt?: string };
  } catch {
    return null;
  }
}

export async function clearAutosave(projectDir: string): Promise<void> {
  const file = getAutosavePath(projectDir);
  if (fs.existsSync(file)) await fsp.unlink(file);
}

export async function findRecoveryAutosave(): Promise<{
  id: string;
  dir: string;
  name: string;
  clips: unknown[];
  scenes?: ScenePayload[];
  activeSceneId?: string;
  customElements?: unknown[];
  trackNames?: Record<string, string>;
  trackState?: Record<string, TrackFlagsPayload>;
  bookmarks?: BookmarkPayload[];
  renderPresetId?: string;
  skills?: SkillPayload[];
  aiContext?: string;
  chat?: ChatPayload;
  motionStyle?: { preset: string };
  updatedAt: string;
} | null> {
  const projects = await listProjects();
  let best: {
    id: string;
    dir: string;
    name: string;
    clips: unknown[];
    scenes?: ScenePayload[];
    activeSceneId?: string;
    customElements?: unknown[];
    trackNames?: Record<string, string>;
    trackState?: Record<string, TrackFlagsPayload>;
    bookmarks?: BookmarkPayload[];
    renderPresetId?: string;
    skills?: SkillPayload[];
    aiContext?: string;
    chat?: ChatPayload;
    motionStyle?: { preset: string };
    updatedAt: string;
    mtime: number;
  } | null = null;

  for (const p of projects) {
    const autosave = await readAutosave(p.dir);
    if (!autosave?.clips || !Array.isArray(autosave.clips) || autosave.clips.length === 0) continue;

    const autosaveStat = await fsp.stat(getAutosavePath(p.dir));
    const manifest = path.join(p.dir, "project.json");
    const projectMtime = fs.existsSync(manifest) ? (await fsp.stat(manifest)).mtimeMs : 0;
    if (autosaveStat.mtimeMs <= projectMtime) continue;

    if (!best || autosaveStat.mtimeMs > best.mtime) {
      best = {
        id: p.id,
        dir: p.dir,
        name: autosave.name ?? p.name,
        clips: autosave.clips,
        scenes: autosave.scenes,
        activeSceneId: autosave.activeSceneId,
        customElements: autosave.customElements,
        trackNames: autosave.trackNames,
        trackState: autosave.trackState,
        bookmarks: autosave.bookmarks,
        renderPresetId: autosave.renderPresetId,
        skills: autosave.skills,
        aiContext: autosave.aiContext,
        chat: autosave.chat,
        motionStyle: autosave.motionStyle,
        updatedAt: autosave.updatedAt ?? autosaveStat.mtime.toISOString(),
        mtime: autosaveStat.mtimeMs,
      };
    }
  }

  return best;
}

async function resolveUniqueIdForDir(projectDir: string): Promise<string> {
  let baseId = slugify(path.basename(projectDir));
  if (!baseId) baseId = "proyecto";
  let id = baseId;
  let n = 1;
  while (true) {
    try {
      const existing = await readProject(id);
      if (path.resolve(existing.dir) === path.resolve(projectDir)) return id;
      id = `${baseId}-${n++}`;
    } catch {
      return id;
    }
  }
}

/**
 * Huella del project.json tal como está en disco. Cambia con cualquier
 * escritura — del editor, de las operaciones externas (MCP) o de una edición
 * directa del archivo — y es lo que permite detectar que el proyecto cambió
 * por debajo antes de sobrescribirlo.
 */
export async function readProjectRevision(projectDir: string): Promise<string | null> {
  try {
    const raw = await fsp.readFile(path.join(projectDir, "project.json"));
    return createHash("sha1").update(raw).digest("hex").slice(0, 16);
  } catch {
    return null;
  }
}

export async function writeProject(
  id: string,
  body: ProjectSaveBody,
  projectDir?: string,
  // Las operaciones externas conservan el autoguardado: el editor puede tener
  // cambios sin guardar y ese archivo es su única copia en disco.
  opts?: { keepAutosave?: boolean },
): Promise<ProjectPayload> {
  const dir = projectDir ?? activeProjectDir ?? getProjectDir(id);
  ensureProjectStructure(dir);
  const payload = buildPayload(id, body);
  await writeFileAtomic(path.join(dir, "project.json"), JSON.stringify(payload, null, 2));
  if (!opts?.keepAutosave) await clearAutosave(dir);
  registerProjectDir(id, dir);
  return payload;
}

export async function createProject(
  name: string,
  body: Omit<ProjectSaveBody, "name"> & { clips?: unknown[] },
  folderPath?: string,
): Promise<{ id: string; dir: string; name: string }> {
  ensureWorkspaceStructure();

  const saveBody: ProjectSaveBody = {
    name: name.trim(),
    clips: body.clips ?? [],
    scenes: body.scenes,
    activeSceneId: body.activeSceneId,
    customElements: body.customElements,
    trackNames: body.trackNames,
    renderPresetId: body.renderPresetId,
  };

  let projectDir: string;
  let id: string;

  if (folderPath?.trim()) {
    projectDir = normalizeFolderPath(folderPath);
    if (fs.existsSync(path.join(projectDir, "project.json"))) {
      throw new Error("La carpeta ya contiene un proyecto");
    }
    fs.mkdirSync(projectDir, { recursive: true });
    id = await resolveUniqueIdForDir(projectDir);
  } else {
    id = await uniqueProjectId(name);
    projectDir = getProjectDir(id);
    fs.mkdirSync(projectDir, { recursive: true });
  }

  ensureProjectStructure(projectDir);
  await writeProject(id, saveBody, projectDir);
  setActiveProject(id, projectDir);
  return { id, dir: projectDir, name: saveBody.name };
}

export async function openProjectFolder(folderPath: string): Promise<{ id: string; dir: string; name: string }> {
  const projectDir = path.resolve(folderPath.trim());
  const manifest = path.join(projectDir, "project.json");
  if (!fs.existsSync(manifest)) {
    throw new Error("No se encontró project.json en la carpeta");
  }
  const raw = await fsp.readFile(manifest, "utf-8");
  const data = JSON.parse(raw) as ProjectPayload;
  const id = data.id ?? path.basename(projectDir);
  setActiveProject(id, projectDir);
  registerProjectDir(id, projectDir);
  return { id, dir: projectDir, name: data.name ?? id };
}

export async function deleteProjectById(id: string): Promise<void> {
  const legacyPath = path.join(DIRS.projects, `${id}.json`);
  if (fs.existsSync(legacyPath)) await fsp.unlink(legacyPath);

  let projectDir: string | null = null;
  try {
    const project = await readProject(id);
    projectDir = project.dir;
  } catch { /* no encontrado */ }

  if (projectDir && fs.existsSync(projectDir)) {
    await fsp.rm(projectDir, { recursive: true, force: true });
  } else {
    const fallbackDir = getProjectDir(id);
    if (fs.existsSync(fallbackDir)) {
      await fsp.rm(fallbackDir, { recursive: true, force: true });
    }
  }

  const index = readProjectIndex();
  writeProjectIndex({ entries: index.entries.filter(e => e.id !== id) });

  if (activeProjectId === id) clearActiveProject();
}

export function pickFolderNative(prompt = "Selecciona una carpeta"): string | null {
  if (process.platform === "darwin") {
    try {
      const escaped = prompt.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      const result = execSync(
        `osascript -e 'POSIX path of (choose folder with prompt "${escaped}")'`,
        { encoding: "utf-8", stdio: ["pipe", "pipe", "pipe"] },
      ).trim();
      return result.replace(/\/+$/, "") || null;
    } catch {
      return null;
    }
  }

  if (process.platform === "win32") {
    try {
      const escaped = prompt.replace(/'/g, "''");
      const script =
        `[System.Reflection.Assembly]::LoadWithPartialName('System.Windows.Forms') | Out-Null; ` +
        `$f = New-Object System.Windows.Forms.FolderBrowserDialog; ` +
        `$f.Description = '${escaped}'; ` +
        `if ($f.ShowDialog() -eq 'OK') { $f.SelectedPath }`;
      const result = execSync(`powershell -NoProfile -Command "${script}"`, {
        encoding: "utf-8",
        stdio: ["pipe", "pipe", "pipe"],
      }).trim();
      return result || null;
    } catch {
      return null;
    }
  }

  return null;
}

export function resolveProjectAssetDir(projectId: string, type: string): string | null {
  const typeKey = type.replace(/s$/, "");
  const tryDir = (projectDir: string): string | null => {
    const paths = getProjectPaths(projectDir);
    const map: Record<string, string> = {
      videos: paths.videos,
      video: paths.videos,
      images: paths.images,
      image: paths.images,
      audio: paths.audio,
    };
    const dir = map[type] ?? map[`${typeKey}s`] ?? map[typeKey];
    return dir ?? null;
  };

  if (activeProjectId === projectId && activeProjectDir) {
    return tryDir(activeProjectDir);
  }

  const indexed = indexedProjectDirs().find(e => e.id === projectId);
  if (indexed) return tryDir(indexed.dir);

  const standardDir = getProjectDir(projectId);
  if (fs.existsSync(path.join(standardDir, "project.json"))) {
    return tryDir(standardDir);
  }

  return null;
}

export function resolveProjectRenderDir(projectId: string): string | null {
  if (activeProjectId === projectId && activeProjectDir) {
    return getProjectPaths(activeProjectDir).renders;
  }
  const indexed = indexedProjectDirs().find(e => e.id === projectId);
  if (indexed) return getProjectPaths(indexed.dir).renders;
  const standardDir = getProjectDir(projectId);
  if (fs.existsSync(path.join(standardDir, "project.json"))) {
    return getProjectPaths(standardDir).renders;
  }
  return null;
}
