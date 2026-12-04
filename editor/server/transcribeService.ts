import fs from "fs";
import fsp from "fs/promises";
import os from "os";
import path from "path";
import { Readable } from "stream";
import { createRequire } from "module";
import { pipeline } from "stream/promises";
import type { WhisperContext } from "whisper-cpp-node";
import { DIRS } from "./workspaceService.js";
import { FfmpegNotFoundError, spawnFfmpeg } from "./ffmpegUtils.js";
import { getResolvedAiModels, type WhisperModelId } from "./aiModels.js";
import type { ChildProcess } from "child_process";
import { estimateWords, wordsFromTokens, type TimedWord } from "../src/utils/wordTiming.js";

const WHISPER_FILES: Record<WhisperModelId, { file: string; sizeHint: string }> = {
  tiny: { file: "ggml-tiny.bin", sizeHint: "~75 MB" },
  base: { file: "ggml-base.bin", sizeHint: "~145 MB" },
  small: { file: "ggml-small.bin", sizeHint: "~465 MB" },
  medium: { file: "ggml-medium.bin", sizeHint: "~1.5 GB" },
};

const WHISPER_BASE_URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main";

export type TranscribeSegment = { inicio: number; fin: number; texto: string };

export type TranscribePayload = {
  texto: string;
  duracion: number;
  segmentos: TranscribeSegment[];
  /** Tiempos por palabra (segundos del archivo), para subtítulos palabra a palabra. */
  palabras: TimedWord[];
  silencios: { inicio: number; fin: number }[];
  recorte: { inicio: number; fin: number };
};

let whisperCtx: WhisperContext | null = null;
let ctxModelPath: string | null = null;
let downloadPromise: Promise<string> | null = null;

type WhisperModule = Pick<typeof import("whisper-cpp-node"), "createWhisperContext" | "transcribeAsync">;
let whisperModule: WhisperModule | null = null;
let whisperLoadError: string | null = null;
let whisperLoadPromise: Promise<WhisperModule | null> | null = null;

/**
 * `whisper-cpp-node` es un addon nativo que solo trae binarios para algunas
 * plataformas (darwin-arm64, win32). Se carga de forma perezosa para que el
 * servidor arranque igualmente en Linux / Intel Mac: la transcripción quedará
 * marcada como no disponible en lugar de tumbar el proceso.
 */
async function loadWhisper(): Promise<WhisperModule | null> {
  if (whisperModule) return whisperModule;
  if (whisperLoadError) return null;
  if (!whisperLoadPromise) {
    // createRequire en vez de import(): el paquete solo publica la entrada CJS y bajo
    // tsx (modo CJS) el import() dinámico resolvía a un dist/index.mjs inexistente.
    whisperLoadPromise = Promise.resolve()
      .then(() => {
        const req = createRequire(__filename);
        const m = req("whisper-cpp-node") as WhisperModule;
        if (typeof m.createWhisperContext !== "function") throw new Error("addon nativo sin createWhisperContext");
        whisperModule = m;
        return m;
      })
      .catch((err: unknown) => {
        whisperLoadError = err instanceof Error ? err.message : String(err);
        console.warn(`[whisper] no disponible en ${process.platform}-${process.arch}: ${whisperLoadError}`);
        return null;
      });
  }
  return whisperLoadPromise;
}

/** Arranca la carga en background (no bloquea ni lanza). */
export function warmupWhisper(): void {
  void loadWhisper();
}

export function whisperUnavailableMessage(): string {
  return `Transcripción local no disponible en esta plataforma (${process.platform}-${process.arch}): ${whisperLoadError ?? "whisper-cpp-node no cargó"}.`;
}

function getWhisperModelId(): WhisperModelId {
  return getResolvedAiModels().whisper;
}

function getModelFileName(): string {
  return WHISPER_FILES[getWhisperModelId()].file;
}

function getModelPath(): string {
  return path.join(DIRS.models, getModelFileName());
}

async function downloadModel(dest: string, modelId: WhisperModelId): Promise<void> {
  const tmp = `${dest}.download`;
  const file = WHISPER_FILES[modelId].file;
  console.log(`[whisper] Descargando modelo ${modelId} (${WHISPER_FILES[modelId].sizeHint}), primera vez…`);

  const res = await fetch(`${WHISPER_BASE_URL}/${file}`);
  if (!res.ok || !res.body) {
    throw new Error(`No se pudo descargar el modelo Whisper (HTTP ${res.status})`);
  }

  await pipeline(
    Readable.fromWeb(res.body as import("stream/web").ReadableStream),
    fs.createWriteStream(tmp),
  );
  await fsp.rename(tmp, dest);
  console.log("[whisper] Modelo listo:", dest);
}

export async function ensureWhisperModel(): Promise<string> {
  const modelPath = getModelPath();
  if (fs.existsSync(modelPath)) return modelPath;

  if (!downloadPromise) {
    downloadPromise = (async () => {
      fs.mkdirSync(DIRS.models, { recursive: true });
      await downloadModel(modelPath, getWhisperModelId());
      return modelPath;
    })().finally(() => {
      downloadPromise = null;
    });
  }

  return downloadPromise;
}

