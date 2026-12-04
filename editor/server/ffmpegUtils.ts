import { spawn, spawnSync, type ChildProcess, type SpawnOptions } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { IS_WINDOWS, ffmpegInstallHint } from "./config.js";

const EXE = IS_WINDOWS ? ".exe" : "";

/** Rutas habituales fuera del PATH según sistema operativo. */
function binaryCandidates(name: string, envVar: string): string[] {
  const home = process.env.HOME ?? process.env.USERPROFILE ?? "";
  const extra = IS_WINDOWS
    ? [
        `C:\\ffmpeg\\bin\\${name}${EXE}`,
        path.join(process.env.LOCALAPPDATA ?? "", "Microsoft", "WinGet", "Links", `${name}${EXE}`),
        path.join(process.env.ProgramData ?? "", "chocolatey", "bin", `${name}${EXE}`),
      ]
    : [
        `/opt/homebrew/bin/${name}`,
        `/usr/local/bin/${name}`,
        `/usr/bin/${name}`,
        `/snap/bin/${name}`,
        path.join(home, ".local", "bin", name),
      ];
  return [process.env[envVar]?.trim(), name, ...extra].filter((p): p is string => Boolean(p));
}

const CANDIDATE_PATHS = binaryCandidates("ffmpeg", "FFMPEG_PATH");

function isExplicitPath(p: string): boolean {
  return p.includes("/") || p.includes("\\");
}

let cachedPath: string | null | undefined;

export function resolveFfmpegPath(): string | null {
  if (cachedPath !== undefined) return cachedPath;

  for (const candidate of CANDIDATE_PATHS) {
    if (isExplicitPath(candidate) && !fs.existsSync(candidate)) continue;
    try {
      const probe = spawnSync(candidate, ["-version"], {
        encoding: "utf-8",
        timeout: 5000,
        stdio: ["ignore", "pipe", "ignore"],
      });
      if (probe.status === 0) {
        cachedPath = candidate;
        return candidate;
      }
    } catch {
      /* siguiente candidato */
    }
  }

  cachedPath = null;
  return null;
}

export function getFfmpegStatus(): {
  available: boolean;
  path?: string;
  version?: string;
  installHint: string;
} {
  const path = resolveFfmpegPath();
  if (!path) {
    return {
      available: false,
      installHint: ffmpegInstallHint(),
    };
  }

  const probe = spawnSync(path, ["-version"], {
    encoding: "utf-8",
    timeout: 5000,
    stdio: ["ignore", "pipe", "ignore"],
  });
  const firstLine = probe.stdout?.split("\n")[0] ?? "";
  const version = firstLine.replace(/^ffmpeg version\s+/i, "").split(/[\s,]+/)[0] ?? undefined;

  return {
    available: true,
    path,
    version,
    installHint: ffmpegInstallHint(),
  };
}

export class FfmpegNotFoundError extends Error {
  readonly installHint = ffmpegInstallHint();

  constructor(context = "operación de media") {
    super(
      `ffmpeg no está instalado (${context}). Instálalo con: ${ffmpegInstallHint()}`,
    );
    this.name = "FfmpegNotFoundError";
  }
}

export function spawnFfmpeg(
  args: string[],
  options: SpawnOptions = {},
): ChildProcess {
  const bin = resolveFfmpegPath();
  if (!bin) throw new FfmpegNotFoundError();
  return spawn(bin, args, options);
}

export function resetFfmpegCache(): void {
  cachedPath = undefined;
}

export type SilenceInterval = { start: number; end: number };

/** Parsea la salida de `silencedetect` de ffmpeg (stderr) a intervalos. */
export function parseSilenceOutput(stderr: string): SilenceInterval[] {
  const intervals: SilenceInterval[] = [];
  let pendingStart: number | null = null;
  for (const line of stderr.split("\n")) {
    const startM = line.match(/silence_start:\s*(-?[\d.]+)/);
    if (startM) {
      pendingStart = Math.max(0, parseFloat(startM[1]!));
      continue;
    }
    const endM = line.match(/silence_end:\s*(-?[\d.]+)/);
    if (endM && pendingStart != null) {
      const end = parseFloat(endM[1]!);
      if (end > pendingStart) intervals.push({ start: pendingStart, end });
      pendingStart = null;
    }
  }
  return intervals;
}

