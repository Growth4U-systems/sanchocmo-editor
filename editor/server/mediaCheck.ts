import fs from "fs";
import path from "path";
import { UPLOADS_DIR } from "./config.js";
import { DIRS, resolveProjectAssetDir } from "./workspaceService.js";
import type { Clip } from "../src/compositions/DynamicSequence.js";

/** Resuelve `name` dentro de `dir` rechazando cualquier intento de salir de la carpeta. */
function safeJoin(dir: string, name: string): string | null {
  const base = path.basename(name);
  if (!base || base === "." || base === ".." || base !== name.replace(/^[/\\]+/, "")) return null;
  const resolved = path.resolve(dir, base);
  const root = path.resolve(dir);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

/**
 * Resuelve una URL de medio servida por este servidor (/uploads, /user-assets,
 * /project-assets) a una ruta absoluta en disco, o null si no es una URL local
 * reconocida o el archivo no existe. Compartido por transcripción, detección de
 * silencios y el preflight de exportación — una sola definición de "dónde vive
 * un medio local" (T10/T11).
 */
export function resolveLocalMediaPath(url: string): string | null {
  let pathname = url;
  if (url.startsWith("http://") || url.startsWith("https://")) {
    try {
      pathname = new URL(url).pathname;
    } catch {
      return null;
    }
  }
  if (!pathname.startsWith("/")) pathname = `/${pathname}`;

  if (pathname.startsWith("/uploads/")) {
    const p = safeJoin(UPLOADS_DIR, decodeURIComponent(path.basename(pathname)));
    return p && fs.existsSync(p) ? p : null;
  }
  if (pathname.startsWith("/user-assets/videos/")) {
    const name = decodeURIComponent(pathname.slice("/user-assets/videos/".length));
    const p = safeJoin(DIRS.videos, name);
    return p && fs.existsSync(p) ? p : null;
  }
  if (pathname.startsWith("/user-assets/images/")) {
    const name = decodeURIComponent(pathname.slice("/user-assets/images/".length));
    const p = safeJoin(DIRS.images, name);
    return p && fs.existsSync(p) ? p : null;
  }
  if (pathname.startsWith("/user-assets/audio/")) {
    const name = decodeURIComponent(pathname.slice("/user-assets/audio/".length));
    const p = safeJoin(DIRS.audio, name);
    return p && fs.existsSync(p) ? p : null;
  }
  if (pathname.startsWith("/user-assets/sfx/")) {
    const p = safeJoin(path.join(DIRS.workspace, "sfx"), decodeURIComponent(pathname.slice("/user-assets/sfx/".length)));
    return p && fs.existsSync(p) ? p : null;
  }
  if (pathname.startsWith("/project-assets/")) {
    const parts = pathname.slice("/project-assets/".length).split("/").filter(Boolean);
    if (parts.length < 3) return null;
    const [projectIdRaw, typeRaw, ...rest] = parts;
    const projectId = decodeURIComponent(projectIdRaw!);
    const type = decodeURIComponent(typeRaw!);
    const filename = decodeURIComponent(rest.join("/"));
    const dir = resolveProjectAssetDir(projectId, type);
    if (!dir) return null;
    const p = safeJoin(dir, path.basename(filename));
    return p && fs.existsSync(p) ? p : null;
  }
  return null;
}

export type MissingMediaEntry = { clipId: string; type: string; url: string };

/**
 * Recorre los clips buscando referencias a medios que este servidor debería servir
 * (uploads/user-assets/project-assets) y comprueba que el archivo exista en disco.
 * Solo se comprueban URLs LOCALES reconocidas — una URL externa (http/https ajena)
 * se deja pasar sin verificar, porque no podemos confirmarla sin red y no es asunto
 * de este servidor. Da error accionable ANTES de gastar minutos de render en vez de
 * que Remotion falle a mitad del export con un mensaje críptico o produzca un vídeo
 * con huecos negros silenciosos (T11).
 */
export function findMissingMedia(clips: Clip[]): MissingMediaEntry[] {
  const missing: MissingMediaEntry[] = [];
  for (const clip of clips) {
    if (!["video", "audio", "imageoverlay"].includes(clip.type)) continue;
    const props = (clip.props ?? {}) as Record<string, unknown>;
    const url = String(props.serverSrc || props.src || "").trim();
    if (!url) continue; // ya lo cubre inspectTimeline como error de "falta el recurso"
    const isLocalCandidate =
      url.startsWith("/uploads/") || url.startsWith("/user-assets/") || url.startsWith("/project-assets/") ||
      (() => {
        try {
          return new URL(url).pathname.match(/^\/(uploads|user-assets|project-assets)\//) != null;
        } catch {
          return false;
        }
      })();
    if (!isLocalCandidate) continue;
    const resolved = resolveLocalMediaPath(url);
    if (!resolved) missing.push({ clipId: clip.id, type: clip.type, url });
  }
  return missing;
}

export function formatMissingMediaError(missing: MissingMediaEntry[]): string {
  const list = missing.map(m => `${m.clipId} (${m.type}): ${m.url}`).join("; ");
  return `Faltan ${missing.length} archivo(s) multimedia en disco — vuelve a importarlos antes de exportar: ${list}`;
}
