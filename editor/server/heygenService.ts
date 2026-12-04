import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { readConfig } from "./userDataService.js";
import { ROOT } from "./config.js";
import { downloadMediaToAssets } from "./mediaAssetService.js";
import { assetUrlFor, getActiveAssetDirs, resolveProjectAssetDir } from "./workspaceService.js";

/** API v3 de HeyGen — https://developers.heygen.com */
const API_BASE = (process.env.HEYGEN_API_BASE ?? "https://api.heygen.com").replace(/\/+$/, "");
const POLL_INTERVAL_MS = 5000;
/** Un avatar tarda minutos (más cuanto más largo el guion); el vídeo se puede recuperar después con su id. */
const POLL_TIMEOUT_MS = Number(process.env.HEYGEN_TIMEOUT_MS) || 20 * 60_000;
const FIXTURE_MP4 = path.join(ROOT, "test", "fixtures", "minimal.mp4");

export const HEYGEN_ASPECT_RATIOS = ["16:9", "9:16", "1:1", "4:5", "5:4"] as const;
export const HEYGEN_RESOLUTIONS = ["720p", "1080p", "4k"] as const;
export const HEYGEN_ENGINES = ["avatar_iii", "avatar_iv", "avatar_v"] as const;
export const HEYGEN_SCRIPT_MAX = 20_000;

export type HeygenAspectRatio = typeof HEYGEN_ASPECT_RATIOS[number];
export type HeygenResolution = typeof HEYGEN_RESOLUTIONS[number];
export type HeygenEngine = typeof HEYGEN_ENGINES[number];

export type HeygenAvatar = {
  id: string;
  name: string;
  type: string;
  gender: string | null;
  previewImageUrl: string | null;
  previewVideoUrl: string | null;
  defaultVoiceId: string | null;
  engines: string[];
  orientation: string | null;
};

export type HeygenVoice = {
  id: string;
  name: string;
  language: string | null;
  gender: string | null;
  previewAudioUrl: string | null;
  type: string;
};

export type HeygenPage<T> = { items: T[]; nextToken: string | null };

export type HeygenAvatarVideoInput = {
  script: string;
  avatarId: string;
  voiceId: string;
  aspectRatio?: string;
  resolution?: string;
  speed?: number;
  engine?: string;
  /** Color de fondo en hex (#RRGGBB); sin él, el fondo propio del avatar. */
  backgroundColor?: string;
  title?: string;
};

export type HeygenProgress = (pct: number, status: string) => void;

/** La generación sigue en HeyGen pero se agotó la espera: el vídeo se recupera con `videoId`. */
export class HeygenPendingError extends Error {
  constructor(public videoId: string) {
    super("HeyGen sigue generando el avatar. Puedes recuperarlo en unos minutos sin volver a gastar créditos.");
    this.name = "HeygenPendingError";
  }
}

export function getHeygenKey(): string | null {
  const raw = readConfig().heygenKey?.trim() || process.env.HEYGEN_API_KEY?.trim();
  return raw || null;
}

export function hasHeygen(): boolean {
  return !!getHeygenKey();
}

export function isHeygenMock(): boolean {
  return process.env.HEYGEN_MOCK === "1" || process.env.AI_MOCK === "1";
}

export const HEYGEN_MISSING_KEY = "Falta la API key de HeyGen (⚙ Ajustes → IA, o HEYGEN_API_KEY en .env)";

/** Mensajes claros para los códigos de error de la API v3. */
export function formatHeygenError(status: number, code?: string, message?: string): string {
  if (status === 401 || code === "unauthorized") {
    return "HeyGen rechazó la API key. Revísala en ⚙ Ajustes → IA (se crea en app.heygen.com → API).";
  }
  if (status === 402 || /credit|balance|quota|insufficient/i.test(`${code} ${message}`)) {
    return "Sin saldo suficiente en HeyGen para generar este avatar. Revisa tu plan o recarga créditos de API.";
  }
  if (status === 429 || code === "rate_limit_exceeded") {
    return "HeyGen está limitando las peticiones. Espera un momento y vuelve a intentarlo.";
  }
  if (code === "avatar_not_usable") {
    return "Ese avatar no se puede usar por API (aún se está entrenando o tu plan no lo incluye). Elige otro.";
  }
  if (code === "resource_not_ready") {
    return "El avatar o la voz todavía no están listos en HeyGen. Inténtalo en unos minutos.";
  }
  if (message) return `HeyGen: ${message.length > 240 ? `${message.slice(0, 240)}…` : message}`;
  return `HeyGen devolvió un error (${status})`;
}