function getWhisperContext(whisper: WhisperModule, modelPath: string): WhisperContext {
  if (whisperCtx && ctxModelPath === modelPath) return whisperCtx;
  if (whisperCtx) {
    whisperCtx.free();
    whisperCtx = null;
  }
  // Alineación DTW: tiempos por palabra fiables (sin ella se desvían hasta ~1 s
  // cerca de las pausas). El preset se llama igual que el modelo.
  try {
    whisperCtx = whisper.createWhisperContext({ model: modelPath, use_gpu: true, no_prints: true, dtw: getWhisperModelId() });
  } catch {
    whisperCtx = whisper.createWhisperContext({ model: modelPath, use_gpu: true, no_prints: true });
  }
  ctxModelPath = modelPath;
  return whisperCtx;
}

function parseTimestamp(ts: string): number {
  const normalized = ts.replace(".", ",");
  const [hms, msPart = "0"] = normalized.split(",");
  const [h = 0, m = 0, s = 0] = hms.split(":").map(Number);
  const ms = Number(msPart) || 0;
  return h * 3600 + m * 60 + s + ms / 1000;
}

function extractAudioWav(mediaPath: string): Promise<string> {
  const out = `${mediaPath}.16k.wav`;
  return new Promise((resolve, reject) => {
    let proc: ChildProcess;
    try {
      proc = spawnFfmpeg(
        ["-y", "-i", mediaPath, "-ac", "1", "-ar", "16000", out],
        { stdio: ["ignore", "ignore", "pipe"] },
      );
    } catch (err) {
      if (err instanceof FfmpegNotFoundError) {
        reject(new Error(err.message));
        return;
      }
      reject(err);
      return;
    }
    let err = "";
    proc.stderr?.on("data", (chunk: Buffer) => {
      err += chunk.toString();
    });
    proc.on("close", (code: number | null) => {
      if (code === 0) resolve(out);
      else reject(new Error(`ffmpeg falló al extraer audio: ${err.slice(-400)}`));
    });
    proc.on("error", () => reject(new FfmpegNotFoundError("extracción de audio")));
  });
}

function segmentText(seg: unknown): string {
  if (Array.isArray(seg)) return String(seg[2] ?? "").trim();
  if (seg && typeof seg === "object" && "text" in seg) {
    return String((seg as { text: string }).text).trim();
  }
  return "";
}

function segmentTimes(seg: unknown): { start: number; end: number } {
  if (Array.isArray(seg)) {
    return {
      start: parseTimestamp(String(seg[0])),
      end: parseTimestamp(String(seg[1])),
    };
  }
  if (seg && typeof seg === "object" && "start" in seg && "end" in seg) {
    const s = seg as { start: string; end: string };
    return { start: parseTimestamp(s.start), end: parseTimestamp(s.end) };
  }
  return { start: 0, end: 0 };
}

function buildSilencios(segments: TranscribeSegment[]): { inicio: number; fin: number }[] {
  const silencios: { inicio: number; fin: number }[] = [];
  for (let i = 0; i < segments.length - 1; i++) {
    const gap = segments[i + 1]!.inicio - segments[i]!.fin;
    if (gap > 1.0) silencios.push({ inicio: segments[i]!.fin, fin: segments[i + 1]!.inicio });
  }
  return silencios;
}

export async function transcribeLocal(mediaPath: string): Promise<TranscribePayload> {
  const whisper = await loadWhisper();
  if (!whisper) throw new Error(whisperUnavailableMessage());
  const modelPath = await ensureWhisperModel();
  const ctx = getWhisperContext(whisper, modelPath);
  const audioPath = await extractAudioWav(mediaPath);

  try {
    const result = await whisper.transcribeAsync(ctx, {
      fname_inp: audioPath,
      language: "es",
      n_threads: Math.min(8, os.cpus().length),
      // Tiempos por token: de ahí salen los de cada palabra.
      token_timestamps: true,
    });

    const segmentos: TranscribeSegment[] = (result.segments ?? [])
      .map((seg) => {
        const { start, end } = segmentTimes(seg);
        return { inicio: start, fin: end, texto: segmentText(seg) };
      })
      .filter((s) => s.texto);

    const texto = segmentos.map((s) => s.texto).join(" ").trim();
    const duracion = segmentos.length ? segmentos[segmentos.length - 1]!.fin : 0;
    const silencios = buildSilencios(segmentos);
    // Si esta build del addon no devuelve tokens, se estiman repartiendo cada frase.
    const fromTokens = wordsFromTokens((result.segments ?? []) as { tokens?: { text: string; t0: number; t1: number; t_dtw?: number }[] }[]);
    const palabras = fromTokens.length ? fromTokens : estimateWords(segmentos);

    return {
      texto,
      duracion,
      segmentos,
      palabras,
      silencios,
      recorte: {
        inicio: Math.round(segmentos[0]?.inicio ?? 0),
        fin: Math.round(segmentos[segmentos.length - 1]?.fin ?? duracion),
      },
    };
  } finally {
    if (fs.existsSync(audioPath)) fs.unlinkSync(audioPath);
  }
}

export function getWhisperStatus(): {
  engine: "local";
  /** false si el addon nativo no existe para esta plataforma */
  available: boolean;
  unavailableReason?: string;
  model: string;
  modelReady: boolean;
  modelPath: string;
  modelSizeMb?: number;
  downloading: boolean;
} {
  const modelPath = getModelPath();
  const modelReady = fs.existsSync(modelPath);
  let modelSizeMb: number | undefined;
  if (modelReady) {
    modelSizeMb = Math.round(fs.statSync(modelPath).size / 1e6);
  }
  return {
    engine: "local",
    available: whisperLoadError === null,
    unavailableReason: whisperLoadError ?? undefined,
    model: getWhisperModelId(),
    modelReady,
    modelPath,
    modelSizeMb,
    downloading: downloadPromise !== null,
  };
}
