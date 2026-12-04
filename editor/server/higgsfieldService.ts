import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { HiggsfieldClient } from "@higgsfield/client";
import {
  APIError,
  AuthenticationError,
  BadInputError,
  NotEnoughCreditsError,
  ValidationError,
} from "@higgsfield/client";
import { createHiggsfieldClient } from "@higgsfield/client/v2";
import { readConfig } from "./userDataService.js";
import { ROOT } from "./config.js";
import { AI_MODEL_CATALOG, getResolvedAiModels } from "./aiModels.js";
import { downloadMediaToAssets, resolveLocalAssetPath } from "./mediaAssetService.js";

const FIXTURE_MP4 = path.join(ROOT, "test", "fixtures", "minimal.mp4");
/** 1×1 JPEG válido para mocks E2E */
const MOCK_JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAb/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA//2Q==",
  "base64",
);

export function getHiggsfieldCredentials(): string | null {
  const env = process.env.HF_CREDENTIALS ?? process.env.HIGGSFIELD_CREDENTIALS;
  const raw = env?.trim() || readConfig().higgsfieldCredentials?.trim();
  return raw || null;
}

export function hasHiggsfield(): boolean {
  return !!getHiggsfieldCredentials();
}

export function isHiggsfieldMock(): boolean {
  return process.env.HIGGSFIELD_MOCK === "1" || process.env.AI_MOCK === "1";
}

function parseCredentials(): { apiKey: string; apiSecret: string } {
  const raw = getHiggsfieldCredentials();
  if (!raw) throw new Error("Falta Higgsfield (KEY_ID:KEY_SECRET en .env o ⚙ Ajustes → IA)");
  const idx = raw.indexOf(":");
  if (idx <= 0 || idx >= raw.length - 1) {
    throw new Error("Formato Higgsfield inválido — usa KEY_ID:KEY_SECRET");
  }
  return { apiKey: raw.slice(0, idx), apiSecret: raw.slice(idx + 1) };
}

function v2Client() {
  const credentials = getHiggsfieldCredentials();
  if (!credentials) throw new Error("Falta Higgsfield (KEY_ID:KEY_SECRET en .env o Ajustes)");
  return createHiggsfieldClient({
    credentials,
    maxPollTime: 300_000,
    pollInterval: 2_000,
  });
}

function v1Client(): HiggsfieldClient {
  const { apiKey, apiSecret } = parseCredentials();
  return new HiggsfieldClient({ apiKey, apiSecret });
}

export function formatHiggsfieldError(err: unknown): string {
  if (err instanceof AuthenticationError) {
    return "Credenciales Higgsfield inválidas. Verifica KEY_ID:KEY_SECRET en ⚙ Ajustes → IA.";
  }
  if (err instanceof NotEnoughCreditsError) {
    return "Sin créditos en Higgsfield. Recarga en cloud.higgsfield.ai";
  }
  if (err instanceof BadInputError || err instanceof ValidationError) {
    return err.message;
  }
  if (err instanceof APIError) {
    return err.message;
  }
  if (err instanceof Error) {
    const m = err.message.toLowerCase();
    if (m.includes("credentialsmissed") || m.includes("invalid api credentials")) {
      return "Credenciales Higgsfield inválidas. Verifica KEY_ID:KEY_SECRET en ⚙ Ajustes → IA.";
    }
    return err.message.length > 280 ? `${err.message.slice(0, 280)}…` : err.message;
  }
  return "Error Higgsfield";
}

function pickText2ImageModel(override?: string): string {
  const active = getResolvedAiModels();
  const id = override ?? active.higgsfieldText2Image;
  return AI_MODEL_CATALOG.higgsfieldText2Image.some(o => o.id === id)
    ? id
    : active.higgsfieldText2Image;
}

function pickImg2VideoModel(override?: string): string {
  const active = getResolvedAiModels();
  const id = override ?? active.higgsfieldImg2Video;
  return AI_MODEL_CATALOG.higgsfieldImg2Video.some(o => o.id === id)
    ? id
    : active.higgsfieldImg2Video;
}

function extractImageUrl(jobSet: { images?: { url: string }[]; video?: { url: string } }): string | null {
  return jobSet.images?.[0]?.url ?? null;
}

function extractVideoUrl(jobSet: { images?: { url: string }[]; video?: { url: string } }): string | null {
  return jobSet.video?.url ?? null;
}

function assertJobCompleted(status: string, kind: "imagen" | "vídeo"): void {
  if (status === "completed") return;
  if (status === "nsfw") {
    throw new Error("Contenido bloqueado por moderación de Higgsfield. Ajusta el prompt e inténtalo de nuevo.");
  }
  if (status === "failed") {
    throw new Error(`La generación de ${kind} falló en Higgsfield. Inténtalo de nuevo.`);
  }
  throw new Error(`Higgsfield ${kind}: ${status}`);
}

