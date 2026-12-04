import fsp from "fs/promises";
import path from "path";
import { ROOT } from "./config.js";
import { getResolvedAiModels } from "./aiModels.js";
import { assetUrlFor, getActiveAssetDirs, resolveProjectAssetDir } from "./workspaceService.js";

/** API oficial MiniMax M3 / Hailuo — https://platform.minimax.io */
const API_BASE = process.env.MINIMAX_API_BASE ?? "https://api.minimax.io";
const POLL_INTERVAL_MS = 2000;
const POLL_TIMEOUT_MS = 120_000;
const FIXTURE_MP4 = path.join(ROOT, "test", "fixtures", "minimal.mp4");

function getMinimaxText2VideoModel(): string {
  return getResolvedAiModels().minimaxText2Video;
}

function getMinimaxImg2VideoModel(): string {
  return getResolvedAiModels().minimaxImg2Video;
}

/** @deprecated use getMinimaxText2VideoModel */
export const MINIMAX_DEFAULT_MODEL = process.env.MINIMAX_MODEL ?? "MiniMax-Hailuo-2.3";
export const MINIMAX_IMG2VID_MODEL = process.env.MINIMAX_IMG2VID_MODEL ?? MINIMAX_DEFAULT_MODEL;

export function getMinimaxConfig() {
  return {
    apiBase: API_BASE,
    text2videoModel: getMinimaxText2VideoModel(),
    img2videoModel: getMinimaxImg2VideoModel(),
  };
}

export function isMinimaxMock(): boolean {
  return process.env.MINIMAX_MOCK === "1";
}

export type MinimaxQuotaInfo = {
  videoIncluded: boolean;
  videoWeeklyPercent: number | null;
  generalWeeklyPercent: number | null;
  hint: string | null;
};

/** Mensajes claros para errores frecuentes de MiniMax (códigos oficiales). */
export function formatMinimaxApiError(statusCode?: number, statusMsg?: string): string {
  if (statusCode === 2056) {
    return (
      "Tu key es de Token Plan (Subscription Key) pero no incluye cuota de vídeo (0/0). " +
      "Para text2video/img2video usa la API Key pay-as-you-go de " +
      "platform.minimax.io → Account Management → API Keys (Open Platform), " +
      "o compra Credits que cubran generación de vídeo."
    );
  }
  if (statusCode === 1008) {
    return "Saldo insuficiente en MiniMax. Recarga créditos en platform.minimax.io.";
  }
  if (statusCode === 2049) {
    return "API Key inválida. Verifica que copiaste la key correcta (Open Platform vs Subscription).";
  }
  if (statusMsg) return statusCode ? `${statusMsg} (${statusCode})` : statusMsg;
  return "Error MiniMax";
}

/** Consulta cuota Token Plan — el panel puede mostrar 100% en vídeo con total_count 0. */
export async function getMinimaxQuotaInfo(apiKey: string): Promise<MinimaxQuotaInfo | null> {
  try {
    const res = await fetch("https://www.minimax.io/v1/token_plan/remains", {
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    });
    if (!res.ok) return null;
    const data = await res.json() as {
      model_remains?: Array<{
        model_name?: string;
        current_weekly_remaining_percent?: number;
        current_weekly_total_count?: number;
        current_interval_total_count?: number;
      }>;
    };
    const video = data.model_remains?.find(m => m.model_name === "video");
    const general = data.model_remains?.find(m => m.model_name === "general");
    const videoIncluded =
      (video?.current_weekly_total_count ?? 0) > 0 ||
      (video?.current_interval_total_count ?? 0) > 0;
    let hint: string | null = null;
    if (video && !videoIncluded) {
      hint =
        "Token Plan sin cuota de vídeo (0/0). Usa API Key pay-as-you-go o compra Credits para vídeo.";
    }
    return {
      videoIncluded,
      videoWeeklyPercent: video?.current_weekly_remaining_percent ?? null,
      generalWeeklyPercent: general?.current_weekly_remaining_percent ?? null,
      hint,
    };
  } catch {
    return null;
  }
}

