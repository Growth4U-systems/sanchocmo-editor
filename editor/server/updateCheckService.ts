import { execSync } from "child_process";
import { getAppVersion } from "./versionService.js";
import fs from "fs";
import path from "path";
import { ROOT } from "./config.js";
/** Repo de GitHub para avisar de versiones nuevas; se configura con GITHUB_REPO (owner/repo). */
const DEFAULT_REPO = "Growth4U-systems/sanchocmo-editor";

let updateInProgress = false;

export type UpdateCheck = {
  updateAvailable: boolean;
  isUpToDate: boolean;
  currentVersion: string;
  currentCommit: string | null;
  latestVersion: string | null;
  latestCommit: string | null;
  commitsBehind: number;
  releaseUrl: string | null;
  releaseNotes: string | null;
  updateCommand: string;
  checkedAt: string;
  checkOk: boolean;
};

export type UpdateStep = {
  step: string;
  message: string;
};

export type UpdateRunResult = {
  ok: boolean;
  newCommit: string | null;
  npmInstalled: boolean;
  alreadyUpToDate?: boolean;
  error?: string;
};

/** git sin prompts interactivos: si faltan credenciales falla con error claro en vez de colgarse. */
const GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "never" };

function runGit(args: string, timeout = 12_000): string | null {
  try {
    return execSync(`git ${args}`, {
      cwd: ROOT,
      encoding: "utf-8",
      timeout,
      env: GIT_ENV,
      stdio: ["pipe", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

function runGitStrict(args: string, timeout = 120_000): string {
  try {
    return execSync(`git ${args}`, {
      cwd: ROOT,
      encoding: "utf-8",
      timeout,
      env: GIT_ENV,
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch (err: unknown) {
    const e = err as { stderr?: Buffer | string; message?: string };
    const stderr = e.stderr?.toString?.().trim() ?? "";
    if (/could not read Username|Authentication failed|terminal prompts disabled/i.test(stderr)) {
      throw new Error("GitHub pide credenciales para este repositorio privado. Ejecuta `git pull` una vez en la terminal (o `gh auth login`) para guardarlas y vuelve a intentarlo.");
    }
    throw new Error(stderr || e.message || "Error de git");
  }
}

function runNpmInstall(timeout = 300_000): void {
  execSync("npm install", {
    cwd: ROOT,
    encoding: "utf-8",
    timeout,
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function runEditorBuild(timeout = 180_000): void {
  execSync("npm run build:editor", {
    cwd: ROOT,
    encoding: "utf-8",
    timeout,
    stdio: ["pipe", "pipe", "pipe"],
  });
}

function editorSourcesChanged(changedFiles: string): boolean {
  return /(^|\n)(src\/editor\/|src\/registry\/|vite\.editor\.config\.ts|index\.html)(\n|$)/.test(changedFiles);
}

function parseSemver(v: string): [number, number, number] | null {
  const m = v.replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function upstreamRef(): string {
  return runGit("rev-parse --abbrev-ref @{upstream}") ?? "origin/main";
}

function tagVersionForCommit(commit: string): string | null {
  const tag = runGit(`describe --tags --abbrev=0 ${commit}`);
  if (!tag) return null;
  return parseSemver(tag) ? tag.replace(/^v/i, "") : tag;
}

async function fetchGithubRelease(): Promise<{
  tag: string;
  url: string;
  body: string;
  commit: string | null;
} | null> {
  const repo = process.env.GITHUB_REPO?.trim() || DEFAULT_REPO;
  if (!repo) return null;
  const token = process.env.GITHUB_TOKEN?.trim();
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "aieditor",
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, { headers });
    if (!res.ok) return null;
    const data = await res.json() as {
      tag_name?: string;
      html_url?: string;
      body?: string;
      target_commitish?: string;
    };
    if (!data.tag_name) return null;
    return {
      tag: data.tag_name,
      url: data.html_url ?? `https://github.com/${repo}/releases/latest`,
      body: (data.body ?? "").trim().slice(0, 400),
      commit: data.target_commitish ?? null,
    };
  } catch {
    return null;
  }
}

export async function checkForUpdates(): Promise<UpdateCheck> {
  const app = getAppVersion();
  const upstream = upstreamRef();
  const updateCommand = "npm run update:app";

  if (!runGit("rev-parse --is-inside-work-tree")) {
    return {
      updateAvailable: false,
      isUpToDate: false,
      currentVersion: app.version,
      currentCommit: app.commit,
      latestVersion: null,
      latestCommit: null,
      commitsBehind: 0,
      releaseUrl: null,
      releaseNotes: null,
      updateCommand,
      checkedAt: new Date().toISOString(),
      checkOk: false,
    };
  }

  runGit("fetch origin --quiet --tags");

  const localFull = runGit("rev-parse HEAD");
  const remoteFull = runGit(`rev-parse ${upstream}`);
  const latestCommit = remoteFull ? runGit(`rev-parse --short ${upstream}`) : null;

  const commitsBehindRaw = localFull && remoteFull
    ? runGit(`rev-list --count ${localFull}..${remoteFull}`)
    : null;
  const commitsBehind = commitsBehindRaw ? Number.parseInt(commitsBehindRaw, 10) : 0;

  const gitCheckOk = Boolean(localFull && remoteFull);
  const isUpToDate = gitCheckOk && localFull === remoteFull;
  // Solo avisar si hay commits reales pendientes en origin — no por tags semver sueltos
  const updateAvailable = gitCheckOk && !isUpToDate && commitsBehind > 0;

  let latestVersion: string | null = null;
  const repoName = process.env.GITHUB_REPO?.trim() || DEFAULT_REPO;
  let releaseUrl: string | null = repoName ? `https://github.com/${repoName}/releases` : null;
  let releaseNotes: string | null = null;

  const ghRelease = await fetchGithubRelease();
  if (ghRelease) {
    latestVersion = ghRelease.tag;
    releaseUrl = ghRelease.url;
    releaseNotes = ghRelease.body || null;
  } else if (remoteFull) {
    latestVersion = tagVersionForCommit(remoteFull);
  }

  if (!latestVersion && isUpToDate) {
    latestVersion = app.version;
  }

  return {
    updateAvailable,
    isUpToDate,
    currentVersion: app.version,
    currentCommit: app.commit,
    latestVersion,
    latestCommit,
    commitsBehind: Number.isFinite(commitsBehind) ? commitsBehind : 0,
    releaseUrl,
    releaseNotes,
    updateCommand,
    checkedAt: new Date().toISOString(),
    checkOk: gitCheckOk,
  };
}

export async function runAppUpdate(
  onStep: (step: UpdateStep) => void,
): Promise<UpdateRunResult> {
  if (updateInProgress) {
    return { ok: false, newCommit: null, npmInstalled: false, error: "Ya hay una actualización en curso" };
  }

  if (!runGit("rev-parse --is-inside-work-tree")) {
    return { ok: false, newCommit: null, npmInstalled: false, error: "Esta carpeta no es un repositorio git" };
  }

  updateInProgress = true;
  try {
    const branch = runGitStrict("rev-parse --abbrev-ref HEAD");
    const upstream = upstreamRef();

    onStep({ step: "fetch", message: "Descargando cambios de GitHub…" });
    runGitStrict("fetch origin --tags", 60_000);

    const beforeCommit = runGitStrict("rev-parse HEAD");
    const remoteCommit = runGitStrict(`rev-parse ${upstream}`);

    if (beforeCommit === remoteCommit) {
      const newCommit = runGitStrict("rev-parse --short HEAD");
      onStep({ step: "done", message: "Ya tienes la última versión." });
      return { ok: true, newCommit, npmInstalled: false, alreadyUpToDate: true };
    }

    // Solo bloquean cambios en archivos versionados; los archivos sueltos (untracked) no importan.
    const dirty = runGit("status --porcelain --untracked-files=no");
    if (dirty) {
      return {
        ok: false,
        newCommit: null,
        npmInstalled: false,
        error: "Hay cambios locales sin commitear. Guarda o descarta los cambios del repo antes de actualizar.",
      };
    }

    onStep({ step: "pull", message: `Actualizando rama ${branch}…` });
    runGitStrict(`pull origin ${branch}`, 180_000);

    const afterCommit = runGitStrict("rev-parse HEAD");
    const changedFiles = beforeCommit === afterCommit
      ? ""
      : runGitStrict(`diff --name-only ${beforeCommit} ${afterCommit}`);
    const needsNpm = /(^|\n)(package\.json|package-lock\.json)(\n|$)/.test(changedFiles);

    if (needsNpm) {
      onStep({ step: "npm", message: "Instalando dependencias (puede tardar un minuto)…" });
      runNpmInstall();
    } else {
      onStep({ step: "npm", message: "Dependencias sin cambios." });
    }

    // Solo hace falta reconstruir si se usa `npm start` (dist-editor); con `npm run dev` Vite sirve el código fuente.
    const needsEditorBuild = editorSourcesChanged(changedFiles) && fs.existsSync(path.join(ROOT, "dist-editor", "index.html"));
    if (needsEditorBuild) {
      onStep({ step: "build", message: "Reconstruyendo interfaz del editor…" });
      try {
        runEditorBuild();
      } catch (err) {
        onStep({ step: "build", message: `⚠️ No se pudo reconstruir la interfaz (${err instanceof Error ? err.message.slice(0, 120) : "error"}). Ejecuta npm run build:editor manualmente.` });
      }
    }

    const newCommit = runGitStrict("rev-parse --short HEAD");
    onStep({ step: "done", message: "Actualización completada. Recarga el editor (Cmd+Shift+R)." });

    return { ok: true, newCommit, npmInstalled: needsNpm };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al actualizar";
    return { ok: false, newCommit: null, npmInstalled: false, error: message };
  } finally {
    updateInProgress = false;
  }
}