async function ensurePublicImageUrl(imageUrl: string, onProgress?: HiggsfieldProgress): Promise<string> {
  const isLocal = /localhost|127\.0\.0\.1/i.test(imageUrl);
  if (!isLocal) return imageUrl;

  const filePath = resolveLocalAssetPath(imageUrl);
  if (!filePath) throw new Error("No se encontró la imagen local para subir a Higgsfield");

  onProgress?.(18, "uploading");
  const buf = await fsp.readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const format = ext === ".png" ? "png" : ext === ".webp" ? "webp" : "jpeg";
  const uploadClient = v1Client();
  try {
    return await uploadClient.uploadImage(buf, format);
  } finally {
    uploadClient.close();
  }
}

export type HiggsfieldProgress = (pct: number, status: string) => void;

export async function higgsfieldText2Image(
  prompt: string,
  aspectRatio: string,
  onProgress?: HiggsfieldProgress,
  modelOverride?: string,
  projectId?: string,
): Promise<string> {
  const modelId = pickText2ImageModel(modelOverride);
  onProgress?.(8, "queued");
  onProgress?.(15, "generating");

  const hf = v2Client();
  const jobSet = await hf.subscribe(modelId, {
    input: {
      prompt,
      aspect_ratio: aspectRatio,
      safety_tolerance: 2,
    },
    withPolling: true,
  });

  onProgress?.(82, "downloading");
  assertJobCompleted(jobSet.status, "imagen");
  const url = extractImageUrl(jobSet);
  if (!url) throw new Error("Higgsfield no devolvió URL de imagen");
  const { assetUrl } = await downloadMediaToAssets(url, "image", "hf_img", projectId);
  onProgress?.(100, "done");
  return assetUrl;
}

export async function higgsfieldImg2Video(
  imageUrl: string,
  prompt: string,
  onProgress?: HiggsfieldProgress,
  modelOverride?: string,
  projectId?: string,
): Promise<string> {
  const modelId = pickImg2VideoModel(modelOverride);
  const publicImageUrl = await ensurePublicImageUrl(imageUrl, onProgress);

  onProgress?.(25, "queued");
  onProgress?.(35, "generating");

  const hf = v2Client();
  const jobSet = await hf.subscribe("/v1/image2video/dop", {
    input: {
      model: modelId,
      prompt: prompt || "Cinematic camera movement",
      input_images: [{ type: "image_url", image_url: publicImageUrl }],
    },
    withPolling: true,
  });

  onProgress?.(85, "downloading");
  assertJobCompleted(jobSet.status, "vídeo");
  const url = extractVideoUrl(jobSet);
  if (!url) throw new Error("Higgsfield no devolvió URL de vídeo");
  const { assetUrl } = await downloadMediaToAssets(url, "video", "hf_vid", projectId);
  onProgress?.(100, "done");
  return assetUrl;
}

async function sleep(ms: number) {
  await new Promise(r => setTimeout(r, ms));
}

export async function mockHiggsfieldImage(
  onProgress?: HiggsfieldProgress,
  projectId?: string,
): Promise<{ filename: string; assetUrl: string }> {
  onProgress?.(20, "generating");
  await sleep(350);
  onProgress?.(70, "downloading");
  const { getActiveAssetDirs, assetUrlFor, resolveProjectAssetDir } = await import("./workspaceService.js");
  const filename = `hf_img_mock_${Date.now()}.jpg`;
  const dir = (projectId && resolveProjectAssetDir(projectId, "image")) || getActiveAssetDirs().image;
  await fsp.mkdir(dir, { recursive: true });
  await fsp.writeFile(path.join(dir, filename), MOCK_JPEG);
  onProgress?.(100, "done");
  return { filename, assetUrl: assetUrlFor("image", filename, projectId) };
}

export async function mockHiggsfieldVideo(
  onProgress?: HiggsfieldProgress,
  projectId?: string,
): Promise<{ filename: string; assetUrl: string }> {
  onProgress?.(20, "generating");
  await sleep(400);
  onProgress?.(65, "generating");
  await sleep(300);
  onProgress?.(90, "downloading");

  if (!fs.existsSync(FIXTURE_MP4)) {
    throw new Error("Fixture minimal.mp4 no encontrado para mock Higgsfield");
  }
  const buf = await fsp.readFile(FIXTURE_MP4);
  const { getActiveAssetDirs, assetUrlFor, resolveProjectAssetDir } = await import("./workspaceService.js");
  const filename = `hf_vid_mock_${Date.now()}.mp4`;
  const dir = (projectId && resolveProjectAssetDir(projectId, "video")) || getActiveAssetDirs().video;
  await fsp.mkdir(dir, { recursive: true });
  await fsp.writeFile(path.join(dir, filename), buf);
  onProgress?.(100, "done");
  return { filename, assetUrl: assetUrlFor("video", filename, projectId) };
}