/** Detecta silencios en un archivo de audio/vídeo con ffmpeg `silencedetect`. */
export function detectSilences(
  filePath: string,
  opts: { noiseDb?: number; minSilenceSec?: number } = {},
): Promise<SilenceInterval[]> {
  return new Promise((resolve, reject) => {
    if (!resolveFfmpegPath()) {
      reject(new FfmpegNotFoundError("detección de silencios"));
      return;
    }
    const noise = opts.noiseDb ?? -30;
    const dur = opts.minSilenceSec ?? 0.6;
    const proc = spawnFfmpeg(
      ["-i", filePath, "-af", `silencedetect=noise=${noise}dB:d=${dur}`, "-f", "null", "-"],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
    let stderr = "";
    proc.stderr?.on("data", (d: Buffer) => { stderr += d.toString(); });
    proc.on("error", reject);
    proc.on("close", () => resolve(parseSilenceOutput(stderr)));
  });
}

export type LoudnessMeasurement = { inputLufs: number; targetLufs: number; gainDb: number; gainFactor: number };

/**
 * Parsea el bloque JSON que el filtro `loudnorm` de ffmpeg escribe en stderr
 * (modo medición) y calcula la ganancia estática (dB y multiplicador lineal)
 * necesaria para llevar `input_i` a `targetLufs`. Separada de `measureLoudness`
 * (que spawnea ffmpeg) para poder testear el parseo/aritmética sin ffmpeg real
 * — mismo patrón que `parseSilenceOutput`/`detectSilences`.
 */
export function parseLoudnormMeasurement(stderr: string, targetLufs: number): LoudnessMeasurement {
  const match = stderr.match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!match) {
    throw new Error("No se pudo medir el volumen (ffmpeg no devolvió datos de loudnorm)");
  }
  let parsed: Record<string, string>;
  try {
    parsed = JSON.parse(match[0]) as Record<string, string>;
  } catch {
    throw new Error("No se pudo interpretar la medición de volumen de ffmpeg");
  }
  const inputLufs = parseFloat(parsed.input_i ?? "");
  if (!Number.isFinite(inputLufs) || inputLufs <= -70) {
    throw new Error("No se pudo medir el volumen (la pista no tiene señal o es demasiado silenciosa)");
  }
  const gainDb = targetLufs - inputLufs;
  const gainFactor = Math.pow(10, gainDb / 20);
  return { inputLufs, targetLufs, gainDb, gainFactor };
}

/**
 * Mide la sonoridad integrada (LUFS) de un archivo con el filtro `loudnorm` de
 * ffmpeg en modo medición (una sola pasada, SIN re-codificar el archivo). El
 * llamador aplica `gainFactor` al `volume` del clip (multiplicador, ya
 * soportado en render) en vez de reescribir el archivo — mismo patrón que
 * `detectSilences`: análisis en el servidor, aplicación como props del clip
 * (T09: "normalización de volumen... no existe en absoluto").
 */
export function measureLoudness(filePath: string, targetLufs = -16): Promise<LoudnessMeasurement> {
  return new Promise((resolve, reject) => {
    if (!resolveFfmpegPath()) {
      reject(new FfmpegNotFoundError("normalización de volumen"));
      return;
    }
    const proc = spawnFfmpeg(
      ["-i", filePath, "-af", `loudnorm=I=${targetLufs}:TP=-1.5:print_format=json`, "-f", "null", "-"],
      { stdio: ["ignore", "ignore", "pipe"] },
    );
    let stderr = "";
    proc.stderr?.on("data", (d: Buffer) => { stderr += d.toString(); });
    proc.on("error", reject);
    proc.on("close", () => {
      try {
        resolve(parseLoudnormMeasurement(stderr, targetLufs));
      } catch (err) {
        reject(err);
      }
    });
  });
}

/** Duración en segundos vía ffprobe. */
export function probeMediaDurationSec(filePath: string): number | null {
  if (!resolveFfmpegPath()) return null;
  const candidates = binaryCandidates("ffprobe", "FFPROBE_PATH");

  for (const bin of candidates) {
    if (isExplicitPath(bin) && !fs.existsSync(bin)) continue;
    try {
      const probe = spawnSync(bin, [
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        filePath,
      ], { encoding: "utf-8", timeout: 15000 });
      if (probe.status !== 0) continue;
      const sec = parseFloat((probe.stdout ?? "").trim());
      if (Number.isFinite(sec) && sec > 0) return sec;
    } catch {
      continue;
    }
  }
  return null;
}

/**
 * `renderMedia` escribe/mezcla el .mp4 de forma progresiva directamente en
 * `outputLocation`, no en un temporal con rename atómico al terminar — si el
 * render falla o se cancela a mitad, ese archivo parcial se queda tal cual en
 * el disco. Sin este cleanup, `GET /api/renders` (que solo lista .mp4 por
 * nombre, sin verificar que el render haya terminado bien) lo mostraba como
 * una exportación completa más, indistinguible de una real (T11 item 4: "no
 * presentar un archivo incompleto como una exportación terminada"). Llamar
 * desde el catch de cada intento de render, best-effort (nunca lanza).
 */
export async function cleanupPartialRender(outputLocation: string): Promise<void> {
  try {
    await fs.promises.unlink(outputLocation);
  } catch {
    // No existía (falló antes de escribir nada) u otro error de borrado — no crítico.
  }
}

/**
 * Une varios fotogramas JPEG del mismo tamaño en una tira horizontal, para que
 * un modelo de visión los vea juntos y en orden en una sola imagen. Devuelve
 * null si no hay ffmpeg o falla: el llamador decide con qué quedarse.
 */
export async function contactSheet(jpegs: Buffer[]): Promise<Buffer | null> {
  if (jpegs.length < 2 || !resolveFfmpegPath()) return null;
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "aieditor-sheet-"));
  try {
    const inputs = await Promise.all(jpegs.map(async (buffer, i) => {
      const file = path.join(dir, `${i}.jpg`);
      await fs.promises.writeFile(file, buffer);
      return file;
    }));
    const out = path.join(dir, "sheet.jpg");
    const code = await new Promise<number | null>(resolve => {
      const proc = spawnFfmpeg(["-y", "-loglevel", "error", ...inputs.flatMap(f => ["-i", f]),
        "-filter_complex", `hstack=inputs=${inputs.length}`, "-q:v", "4", out], { stdio: "ignore" });
      proc.on("error", () => resolve(null));
      proc.on("close", resolve);
    });
    return code === 0 ? await fs.promises.readFile(out) : null;
  } catch {
    return null;
  } finally {
    await fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
