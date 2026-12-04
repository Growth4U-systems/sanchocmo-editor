/**
 * Traer un vídeo, imagen o audio desde un enlace a los assets del proyecto.
 *
 * - Archivo directo (.mp4, .mov, .jpg, .mp3…): se descarga con límite de tamaño.
 * - Página de vídeo (YouTube, LinkedIn, Vimeo, X, Drive…): se baja con `yt-dlp` si
 *   está instalado; si no, se explica cómo instalarlo.
 *
 * Solo http/https y direcciones públicas: un agente que lea contenido ajeno no debe
 * poder hacer que el editor pida páginas de la red interna. La IP se comprueba al
 * validar, en cada redirección y otra vez al conectar (así un DNS que cambia de
 * respuesta entre la validación y la conexión tampoco cuela). A yt-dlp no se le deja
 * el extractor genérico: solo baja de sitios que conoce, no de cualquier HTML.
 */
import dns from "node:dns";
import net from "node:net";
import http from "node:http";
import https from "node:https";
import fsp from "node:fs/promises";
import fs from "node:fs";
import path from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { spawn, execFile } from "node:child_process";

export type ImportType = "video" | "image" | "audio";

export class ImportUrlError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export type Resolver = (host: string) => Promise<dns.LookupAddress[]>;

export type ImportOptions = {
  type: ImportType;
  dir: string;
  maxBytes: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Solo para pruebas: deja pasar 127.0.0.0/8 y ::1 (el resto de la red interna sigue bloqueado). */
  allowLoopback?: boolean;
  ytDlpBin?: string;
  resolver?: Resolver;
};

export type ImportResult = { filename: string; size: number; source: "direct" | "yt-dlp" };

const MAX_REDIRECTS = 5;
// Por debajo de los 300 s de espera de cabeceras de fetch (undici) del MCP: el agente
// recibe un error claro en vez de un corte a medias.
const DEFAULT_TIMEOUT_MS = 280_000;
const UA = "AIEditor/1.0 (+import-url)";
const MSG_PRIVATE = "El enlace apunta a una red interna; solo se aceptan direcciones públicas.";

const EXT_BY_MIME: Record<string, string> = {
  "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm", "video/x-matroska": "mkv",
  "video/x-msvideo": "avi", "video/mpeg": "mpg", "video/3gpp": "3gp",
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif",
  "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/wav": "wav",
  "audio/x-wav": "wav", "audio/ogg": "ogg", "audio/aac": "aac", "audio/flac": "flac",
};
const EXTS: Record<ImportType, Set<string>> = {
  video: new Set(["mp4", "mov", "webm", "mkv", "avi", "mpg", "m4v", "3gp"]),
  image: new Set(["jpg", "jpeg", "png", "webp", "gif", "avif"]),
  audio: new Set(["mp3", "m4a", "wav", "ogg", "aac", "flac"]),
};
const GENERIC_BINARY = new Set(["application/octet-stream", "binary/octet-stream", "application/binary"]);

const defaultResolver: Resolver = host => dns.promises.lookup(host, { all: true, verbatim: true });

function ipv4Private(ip: string): boolean {
  const [a, b] = ip.split(".").map(Number) as [number, number];
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 192 && b === 0)
    || (a === 198 && (b === 18 || b === 19));
}

