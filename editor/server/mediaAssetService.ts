import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { assetUrlFor, DIRS, getActiveAssetDirs, resolveProjectAssetDir } from "./workspaceService.js";

/** Resuelve URL local del editor → ruta en disco (localhost / rutas relativas). */
export function resolveLocalAssetPath(assetUrl: string): string | null {
  let pathname = assetUrl;
  try {
    if (assetUrl.startsWith("http://") || assetUrl.startsWith("https://")) {
      pathname = new URL(assetUrl).pathname;
    }
  } catch {
    return null;
  }

  const projectMatch = pathname.match(/\/project-assets\/([^/]+)\/(images|videos|audio)\/([^/?#]+)/);
  if (projectMatch) {
    const [, pid, folder, filename] = projectMatch;
    const type = folder === "videos" ? "video" : folder === "images" ? "image" : "audio";
    const dir = resolveProjectAssetDir(decodeURIComponent(pid!), type);
    if (dir) {
      const fp = path.join(dir, decodeURIComponent(filename!));
      if (fs.existsSync(fp)) return fp;
    }
  }

  const userMatch = pathname.match(/\/user-assets\/(images|videos|audio)\/([^/?#]+)/);
  if (userMatch) {
    const [, folder, filename] = userMatch;
    const dirs = { images: DIRS.images, videos: DIRS.videos, audio: DIRS.audio };
    const fp = path.join(dirs[folder as keyof typeof dirs], decodeURIComponent(filename!));
    if (fs.existsSync(fp)) return fp;
  }

  return null;
}

/**
 * Resuelve el directorio de assets a usar: si se pasa `projectId` explícito,
 * SIEMPRE ese proyecto (ya sea el activo o no); si no, cae al global
 * `getActiveAssetDirs()` (comportamiento anterior, retrocompatible). Sin esto,
 * una generación de imagen/vídeo IA que tarda minutos podía terminar guardada
 * en los assets del proyecto equivocado si el usuario cambiaba de proyecto
 * activo mientras tanto — mismo bug de T10 ya corregido en render, aquí sin
 * corregir hasta ahora (documentado explícitamente como pendiente).
 */
function resolveAssetDirFor(type: "video" | "image", projectId?: string): string {
  if (projectId) {
    const dir = resolveProjectAssetDir(projectId, type);
    if (dir) return dir;
  }
  return type === "video" ? getActiveAssetDirs().video : getActiveAssetDirs().image;
}

export async function downloadMediaToAssets(
  url: string,
  type: "video" | "image",
  prefix = "gen",
  projectId?: string,
): Promise<{ filename: string; assetUrl: string }> {
  const dir = resolveAssetDirFor(type, projectId);
  if (url.startsWith("data:")) {
    const comma = url.indexOf(",");
    if (comma < 0) throw new Error("Data URL inválida");
    const buf = Buffer.from(url.slice(comma + 1), "base64");
    const ext = type === "video" ? "mp4" : "jpg";
    const filename = `${prefix}_${Date.now()}.${ext}`;
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(path.join(dir, filename), buf);
    return { filename, assetUrl: assetUrlFor(type, filename, projectId) };
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Error descargando ${type} (${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  const ext = type === "video" ? "mp4" : "jpg";
  const filename = `${prefix}_${Date.now()}.${ext}`;
  await fsp.mkdir(dir, { recursive: true });
  await fsp.writeFile(path.join(dir, filename), buf);
  return { filename, assetUrl: assetUrlFor(type, filename, projectId) };
}

/** Configura cabeceras SSE estándar */
export function initSse(res: import("express").Response): (d: Record<string, unknown>) => void {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  return (d) => res.write(`data: ${JSON.stringify(d)}\n\n`);
}