async function heygenFetch<T>(pathname: string, init: RequestInit = {}): Promise<T> {
  const apiKey = getHeygenKey();
  if (!apiKey) throw new Error(HEYGEN_MISSING_KEY);
  const res = await fetch(`${API_BASE}${pathname}`, {
    ...init,
    headers: {
      "x-api-key": apiKey,
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  const text = await res.text();
  let json: unknown = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* cuerpo no JSON */ }
  if (!res.ok) {
    const err = (json as { error?: { code?: string; message?: string } | string } | null)?.error;
    const code = typeof err === "object" ? err?.code : undefined;
    const message = typeof err === "object" ? err?.message : typeof err === "string" ? err : undefined;
    throw new Error(formatHeygenError(res.status, code, message));
  }
  return json as T;
}

function query(params: Record<string, string | number | undefined>): string {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : "";
}

type RawLook = {
  id?: string; name?: string; avatar_type?: string; gender?: string | null;
  preview_image_url?: string | null; preview_video_url?: string | null;
  default_voice_id?: string | null; supported_api_engines?: string[] | null;
  preferred_orientation?: string | null; status?: string | null;
};

/** Looks de avatar: su `id` es el `avatar_id` que pide la generación. */
export async function listHeygenAvatars(opts: {
  ownership?: "private" | "public";
  token?: string;
  limit?: number;
} = {}): Promise<HeygenPage<HeygenAvatar>> {
  const data = await heygenFetch<{ data?: RawLook[]; next_token?: string | null }>(
    `/v3/avatars/looks${query({ ownership: opts.ownership, limit: opts.limit ?? 50, token: opts.token })}`,
  );
  const items = (data.data ?? [])
    .filter(l => l.id && (!l.status || l.status === "completed"))
    .map(l => ({
      id: l.id!,
      name: l.name?.trim() || "Avatar sin nombre",
      type: l.avatar_type ?? "avatar",
      gender: l.gender ?? null,
      previewImageUrl: l.preview_image_url ?? null,
      previewVideoUrl: l.preview_video_url ?? null,
      defaultVoiceId: l.default_voice_id ?? null,
      engines: l.supported_api_engines ?? [],
      orientation: l.preferred_orientation ?? null,
    }));
  return { items, nextToken: data.next_token ?? null };
}

type RawVoice = {
  voice_id?: string; name?: string; language?: string | null; gender?: string | null;
  preview_audio_url?: string | null; type?: string | null;
};

export async function listHeygenVoices(opts: {
  type?: "private" | "public";
  language?: string;
  gender?: "male" | "female";
  token?: string;
  limit?: number;
} = {}): Promise<HeygenPage<HeygenVoice>> {
  const data = await heygenFetch<{ data?: RawVoice[]; next_token?: string | null }>(
    `/v3/voices${query({
      type: opts.type ?? "public",
      language: opts.language,
      gender: opts.gender,
      limit: opts.limit ?? 100,
      token: opts.token,
    })}`,
  );
  const items = (data.data ?? [])
    .filter(v => v.voice_id)
    .map(v => ({
      id: v.voice_id!,
      name: v.name?.trim() || "Voz sin nombre",
      language: v.language ?? null,
      gender: v.gender ?? null,
      previewAudioUrl: v.preview_audio_url ?? null,
      type: v.type ?? opts.type ?? "public",
    }));
  return { items, nextToken: data.next_token ?? null };
}

export type HeygenAccount = {
  billingType: string | null;
  remainingBalance: number | null;
  currency: string | null;
};

/** Comprueba la key y devuelve el saldo cuando la cuenta lo expone. */
export async function getHeygenAccount(): Promise<HeygenAccount> {
  const res = await heygenFetch<{ data?: Record<string, unknown> } & Record<string, unknown>>("/v3/users/me");
  const d = (res.data ?? res) as {
    billing_type?: string;
    wallet?: { currency?: string; remaining_balance?: number } | null;
  };
  return {
    billingType: d.billing_type ?? null,
    remainingBalance: typeof d.wallet?.remaining_balance === "number" ? d.wallet.remaining_balance : null,
    currency: d.wallet?.currency ?? null,
  };
}

/** Cuerpo de `POST /v3/videos` (tipo avatar). Lanza con un mensaje para el usuario si falta algo. */
export function buildHeygenVideoBody(input: HeygenAvatarVideoInput): Record<string, unknown> {
  const script = input.script?.trim();
  if (!script) throw new Error("Escribe el guion que dirá el avatar");
  if (script.length > HEYGEN_SCRIPT_MAX) {
    throw new Error(`El guion es demasiado largo (${script.length} caracteres; máximo ${HEYGEN_SCRIPT_MAX}). Divídelo en varios clips.`);
  }
  if (!input.avatarId?.trim()) throw new Error("Elige un avatar");
  if (!input.voiceId?.trim()) throw new Error("Elige una voz");

  const aspect = (HEYGEN_ASPECT_RATIOS as readonly string[]).includes(input.aspectRatio ?? "")
    ? input.aspectRatio
    : "16:9";
  const body: Record<string, unknown> = {
    type: "avatar",
    avatar_id: input.avatarId.trim(),
    script,
    voice_id: input.voiceId.trim(),
    aspect_ratio: aspect,
    title: (input.title?.trim() || script).slice(0, 80),
  };
  if ((HEYGEN_RESOLUTIONS as readonly string[]).includes(input.resolution ?? "")) {
    body.resolution = input.resolution;
  }
  if (typeof input.speed === "number" && Number.isFinite(input.speed) && input.speed !== 1) {
    body.voice_settings = { speed: Math.min(1.5, Math.max(0.5, Math.round(input.speed * 100) / 100)) };
  }
  if ((HEYGEN_ENGINES as readonly string[]).includes(input.engine ?? "")) {
    body.engine = { type: input.engine };
  }
  const color = input.backgroundColor?.trim();
  if (color && /^#[0-9a-f]{6}$/i.test(color)) {
    body.background = { type: "color", value: color };
  }
  return body;
}

export async function submitHeygenAvatarVideo(input: HeygenAvatarVideoInput): Promise<string> {
  const body = buildHeygenVideoBody(input);
  const res = await heygenFetch<{ data?: { video_id?: string } }>("/v3/videos", {
    method: "POST",
    body: JSON.stringify(body),
  });
  const id = res.data?.video_id;
  if (!id) throw new Error("HeyGen no devolvió el id del vídeo");
  return id;
}

function sleep(ms: number): Promise<void> {
  return new Promise(r => setTimeout(r, ms));
}

/** Espera a que el vídeo termine y devuelve su URL de descarga (temporal). */
export async function waitHeygenVideo(videoId: string, onProgress?: HeygenProgress): Promise<string> {
  const started = Date.now();
  const deadline = started + POLL_TIMEOUT_MS;
  let consecutiveErrors = 0;

  while (Date.now() < deadline) {
    await sleep(isHeygenMock() ? 10 : POLL_INTERVAL_MS);
    let data: { status?: string; video_url?: string | null; failure_code?: string | null; failure_message?: string | null };
    try {
      const res = await heygenFetch<{ data?: typeof data }>(`/v3/videos/${encodeURIComponent(videoId)}`);
      data = res.data ?? {};
      consecutiveErrors = 0;
    } catch (err) {
      // Un fallo de red o un 5xx puntual no debe perder un vídeo ya pagado; una key rechazada sí corta.
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("rechazó la API key") || ++consecutiveErrors >= 6) throw err;
      continue;
    }

    if (data.status === "completed" && data.video_url) return data.video_url;
    if (data.status === "failed") {
      throw new Error(formatHeygenError(200, data.failure_code ?? undefined, data.failure_message ?? "la generación falló"));
    }
    // Sin porcentaje real en la API: avance asintótico para que la barra no parezca colgada.
    const elapsed = (Date.now() - started) / 1000;
    const pct = Math.round(12 + 76 * (1 - Math.exp(-elapsed / 120)));
    onProgress?.(Math.min(88, pct), data.status === "pending" ? "queued" : "generating");
  }
  throw new HeygenPendingError(videoId);
}

/** Descarga un vídeo ya generado a los assets del proyecto. */
export async function resumeHeygenVideo(
  videoId: string,
  onProgress?: HeygenProgress,
  projectId?: string,
): Promise<string> {
  const videoUrl = await waitHeygenVideo(videoId, onProgress);
  onProgress?.(92, "downloading");
  const { assetUrl } = await downloadMediaToAssets(videoUrl, "video", "heygen", projectId);
  onProgress?.(100, "done");
  return assetUrl;
}

/**
 * Genera el avatar de punta a punta. `onSubmitted` recibe el id en cuanto HeyGen acepta el
 * trabajo, para poder recuperarlo si la espera se corta. `projectId` explícito evita que una
 * generación de minutos acabe en el proyecto equivocado (T10).
 */
export async function generateHeygenAvatar(
  input: HeygenAvatarVideoInput,
  opts: { onProgress?: HeygenProgress; onSubmitted?: (videoId: string) => void; projectId?: string } = {},
): Promise<{ assetUrl: string; videoId: string }> {
  opts.onProgress?.(5, "queued");
  const videoId = await submitHeygenAvatarVideo(input);
  opts.onSubmitted?.(videoId);
  opts.onProgress?.(10, "queued");
  const assetUrl = await resumeHeygenVideo(videoId, opts.onProgress, opts.projectId);
  return { assetUrl, videoId };
}

// ─── Mock E2E ────────────────────────────────────────────────────────────────

export function mockHeygenAvatars(): HeygenPage<HeygenAvatar> {
  return {
    items: [
      { id: "lk_mock_1", name: "Avatar de prueba", type: "digital_twin", gender: "female", previewImageUrl: null, previewVideoUrl: null, defaultVoiceId: "voice_mock_es", engines: ["avatar_iv"], orientation: "landscape" },
      { id: "lk_mock_2", name: "Presentador", type: "studio_avatar", gender: "male", previewImageUrl: null, previewVideoUrl: null, defaultVoiceId: null, engines: ["avatar_iii", "avatar_iv"], orientation: "portrait" },
    ],
    nextToken: null,
  };
}

export function mockHeygenVoices(): HeygenPage<HeygenVoice> {
  return {
    items: [
      { id: "voice_mock_es", name: "Lucía", language: "Spanish", gender: "female", previewAudioUrl: null, type: "public" },
      { id: "voice_mock_en", name: "Sara", language: "English", gender: "female", previewAudioUrl: null, type: "public" },
    ],
    nextToken: null,
  };
}

export async function mockHeygenVideo(
  onProgress?: HeygenProgress,
  projectId?: string,
): Promise<{ assetUrl: string; videoId: string }> {
  onProgress?.(20, "queued");
  await sleep(250);
  onProgress?.(60, "generating");
  await sleep(250);
  onProgress?.(92, "downloading");
  if (!fs.existsSync(FIXTURE_MP4)) throw new Error("Fixture minimal.mp4 no encontrado para mock HeyGen");
  const buf = await fsp.readFile(FIXTURE_MP4);
  const filename = `heygen_mock_${Date.now()}.mp4`;
  const dir = (projectId && resolveProjectAssetDir(projectId, "video")) || getActiveAssetDirs().video;
  await fsp.mkdir(dir, { recursive: true });
  await fsp.writeFile(path.join(dir, filename), buf);
  onProgress?.(100, "done");
  return { assetUrl: assetUrlFor("video", filename, projectId), videoId: "v_mock" };
}