/** IPv6 válida → 16 bytes (acepta `::` y la cola IPv4 con puntos). */
function ipv6Bytes(ip: string): number[] | null {
  let s = ip.toLowerCase().replace(/%.*$/, "");
  const v4 = s.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const p = v4.slice(1).map(Number) as [number, number, number, number];
    s = `${s.slice(0, -v4[0].length)}${((p[0] << 8) | p[1]).toString(16)}:${((p[2] << 8) | p[3]).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const groups = halves.length === 2 ? [...head, ...Array(8 - head.length - tail.length).fill("0"), ...tail] : head;
  if (groups.length !== 8 || groups.some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  return groups.flatMap(g => { const v = parseInt(g, 16); return [v >> 8, v & 0xff]; });
}

/** true si la IP no es de internet: loopback, privada, enlace local, CGNAT, multicast, reservada, NAT64, 6to4… */
export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) return ipv4Private(ip);
  if (!net.isIPv6(ip)) return true;
  const b = ipv6Bytes(ip);
  if (!b) return true;
  const zeros = (n: number) => b.slice(0, n).every(x => x === 0);
  if (zeros(10) && b[10] === 0xff && b[11] === 0xff) return ipv4Private(b.slice(12).join(".")); // ::ffff:a.b.c.d
  if (zeros(12)) return true; // ::, ::1 y las «compatibles con IPv4» (obsoletas)
  if ((b[0]! & 0xe0) !== 0x20) return true; // fuera de 2000::/3 (unicast global): fc00::/7, fe80::/10, ff00::/8, 64:ff9b::/96…
  if (b[0] === 0x20 && b[1] === 0x02) return true; // 2002::/16 6to4
  if (b[0] === 0x20 && b[1] === 0x01 && ((b[2] === 0 && b[3] === 0) || (b[2] === 0x0d && b[3] === 0xb8))) return true; // Teredo y documentación
  return false;
}

function isAllowed(ip: string, allowLoopback?: boolean): boolean {
  if (allowLoopback && (ip === "::1" || (net.isIPv4(ip) && ip.startsWith("127.")))) return true;
  return !isPrivateAddress(ip);
}

/** Valida protocolo y destino. Devuelve la URL ya parseada. */
export async function assertPublicUrl(raw: string, opts: { allowLoopback?: boolean; resolver?: Resolver } = {}): Promise<URL> {
  let url: URL;
  try { url = new URL(raw); } catch { throw new ImportUrlError(400, "El enlace no es una URL válida."); }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new ImportUrlError(400, "Solo se aceptan enlaces http o https.");
  }
  if (url.username || url.password) throw new ImportUrlError(400, "El enlace no puede llevar usuario ni contraseña.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  let addresses: string[];
  try {
    addresses = net.isIP(host) ? [host] : (await (opts.resolver ?? defaultResolver)(host)).map(a => a.address);
  } catch {
    throw new ImportUrlError(400, `No se encuentra el servidor ${host}.`);
  }
  if (!addresses.length || addresses.some(a => !isAllowed(a, opts.allowLoopback))) throw new ImportUrlError(400, MSG_PRIVATE);
  return url;
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void;

/** `lookup` para http(s).request que vuelve a comprobar la IP con la que de verdad se conecta. */
function guardedLookup(opts: ImportOptions) {
  return (hostname: string, options: dns.LookupOptions, cb: LookupCallback) => {
    (opts.resolver ?? defaultResolver)(hostname).then(list => {
      if (!list.length || list.some(a => !isAllowed(a.address, opts.allowLoopback))) {
        cb(Object.assign(new ImportUrlError(400, MSG_PRIVATE), { code: "EIMPORTPRIVATE" }) as unknown as NodeJS.ErrnoException, "", 4);
      } else if (options.all) cb(null, list);
      else cb(null, list[0]!.address, list[0]!.family);
    }, err => cb(err as NodeJS.ErrnoException, "", 4));
  };
}

function get(url: URL, opts: ImportOptions, signal: AbortSignal): Promise<http.IncomingMessage> {
  return new Promise((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(url, {
      method: "GET",
      headers: { "User-Agent": UA, Accept: "*/*" },
      lookup: guardedLookup(opts) as unknown as typeof dns.lookup,
      signal,
    }, resolve);
    req.on("error", reject);
    req.end();
  });
}

function safeBase(url: URL): string {
  let last = url.pathname.split("/").filter(Boolean).pop() ?? "";
  try { last = decodeURIComponent(last); } catch { /* se queda codificado */ }
  const base = last.replace(/\.[a-z0-9]{1,5}$/i, "").replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^[._]+/, "").slice(0, 60);
  return base || "enlace";
}

function extOf(url: URL): string {
  return path.extname(url.pathname).slice(1).toLowerCase();
}

function tooBig(maxBytes: number): ImportUrlError {
  return new ImportUrlError(413, `El archivo pesa más de ${Math.round(maxBytes / 1024 ** 2)} MB.`);
}

async function writeLimited(res: http.IncomingMessage, file: string, maxBytes: number, signal: AbortSignal): Promise<number> {
  if (Number(res.headers["content-length"] ?? 0) > maxBytes) { res.resume(); throw tooBig(maxBytes); }
  let size = 0;
  const counter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      size += chunk.length;
      if (size > maxBytes) cb(tooBig(maxBytes)); else cb(null, chunk);
    },
  });
  try {
    await pipeline(res, counter, fs.createWriteStream(file, { flags: "wx" }), { signal });
  } catch (err) {
    await fsp.rm(file, { force: true });
    throw err;
  }
  if (size === 0) { await fsp.rm(file, { force: true }); throw new ImportUrlError(502, "El enlace devolvió un archivo vacío."); }
  return size;
}

function killTree(pid: number | undefined): void {
  if (!pid) return;
  if (process.platform === "win32") { execFile("taskkill", ["/pid", String(pid), "/T", "/F"], () => {}); return; }
  try { process.kill(-pid, "SIGKILL"); } catch { /* ya terminó */ }
}

async function dirSize(dir: string): Promise<number> {
  let total = 0;
  for (const f of await fsp.readdir(dir).catch(() => [] as string[])) {
    total += (await fsp.stat(path.join(dir, f)).catch(() => ({ size: 0 }))).size;
  }
  return total;
}

/** Cómo instalar o actualizar yt-dlp en el sistema donde corre el editor (el equipo usa Windows y Mac). */
export function ytDlpHint(platform: NodeJS.Platform = process.platform): { install: string; upgrade: string } {
  // En winget va el id exacto: «yt-dlp» a secas también encaja con la versión nightly.
  if (platform === "win32") return {
    install: "instálalo con `winget install yt-dlp.yt-dlp` (o `scoop install yt-dlp`), cierra la terminal, ábrela otra vez y vuelve a arrancar el editor",
    upgrade: "`winget upgrade yt-dlp.yt-dlp` (o `yt-dlp -U`)",
  };
  if (platform === "darwin") return { install: "instálalo con `brew install yt-dlp`", upgrade: "`brew upgrade yt-dlp` (o `yt-dlp -U`)" };
  return { install: "instálalo con `pipx install yt-dlp`", upgrade: "`pipx upgrade yt-dlp` (o `yt-dlp -U`)" };
}

async function runYtDlp(url: URL, opts: ImportOptions, signal: AbortSignal): Promise<ImportResult> {
  if (opts.type === "image") throw new ImportUrlError(415, "El enlace es una página, no una imagen. Pega el enlace directo a la imagen.");
  if (signal.aborted) throw new ImportUrlError(504, "El servidor del enlace no respondió a tiempo.");
  const base = safeBase(url);
  const tmp = await fsp.mkdtemp(path.join(opts.dir, ".import-"));
  const format = opts.type === "audio"
    ? ["-x", "--audio-format", "mp3"]
    // H.264 primero: se edita y se reproduce en cualquier sitio (YouTube sirve AV1 si no se pide).
    : ["-f", "bv*[vcodec^=avc1][ext=mp4]+ba[ext=m4a]/bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b", "--merge-output-format", "mp4"];
  const args = [
    "--ignore-config", "--no-playlist", "--no-progress", "--quiet", "--no-warnings",
    "--use-extractors", "default,-generic", "--socket-timeout", "30",
    "--max-filesize", String(opts.maxBytes), "--restrict-filenames",
    ...format, "-o", `${tmp.replace(/%/g, "%%")}${path.sep}descarga-%(id)s.%(ext)s`, "--", url.href,
  ];
  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(opts.ytDlpBin ?? process.env.YTDLP_BIN ?? "yt-dlp", args, {
        stdio: ["ignore", "ignore", "pipe"], windowsHide: true, detached: process.platform !== "win32",
      });
      let stderr = "";
      let failure: ImportUrlError | undefined;
      const stop = (err: ImportUrlError) => { if (!failure) { failure = err; killTree(child.pid); } };
      const onAbort = () => stop(new ImportUrlError(504, "La descarga tardó demasiado. Prueba con un vídeo más corto o súbelo a mano."));
      signal.addEventListener("abort", onAbort, { once: true });
      // --max-filesize solo actúa si yt-dlp conoce el tamaño (no en HLS/DASH): se vigila la carpeta.
      const watch = setInterval(() => { void dirSize(tmp).then(n => { if (n > opts.maxBytes) stop(tooBig(opts.maxBytes)); }); }, 1000);
      const done = () => { clearInterval(watch); signal.removeEventListener("abort", onAbort); };
      child.stderr.setEncoding("utf8");
      child.stderr.on("data", (d: string) => { stderr = (stderr + d).slice(-2000); });
      child.on("error", (err: NodeJS.ErrnoException) => {
        done();
        reject(err.code === "ENOENT"
          ? new ImportUrlError(501, `Para traer vídeos de páginas (YouTube, LinkedIn, Vimeo…) hace falta yt-dlp: ${ytDlpHint().install}. También puedes pegar el enlace directo al .mp4.`)
          : new ImportUrlError(500, "No se pudo arrancar yt-dlp."));
      });
      child.on("close", code => {
        done();
        if (failure) reject(failure);
        else if (code === 0) resolve();
        else {
          const last = stderr.trim().split("\n").pop()?.slice(0, 300) ?? "";
          if (/no such option/i.test(stderr)) reject(new ImportUrlError(501, `La versión de yt-dlp instalada es demasiado antigua: actualízala con ${ytDlpHint().upgrade}.`));
          else reject(new ImportUrlError(502, /Unsupported URL/i.test(last)
            ? "Esa página no es de un sitio de vídeo conocido. Pega el enlace directo al archivo."
            : `yt-dlp no pudo bajar el vídeo: ${last || `código ${code}`}`));
        }
      });
    });
    const files = (await fsp.readdir(tmp)).filter(f => f.startsWith("descarga-") && !f.endsWith(".part"));
    if (files.length !== 1) throw new ImportUrlError(502, "yt-dlp no dejó un único archivo (¿el vídeo supera el tamaño máximo?).");
    const ext = path.extname(files[0]!).slice(1).toLowerCase().replace(/[^a-z0-9]/g, "") || (opts.type === "audio" ? "mp3" : "mp4");
    // El id del vídeo (p. ej. el de YouTube) dice más que la ruta «watch».
    const id = path.basename(files[0]!, path.extname(files[0]!)).slice("descarga-".length).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 60);
    const filename = `${Date.now()}_${id || base}.${ext}`;
    const dest = path.join(opts.dir, filename);
    await fsp.rename(path.join(tmp, files[0]!), dest);
    return { filename, size: (await fsp.stat(dest)).size, source: "yt-dlp" };
  } finally {
    await fsp.rm(tmp, { recursive: true, force: true });
  }
}

export async function importFromUrl(raw: string, opts: ImportOptions): Promise<ImportResult> {
  await fsp.mkdir(opts.dir, { recursive: true });
  const timeout = AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const signal = opts.signal ? AbortSignal.any([timeout, opts.signal]) : timeout;
  let url = await assertPublicUrl(raw, opts);
  let res: http.IncomingMessage;
  try {
    for (let hop = 0; ; hop++) {
      res = await get(url, opts, signal);
      const status = res.statusCode ?? 0;
      if (status < 300 || status >= 400) break;
      const location = res.headers.location;
      res.destroy();
      if (!location) throw new ImportUrlError(502, "El servidor redirige sin decir a dónde.");
      if (hop >= MAX_REDIRECTS) throw new ImportUrlError(502, "Demasiadas redirecciones.");
      url = await assertPublicUrl(new URL(location, url).href, opts);
    }
  } catch (err) {
    if (err instanceof ImportUrlError) throw err;
    if ((err as { code?: string }).code === "EIMPORTPRIVATE") throw new ImportUrlError(400, MSG_PRIVATE);
    if (signal.aborted) throw new ImportUrlError(504, "El servidor del enlace no respondió a tiempo.");
    throw new ImportUrlError(502, "No se pudo conectar con el enlace.");
  }

  const status = res.statusCode ?? 0;
  const mime = String(res.headers["content-type"] ?? "").split(";")[0]!.trim().toLowerCase();
  const ext = extOf(url);
  // Extensión: la del MIME conocido o, si el servidor manda un tipo genérico, la de la ruta.
  const finalExt = mime.startsWith(`${opts.type}/`) || GENERIC_BINARY.has(mime)
    ? EXT_BY_MIME[mime] ?? (EXTS[opts.type].has(ext) ? ext : undefined)
    : undefined;
  if (status >= 200 && status < 300 && finalExt) {
    const filename = `${Date.now()}_${safeBase(url)}.${finalExt}`;
    try {
      const size = await writeLimited(res, path.join(opts.dir, filename), opts.maxBytes, signal);
      return { filename, size, source: "direct" };
    } catch (err) {
      if (err instanceof ImportUrlError) throw err;
      throw new ImportUrlError(signal.aborted ? 504 : 502, signal.aborted ? "La descarga tardó demasiado." : "La descarga se cortó.");
    }
  }
  res.destroy();
  // Una página (también la de error de un sitio que no deja bajar sin navegador): que la resuelva yt-dlp.
  if (mime === "text/html" || mime === "application/xhtml+xml") return runYtDlp(url, opts, signal);
  if (status < 200 || status >= 300) throw new ImportUrlError(502, `El enlace respondió con un error (${status}).`);
  throw new ImportUrlError(415, `El enlace no es un ${opts.type === "video" ? "vídeo" : opts.type === "image" ? "imagen" : "audio"} (tipo recibido: ${mime || "desconocido"}).`);
}