function normalizeDuration(seconds?: number): number {
  const d = seconds ?? 6;
  return d >= 10 ? 10 : 6;
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

function authHeaders(apiKey: string): Record<string, string> {
  return { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" };
}

/** 16:9 / 9:16 → 1080P; 1:1 → 768P (según docs MiniMax) */
export function aspectRatioToResolution(aspectRatio: string): string {
  return aspectRatio === "1:1" ? "768P" : "1080P";
}

async function parseMinimaxError(res: Response): Promise<string> {
  try {
    const data = await res.json() as { base_resp?: { status_msg?: string; status_code?: number } };
    const msg = data.base_resp?.status_msg;
    const code = data.base_resp?.status_code;
    if (msg) return code ? `${msg} (${code})` : msg;
  } catch { /* ignore */ }
  return `HTTP ${res.status}`;
}

export async function submitMinimaxText2Video(
  apiKey: string,
  opts: { prompt: string; durationSeconds?: number; aspectRatio?: string },
): Promise<string> {
  const res = await fetch(`${API_BASE}/v1/video_generation`, {
    method: "POST",
    headers: authHeaders(apiKey),
    body: JSON.stringify({
      model: getMinimaxText2VideoModel(),
      prompt: opts.prompt,
      duration: normalizeDuration(opts.durationSeconds),
      resolution: aspectRatioToResolution(opts.aspectRatio ?? "16:9"),
    }),
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error(`MiniMax API key inválida (${res.status})`);
  }
  if (!res.ok) throw new Error(`MiniMax submit: ${await parseMinimaxError(res)}`);

  const data = await res.json() as { task_id?: string; base_resp?: { status_code?: number; status_msg?: string } };
  if (data.base_resp?.status_code !== 0 && data.base_resp?.status_code !== undefined) {
    throw new Error(formatMinimaxApiError(data.base_resp.status_code, data.base_resp.status_msg));
  }
  if (!data.task_id) throw new Error("MiniMax no devolvió task_id");
  return data.task_id;
}

export async function submitMinimaxImg2Video(
  apiKey: string,
  opts: { imageUrl: string; prompt?: string; durationSeconds?: number },
): Promise<string> {
  const res = await fetch(`${API_BASE}/v1/video_generation`, {
    method: "POST",
    headers: authHeaders(apiKey),
    body: JSON.stringify({
      model: getMinimaxImg2VideoModel(),
      first_frame_image: opts.imageUrl,
      prompt: opts.prompt?.trim() || "Subtle cinematic motion",
      duration: normalizeDuration(opts.durationSeconds),
      resolution: "1080P",
    }),
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error(`MiniMax API key inválida (${res.status})`);
  }
  if (!res.ok) throw new Error(`MiniMax submit: ${await parseMinimaxError(res)}`);

  const data = await res.json() as { task_id?: string; base_resp?: { status_code?: number; status_msg?: string } };
  if (data.base_resp?.status_code !== 0 && data.base_resp?.status_code !== undefined) {
    throw new Error(formatMinimaxApiError(data.base_resp.status_code, data.base_resp.status_msg));
  }
  if (!data.task_id) throw new Error("MiniMax no devolvió task_id");
  return data.task_id;
}

async function retrieveDownloadUrl(apiKey: string, fileId: string): Promise<string> {
  const res = await fetch(`${API_BASE}/v1/files/retrieve?file_id=${encodeURIComponent(fileId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) throw new Error(`MiniMax retrieve: ${await parseMinimaxError(res)}`);

  const data = await res.json() as {
    file?: { download_url?: string };
    base_resp?: { status_code?: number; status_msg?: string };
  };
  if (data.base_resp?.status_code !== 0 && data.base_resp?.status_code !== undefined) {
    throw new Error(data.base_resp.status_msg ?? "Error al descargar vídeo");
  }
  const url = data.file?.download_url;
  if (!url) throw new Error("MiniMax no devolvió download_url");
  return url.startsWith("http") ? url : `https://${url}`;
}

export async function pollMinimaxVideoTask(
  apiKey: string,
  taskId: string,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  let pct = 15;

  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS);
    pct = Math.min(88, pct + 4);
    onProgress?.(pct);

    const pollRes = await fetch(
      `${API_BASE}/v1/query/video_generation?task_id=${encodeURIComponent(taskId)}`,
      { headers: { Authorization: `Bearer ${apiKey}` } },
    );

    if (pollRes.status === 401 || pollRes.status === 403) {
      throw new Error(`MiniMax API key inválida o sin permisos (${pollRes.status})`);
    }
    if (!pollRes.ok) continue;

    const pollData = await pollRes.json() as {
      status?: string;
      file_id?: string;
      base_resp?: { status_code?: number; status_msg?: string };
    };

    if (pollData.status === "Success" && pollData.file_id) {
      onProgress?.(90);
      return retrieveDownloadUrl(apiKey, pollData.file_id);
    }
    if (pollData.status === "Fail") {
      throw new Error(pollData.base_resp?.status_msg ?? "MiniMax reportó fallo en la generación");
    }
  }

  throw new Error("Tiempo agotado esperando a MiniMax (2 min)");
}

/**
 * `projectId` explícito evita que una generación que tarda minutos termine
 * guardada en los assets del proyecto equivocado si el usuario cambia de
 * proyecto activo mientras tanto (T10, mismo bug ya corregido en render).
 */
export async function saveVideoBuffer(buf: Buffer, projectId?: string): Promise<{ filename: string; assetUrl: string }> {
  const filename = `gen_${Date.now()}.mp4`;
  const videoDir = (projectId && resolveProjectAssetDir(projectId, "video")) || getActiveAssetDirs().video;
  await fsp.mkdir(videoDir, { recursive: true });
  const destPath = path.join(videoDir, filename);
  await fsp.writeFile(destPath, buf);
  return { filename, assetUrl: assetUrlFor("video", filename, projectId) };
}

/** Mock: copia fixture MP4 y devuelve URL local */
export async function mockMinimaxVideo(
  onProgress?: (pct: number, status?: string) => void,
  projectId?: string,
): Promise<{ filename: string; assetUrl: string }> {
  onProgress?.(20, "generating");
  await sleep(400);
  onProgress?.(60, "generating");
  await sleep(300);
  onProgress?.(92, "downloading");

  const buf = await fsp.readFile(FIXTURE_MP4);
  const result = await saveVideoBuffer(buf, projectId);
  onProgress?.(100, "done");
  return result;
}
