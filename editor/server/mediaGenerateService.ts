import type { MediaProvider } from "./userDataService.js";
import { AI_MODEL_CATALOG, getMediaProvider, getResolvedAiModels } from "./aiModels.js";
import {
  formatHiggsfieldError,
  hasHiggsfield,
  higgsfieldImg2Video,
  isHiggsfieldMock,
  mockHiggsfieldVideo,
} from "./higgsfieldService.js";
import {
  isMinimaxMock,
  mockMinimaxVideo,
  pollMinimaxVideoTask,
  saveVideoBuffer,
  submitMinimaxImg2Video,
} from "./minimaxService.js";
import { getProviderCreds } from "./llmConfig.js";

export type MediaProgress = (pct: number, status: string) => void;

function getMinimaxKey(): string | null {
  return getProviderCreds("minimax").apiKey;
}

export function hasMinimaxMedia(): boolean {
  return !!getMinimaxKey() || isMinimaxMock();
}

/** Proveedor efectivo para img2video con fallback si falta la key preferida. */
export function resolveImg2VideoProvider(override?: MediaProvider): MediaProvider {
  const preferred = override ?? getMediaProvider();
  if (preferred === "higgsfield" && (hasHiggsfield() || isHiggsfieldMock())) return "higgsfield";
  if (preferred === "minimax" && hasMinimaxMedia()) return "minimax";
  if (hasHiggsfield() || isHiggsfieldMock()) return "higgsfield";
  if (hasMinimaxMedia()) return "minimax";
  return preferred;
}

function pickModel(
  category: "higgsfieldImg2Video" | "minimaxImg2Video",
  override?: string,
): string {
  const active = getResolvedAiModels();
  const id = override ?? active[category];
  const catalog = AI_MODEL_CATALOG[category];
  return catalog.some(o => o.id === id) ? id : active[category];
}

export async function runImg2Video(opts: {
  imageUrl: string;
  prompt?: string;
  durationSeconds?: number;
  provider?: MediaProvider;
  model?: string;
  onProgress?: MediaProgress;
  /** Evita que una generación de minutos termine en el proyecto equivocado si el usuario cambia de proyecto activo mientras tanto (T10). */
  projectId?: string;
}): Promise<{ assetUrl: string; provider: MediaProvider }> {
  const provider = resolveImg2VideoProvider(opts.provider);
  const prompt = opts.prompt?.trim() || "Cinematic subtle motion";

  if (provider === "higgsfield") {
    if (!hasHiggsfield() && !isHiggsfieldMock()) {
      throw new Error("Falta Higgsfield (KEY_ID:KEY_SECRET en .env o ⚙ Ajustes → IA)");
    }
    if (isHiggsfieldMock()) {
      const mock = await mockHiggsfieldVideo(opts.onProgress, opts.projectId);
      return { assetUrl: mock.assetUrl, provider };
    }
    try {
      const model = pickModel("higgsfieldImg2Video", opts.model);
      const assetUrl = await higgsfieldImg2Video(opts.imageUrl, prompt, opts.onProgress, model, opts.projectId);
      return { assetUrl, provider };
    } catch (err) {
      throw new Error(formatHiggsfieldError(err));
    }
  }

  const apiKey = getMinimaxKey();
  if (!apiKey && !isMinimaxMock()) {
    throw new Error("Falta MINIMAX_API_KEY (configúralo en .env o en ⚙ Ajustes → IA)");
  }
  if (isMinimaxMock()) {
    const mock = await mockMinimaxVideo((pct, status) => opts.onProgress?.(pct, status ?? "generating"), opts.projectId);
    return { assetUrl: mock.assetUrl, provider: "minimax" };
  }

  opts.onProgress?.(8, "generating");
  const taskId = await submitMinimaxImg2Video(apiKey!, {
    imageUrl: opts.imageUrl,
    prompt,
    durationSeconds: opts.durationSeconds ?? 6,
  });
  const videoUrl = await pollMinimaxVideoTask(apiKey!, taskId, pct => {
    opts.onProgress?.(pct, "generating");
  });
  opts.onProgress?.(92, "downloading");
  const videoRes = await fetch(videoUrl);
  if (!videoRes.ok) throw new Error(`Error descargando vídeo (${videoRes.status})`);
  const buf = Buffer.from(await videoRes.arrayBuffer());
  const { assetUrl } = await saveVideoBuffer(buf, opts.projectId);
  opts.onProgress?.(100, "done");
  return { assetUrl, provider: "minimax" };
}

export function img2VideoProviderLabel(provider: MediaProvider): string {
  return provider === "higgsfield" ? "Higgsfield DoP" : "MiniMax Hailuo";
}

export function missingImg2VideoKeyMessage(provider: MediaProvider): string {
  if (provider === "higgsfield") {
    return "Falta Higgsfield (KEY_ID:KEY_SECRET en .env o ⚙ Ajustes → IA)";
  }
  return "Falta MINIMAX_API_KEY (configúralo en .env o en ⚙ Ajustes → IA)";
}
