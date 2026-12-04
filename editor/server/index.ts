import { detectClaudeCli } from "./claudeCliService.js";
import { inspectTimeline } from "../src/registry/qualityChecks.js";
import { reviewRender, renderStills, pickFocusFrames, spreadFrames } from "./qualityService.js";
import { PROJECT_OPS, runProjectOps, lintProject, projectState, stillsInput, RevisionConflictError, OpError, type ProjectOp } from "./projectOpsService.js";
import { captionProject, removeProjectSilences } from "./projectMediaOps.js";
import { ensureSfx, listSfx, sfxDir } from "./sfxService.js";
import { detectBeats } from "./beatService.js";
import { claudeToolDefinitions } from "../src/editor/actions/timelineTools.js";
import { FPS } from "../src/editor/utils/constants.js";
import { findMissingMedia, formatMissingMediaError, resolveLocalMediaPath } from "./mediaCheck.js";
import { withAiRun, aiQueueStatus } from "./aiExecution.js";
import express from "express";
import cors from "cors";
import { llmRequestContext } from "./llmRequestContext.js";
import { detectCodexCli } from "./codexCliService.js";
import multer from "multer";
import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import dotenv from "dotenv";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { enableTailwind } from "@remotion/tailwind-v4";
import {
  DIRS,
  USER_DATA_DIR,
  ensureUserDataDir,
  getConfigFile,
  isFirstRun,
  readConfig,
  writeConfig,
} from "./userDataService.js";
import {
  listAllElementPacks,
  saveUserElementPack,
  deleteUserElementPack,
  importUserElementPacks,
  getElementsSchema,
} from "./elementPackService.js";
import { generateTimelineBlocks, generateElementPacks, generateProjectProposal, refineElementPack } from "./aiGenerateService.js";
import { renderProjectBatch } from "./renderBatchService.js";
import { prepareClipsForRender } from "./videoSpeedService.js";
import { prepareClipsForExport } from "../src/compositions/normalizeClipsForRender.js";
import { httpStatusForAiError } from "./aiErrors.js";
import { generateMontarProyecto, planificarMontaje, analyzeReferenciasStyle, type MontarPlanResult } from "./montarProyectoService.js";
import { runAutopilot, runAutopilotLite } from "./autopilotService.js";
import { analyzeProjectForSuggestions, planAgentActions, deduceProjectContext } from "./directorService.js";
import { agentStep, ToolsUnsupportedError, type AgentStepMsg } from "./agentService.js";
import { getAiTextProvider, generateText, testProvider, getAiProviderStatus } from "./aiProvider.js";
import { getAiModelsStatus, isTextProviderReady } from "./aiModels.js";
import { getProviderCreds, isAiTextProvider, maskKey } from "./llmConfig.js";
import { getAiLog } from "./aiLog.js";
import { parseLlmJson } from "../src/registry/aiPrompts.js";
import { hasHiggsfield, higgsfieldImg2Video, higgsfieldText2Image, formatHiggsfieldError, isHiggsfieldMock, mockHiggsfieldImage, mockHiggsfieldVideo } from "./higgsfieldService.js";
import { runImg2Video, resolveImg2VideoProvider, missingImg2VideoKeyMessage } from "./mediaGenerateService.js";
import {
  HEYGEN_MISSING_KEY, HeygenPendingError, generateHeygenAvatar, getHeygenAccount, hasHeygen, isHeygenMock,
  listHeygenAvatars, listHeygenVoices, mockHeygenAvatars, mockHeygenVideo, mockHeygenVoices, resumeHeygenVideo,
} from "./heygenService.js";
import { initSse } from "./mediaAssetService.js";
import { importFromUrl, ImportUrlError, type ImportType } from "./urlImportService.js";
import {
  isMinimaxMock,
  mockMinimaxVideo,
  pollMinimaxVideoTask,
  saveVideoBuffer,
  submitMinimaxImg2Video,
  submitMinimaxText2Video,
  getMinimaxConfig,
  getMinimaxQuotaInfo,
} from "./minimaxService.js";
import { getWhisperStatus, transcribeLocal, warmupWhisper } from "./transcribeService.js";
import { HOST, PORT, REMOTION_ENTRY, ROOT, SERVER_URL, UPLOADS_DIR } from "./config.js";
import { setBrandContext } from "../src/registry/aiPrompts.js";
import { brandForRender, brandPromptContext, BRAND_ASSETS_DIR, saveBrandLogo } from "./brandService.js";
import { getFfmpegStatus, resolveFfmpegPath, spawnFfmpeg, detectSilences, measureLoudness, cleanupPartialRender } from "./ffmpegUtils.js";
import { getAppVersion } from "./versionService.js";
import { checkForUpdates, runAppUpdate } from "./updateCheckService.js";
import {
  assetUrlFor,
  createProject,
  deleteProjectById,
  findRecoveryAutosave,
  getActiveAssetDirs,
  getActiveProject,
  getActiveRenderDir,
  listProjects,
  needsWorkspaceSetup,
  openProjectFolder,
  pickFolderNative,
  readProject,
  readProjectRevision,
  renderUrlFor,
  resolveProjectAssetDir,
  resolveProjectRenderDir,
  setActiveProject,
  setWorkspaceDir,
  writeProject,
  writeAutosave,
  WORKSPACE_DIR,
  type ProjectSaveBody,
  type ChatPayload,
} from "./workspaceService.js";

function parseProjectSaveBody(body: Record<string, unknown>): ProjectSaveBody | null {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const clips = body.clips;
  if (!name || !Array.isArray(clips)) return null;
  return {
    name,
    clips,
    customElements: Array.isArray(body.customElements) ? body.customElements : undefined,
    trackNames: body.trackNames && typeof body.trackNames === "object"
      ? body.trackNames as Record<string, string>
      : undefined,
    trackState: body.trackState && typeof body.trackState === "object"
      ? body.trackState as ProjectSaveBody["trackState"]
      : undefined,
    bookmarks: Array.isArray(body.bookmarks)
      ? body.bookmarks as ProjectSaveBody["bookmarks"]
      : undefined,
    renderPresetId: typeof body.renderPresetId === "string" ? body.renderPresetId : undefined,
    scenes: Array.isArray(body.scenes)
      ? body.scenes as ProjectSaveBody["scenes"]
      : undefined,
    activeSceneId: typeof body.activeSceneId === "string" ? body.activeSceneId : undefined,
    skills: Array.isArray(body.skills) ? body.skills as ProjectSaveBody["skills"] : undefined,
    aiContext: typeof body.aiContext === "string" ? body.aiContext : undefined,
    chat: body.chat && typeof body.chat === "object" && Array.isArray((body.chat as ChatPayload).entries)
      ? body.chat as ProjectSaveBody["chat"]
      : undefined,
    motionStyle: body.motionStyle && typeof body.motionStyle === "object" && typeof (body.motionStyle as { preset?: unknown }).preset === "string"
      ? { preset: (body.motionStyle as { preset: string }).preset }
      : undefined,
  };
}

/**
 * Rechaza al guardar solo lo que dejaría un project.json imposible de abrir.
 * El contrato de props por tipo se revisa en el lint, no aquí: un guardado
 * nunca debe fallar por un clip a medio editar o por props de versiones antiguas.
 */
function brokenClipReason(clips: unknown[]): string | null {
  for (const [i, c] of clips.entries()) {
    const clip = c as Record<string, unknown> | null;
    if (!clip || typeof clip !== "object" || typeof clip.id !== "string" || typeof clip.type !== "string"
      || !Number.isFinite(clip.startFrame) || !Number.isFinite(clip.durationFrames)
      || !clip.props || typeof clip.props !== "object" || Array.isArray(clip.props)) {
      return `clip ${i + 1}${typeof clip?.id === "string" ? ` (${clip.id})` : ""}`;
    }
  }
  return null;
}

function brokenProjectReason(body: ProjectSaveBody): string | null {
  const top = brokenClipReason(body.clips);
  if (top) return top;
  for (const scene of body.scenes ?? []) {
    if (!scene || typeof scene.id !== "string" || !Array.isArray(scene.clips)) return "escena sin id o sin clips";
    const reason = brokenClipReason(scene.clips);
    if (reason) return `${reason} de la escena «${scene.name}»`;
  }
  return null;
}

dotenv.config();

const app = express();

app.use(cors({ origin: [/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/] }));
app.use("/api", (req, res, next) => {
  const controller = new AbortController();
  const abort = () => controller.abort();
  req.once("aborted", abort);
  res.once("close", () => { if (!res.writableEnded) abort(); req.off("aborted", abort); });
  llmRequestContext.run(controller.signal, next);
});
app.use(express.json({ limit: "20mb" }));

// Crear carpeta de uploads temp (transcripción efímera — no en user data dir)
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Inicializar directorio de datos del usuario (~/AIEditor por defecto)
ensureUserDataDir();

// Servir archivos estáticos (legacy workspace + uploads temp)
app.use("/uploads", express.static(UPLOADS_DIR));
app.use("/brand-assets", (_req, _res, next) => { fs.mkdirSync(BRAND_ASSETS_DIR(), { recursive: true }); next(); }, (req, res, next) => express.static(BRAND_ASSETS_DIR())(req, res, next));

// Marca del usuario disponible para los prompts IA en cada petición
app.use((_req, _res, next) => {
  setBrandContext(brandPromptContext());
  next();
});
app.use("/renders", express.static(DIRS.renders));
app.use("/user-assets/videos", express.static(DIRS.videos));
app.use("/user-assets/images", express.static(DIRS.images));
app.use("/user-assets/audio", express.static(DIRS.audio));
// Efectos de sonido del editor (generados con ffmpeg la primera vez).
app.use("/user-assets/sfx", (req, res, next) => express.static(sfxDir())(req, res, next));
ensureSfx();

app.get("/api/cache/speed/:filename", (req, res) => {
  const cacheDir = path.join(DIRS.workspace, "cache", "speed");
  const safe = path.basename(req.params.filename);
  const filePath = path.join(cacheDir, safe);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Archivo no encontrado" });
  res.sendFile(filePath);
});

async function inputPropsForRender(inputProps: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (!Array.isArray(inputProps.clips)) return inputProps;
  const errors = inspectTimeline(inputProps.clips).filter(i => i.level === "error");
  if (errors.length) throw new Error(errors.map(i => `${i.clipId}: ${i.message}`).join(" "));
  // Preflight T11: un clip puede apuntar a un archivo local que ya no existe (movido,
  // borrado a mano). inspectTimeline solo comprueba que el campo no esté vacío, no que
  // el archivo exista — sin esto el render fallaba a mitad (o peor, terminaba "bien"
  // con huecos negros/silencio) en vez de avisar ANTES de gastar minutos renderizando.
  const missing = findMissingMedia(inputProps.clips as import("../src/compositions/DynamicSequence.js").Clip[]);
  if (missing.length) throw new Error(formatMissingMediaError(missing));
  const mediaBase = SERVER_URL;
  const prepared = prepareClipsForExport(inputProps.clips as import("../src/compositions/DynamicSequence.js").Clip[], mediaBase);
  const clips = await prepareClipsForRender(prepared);
  return { ...inputProps, clips, brand: brandForRender(mediaBase) };
}

app.get("/project-assets/:projectId/:type/:filename", (req, res) => {
  const dir = resolveProjectAssetDir(req.params.projectId, req.params.type);
  if (!dir) return res.status(404).json({ error: "Proyecto no encontrado" });
  const safe = path.basename(req.params.filename);
  const filePath = path.join(dir, safe);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Archivo no encontrado" });
  res.sendFile(filePath);
});

app.get("/project-renders/:projectId/:filename", (req, res) => {
  const dir = resolveProjectRenderDir(req.params.projectId);
  if (!dir) return res.status(404).json({ error: "Proyecto no encontrado" });
  const safe = path.basename(req.params.filename);
  const filePath = path.join(dir, safe);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Archivo no encontrado" });
  res.sendFile(filePath);
});

function resolveAssetFile(type: "video" | "image" | "audio", filename: string, projectId?: string): string | null {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const pid = projectId ?? getActiveProject().id ?? undefined;
  if (pid) {
    const projectDir = resolveProjectAssetDir(pid, type);
    if (projectDir) {
      const projectPath = path.join(projectDir, safe);
      if (fs.existsSync(projectPath)) return projectPath;
    }
  }
  const globalDirs = { video: DIRS.videos, image: DIRS.images, audio: DIRS.audio };
  const globalPath = path.join(globalDirs[type], safe);
  if (fs.existsSync(globalPath)) return globalPath;
  return null;
}

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB
const upload = multer({ dest: UPLOADS_DIR, preservePath: false, limits: { fileSize: MAX_UPLOAD_BYTES } });

/** Resuelve `name` dentro de `dir` rechazando cualquier intento de salir de la carpeta. */
function safeJoin(dir: string, name: string): string | null {
  const base = path.basename(name);
  if (!base || base === "." || base === ".." || base !== name.replace(/^[/\\]+/, "")) return null;
  const resolved = path.resolve(dir, base);
  const root = path.resolve(dir);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

// ─── Bundle cache ────────────────────────────────────────────────────────────
let cachedBundleUrl: string | null = null;
let isBundling = false;
let bundlePromise: Promise<string> | null = null;

async function getBundle(): Promise<string> {
  if (cachedBundleUrl) return cachedBundleUrl;
  if (bundlePromise) return bundlePromise;

  isBundling = true;
  bundlePromise = (async () => {
    console.log("📦 Bundling composiciones Remotion (solo la primera vez, ~30s)...");
    try {
      const url = await bundle({
        entryPoint: REMOTION_ENTRY,
        webpackOverride: enableTailwind,
      });
      cachedBundleUrl = url;
      console.log("✅ Bundle listo:", url);
      return url;
    } catch (err) {
      // No cachear el fallo: el siguiente render vuelve a intentarlo.
      bundlePromise = null;
      console.error("❌ Error al generar el bundle Remotion:", err instanceof Error ? err.message : err);
      throw err;
    } finally {
      isBundling = false;
    }
  })();

  return bundlePromise;
}

function clearBundleCache(): void {
  cachedBundleUrl = null;
  bundlePromise = null;
  isBundling = false;
}

// Pre-bundle al arrancar en background para que el primer render sea rápido
getBundle().catch(() => {});

// ─── Limpieza periódica de uploads ───────────────────────────────────────────
async function limpiarUploadsViejos() {
  const MAX_AGE = 24 * 60 * 60 * 1000;
  const dir = UPLOADS_DIR;
  if (!fs.existsSync(dir)) return;
  const files = await fs.promises.readdir(dir);
  await Promise.all(
    files.map(async (f) => {
      const filePath = path.join(dir, f);
      const stat = await fs.promises.stat(filePath);
      if (Date.now() - stat.mtimeMs > MAX_AGE) {
        await fs.promises.unlink(filePath);
        console.log("[limpieza] borrado:", f);
      }
    })
  );
}

limpiarUploadsViejos().catch(() => {});
setInterval(limpiarUploadsViejos, 60 * 60 * 1000);

// ─── GET /api/config ─────────────────────────────────────────────────────────
app.get("/api/config", (_req, res) => {
  const cfg = readConfig();
  const mask = maskKey;
  const status = getAiProviderStatus();
  const custom = getProviderCreds("custom");
  const models = getAiModelsStatus();
  res.json({
    hasAnthropic: status.hasClaude,
    hasOpenAI:    status.hasOpenAI,
    hasMinimax:   status.hasMinimax,
    hasCustom:    status.hasCustom,
    /** true si el proveedor de texto predeterminado tiene credenciales */
    textProviderReady: status.ready,
    hasHiggsfield: hasHiggsfield(),
    hasHeygen: hasHeygen(),
    anthropicKeyMask: mask(cfg.anthropicKey),
    openaiKeyMask:    mask(cfg.openaiKey),
    minimaxKeyMask:   mask(cfg.minimaxKey),
    higgsfieldMask:   mask(cfg.higgsfieldCredentials),
    heygenKeyMask:    mask(cfg.heygenKey),
    llm: {
      claude:  { baseUrl: cfg.llm?.claude?.baseUrl ?? "" },
      openai:  { baseUrl: cfg.llm?.openai?.baseUrl ?? "" },
      minimax: { baseUrl: cfg.llm?.minimax?.baseUrl ?? "" },
      custom:  { name: cfg.llm?.custom?.name ?? "", baseUrl: cfg.llm?.custom?.baseUrl ?? "", apiKeyMask: mask(cfg.llm?.custom?.apiKey), resolvedBaseUrl: custom.baseUrl },
    },
    providers:        models.providers,
    aiTextProvider:   getAiTextProvider(),
    aiModels:         models.active,
    aiModelLabels:    models.labels,
    brand:        cfg.brand ?? {},
    preferences:  cfg.preferences ?? {},
    userDataDir:  USER_DATA_DIR,
    workspaceDir: WORKSPACE_DIR,
    configFile:   getConfigFile(),
    whisper:      getWhisperStatus(),
    ffmpeg:       getFfmpegStatus(),
  });
});

// ─── GET /api/ai/models — catálogo y modelos activos ─────────────────────────
app.get("/api/ai/models", async (_req, res) => {
  await detectCodexCli();
  res.json(getAiModelsStatus());
});

// ─── GET /api/ai/log — últimas llamadas IA (debug) ───────────────────────────
app.get("/api/ai/log", (_req, res) => {
  res.json({ calls: getAiLog(), queue: aiQueueStatus() });
});

// ─── POST /api/director — sugerencias proactivas del "Director IA" ────────────
app.post("/api/director", async (req, res) => {
  const { projectState, transcript, tools, aiContext } = req.body as {
    projectState?: import("./directorService.js").ProjectStateInput;
    transcript?: string;
    tools?: import("./directorService.js").DirectorTool[];
    aiContext?: string;
  };
  if (!projectState?.clips?.length) {
    return res.status(400).json({ error: "El proyecto no tiene clips que analizar" });
  }
  if (!Array.isArray(tools) || tools.length === 0) {
    return res.status(400).json({ error: "Faltan las herramientas del editor" });
  }
  try {
    const suggestions = await analyzeProjectForSuggestions({ projectState, transcript, tools, aiContext });
    res.json({ suggestions });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error del director IA";
    console.error("[director]", message);
    res.status(httpStatusForAiError(err)).json({ error: message });
  }
});

// ─── POST /api/project-context — deducir la memoria/contexto del proyecto ─────
app.post("/api/project-context", async (req, res) => {
  const { transcript, projectSummary, current } = req.body as {
    transcript?: string; projectSummary?: string; current?: string;
  };
  try {
    const context = await deduceProjectContext({ transcript, projectSummary, current });
    res.json({ context });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al deducir el contexto";
    console.error("[project-context]", message);
    res.status(httpStatusForAiError(err)).json({ error: message });
  }
});

// ─── POST /api/agent-plan — agente conversacional (provider-agnóstico) ────────
app.post("/api/agent-plan", async (req, res) => {
  const { instruction, projectState, transcript, tools, conversation, aiContext, selectedClipId } = req.body as {
    instruction?: string;
    projectState?: import("./directorService.js").ProjectStateInput;
    transcript?: string;
    tools?: import("./directorService.js").DirectorTool[];
    conversation?: { role: "user" | "assistant"; content: string }[];
    selectedClipId?: string;
    aiContext?: string;
  };
  if (!instruction?.trim()) {
    return res.status(400).json({ error: "Escribe una instrucción" });
  }
  if (!projectState || !Array.isArray(tools) || tools.length === 0) {
    return res.status(400).json({ error: "Falta el estado del proyecto o las herramientas" });
  }
  try {
    const plan = await withAiRun(req.body.runId, "chat", () => planAgentActions({
      instruction: instruction.trim(),
      projectState,
      transcript,
      tools,
      conversation: Array.isArray(conversation) ? conversation : undefined,
      selectedClipId,
      aiContext,
    }));
    res.json(plan);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error del agente";
    console.error("[agent-plan]", message);
    res.status(httpStatusForAiError(err)).json({ error: message });
  }
});

// ─── POST /api/agent-step — un paso del agente con tool-use nativo (SSE) ──────
// El bucle vive en el cliente: ejecuta las toolCalls sobre su copia del timeline
// y llama otra vez con los tool_result. Eventos: {token}, {done,text,toolCalls},
// {error,code?}. code="TOOLS_UNSUPPORTED" → el cliente usa /api/agent-plan.
app.post("/api/agent-step", async (req, res) => {
  const { messages, tools, projectState, transcript, aiContext, selectedClipId } = req.body as {
    messages?: AgentStepMsg[];
    tools?: import("./directorService.js").DirectorTool[];
    projectState?: import("./directorService.js").ProjectStateInput;
    transcript?: string;
    aiContext?: string;
    selectedClipId?: string;
  };
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "Faltan los mensajes" });
  }
  if (!projectState || !Array.isArray(tools) || tools.length === 0) {
    return res.status(400).json({ error: "Falta el estado del proyecto o las herramientas" });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  const send = (data: Record<string, unknown>) => res.write(`data: ${JSON.stringify(data)}\n\n`);

  try {
    const result = await withAiRun(req.body.runId, "chat", () => agentStep({
      messages,
      tools,
      projectState,
      transcript,
      aiContext,
      selectedClipId,
      onToken: t => send({ token: t }),
    }));
    send({ done: true, ...result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error del agente";
    if (!(err instanceof ToolsUnsupportedError)) console.error("[agent-step]", message);
    send({ error: message, ...(err instanceof ToolsUnsupportedError ? { code: err.code } : {}) });
  } finally {
    res.end();
  }
});

app.post("/api/ai/codex/status", async (_req, res) => {
  res.json(await detectCodexCli(true));
});

app.post("/api/ai/claude-code/status", async (_req, res) => { res.json(await detectClaudeCli(true)); });

// ─── POST /api/config ────────────────────────────────────────────────────────
// ─── POST /api/brand/logo — sube el logo de marca a {workspace}/brand/ ────────
app.post("/api/brand/logo", upload.single("file"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "Falta el archivo (campo 'file')" });
  try {
    const url = await saveBrandLogo(req.file.path, req.file.originalname);
    writeConfig({ brand: { logo: url } });
    res.json({ ok: true, url });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : "No se pudo guardar el logo" });
  }
});

app.post("/api/ai/test", async (req, res) => {
  const { provider, apiKey, baseUrl, model, name } = req.body as {
    provider?: unknown; apiKey?: string; baseUrl?: string; model?: string; name?: string;
  };
  if (!isAiTextProvider(provider)) {
    return res.status(400).json({ ok: false, error: "Proveedor inválido (claude | claude-code | codex | openai | minimax | custom)" });
  }
  try {
    const result = await testProvider(provider, { apiKey, baseUrl, model, name });
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al probar el proveedor";
    res.status(httpStatusForAiError(err)).json({ ok: false, error: message });
  }
});

app.post("/api/config", (req, res) => {
  const { anthropicKey, openaiKey, minimaxKey, higgsfieldCredentials, heygenKey, llm, brand, preferences } = req.body as {
    anthropicKey?: string;
    openaiKey?: string;
    minimaxKey?: string;
    higgsfieldCredentials?: string;
    heygenKey?: string;
    llm?: import("./userDataService.js").LlmProviderSettings;
    brand?: Record<string, string>;
    preferences?: Record<string, unknown>;
  };
  const updated = writeConfig({ anthropicKey, openaiKey, minimaxKey, higgsfieldCredentials, heygenKey, llm, brand, preferences });
  res.json({
    ok: true,
    hasMinimax: !!updated.minimaxKey,
    hasHiggsfield: !!updated.higgsfieldCredentials,
    hasHeygen: hasHeygen(),
    aiTextProvider: getAiTextProvider(),
    textProviderReady: isTextProviderReady(),
  });
});

// ─── GET /api/version ────────────────────────────────────────────────────────
app.get("/api/version", (_req, res) => {
  res.json(getAppVersion());
});

// ─── GET /api/update-check ───────────────────────────────────────────────────
app.get("/api/update-check", async (_req, res) => {
  try {
    res.json(await checkForUpdates());
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al comprobar actualizaciones";
    res.status(500).json({ error: message, checkOk: false, updateAvailable: false });
  }
});

// ─── POST /api/update-stream ─────────────────────────────────────────────────
app.post("/api/update-stream", async (_req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();

  const send = (data: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await runAppUpdate(step => send({ step: step.step, message: step.message }));
    if (result.ok) {
      send({ done: true, newCommit: result.newCommit, npmInstalled: result.npmInstalled, alreadyUpToDate: result.alreadyUpToDate ?? false });
    } else {
      send({ error: result.error ?? "Error al actualizar" });
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al actualizar";
    send({ error: message });
  } finally {
    res.end();
  }
});

// ─── GET /api/status ─────────────────────────────────────────────────────────
app.get("/api/status", async (_req, res) => {
  const { id: projectId, dir: projectDir } = getActiveProject();
  const assetDirs = getActiveAssetDirs();
  const renderDir = getActiveRenderDir();
  const minimaxKey = getProviderCreds("minimax").apiKey;
  const minimaxQuota = minimaxKey && !isMinimaxMock()
    ? await getMinimaxQuotaInfo(minimaxKey)
    : null;
  const providerStatus = getAiProviderStatus();
  const custom = getProviderCreds("custom");
  res.json({
    anthropic:   providerStatus.hasClaude,
    claudeCode:  getProviderCreds("claude-code").configured,
    codex: getProviderCreds("codex").configured,
    openai:      providerStatus.hasOpenAI,
    minimax:     providerStatus.hasMinimax,
    custom:      providerStatus.hasCustom,
    customName:  custom.name,
    textProviderReady: providerStatus.ready,
    higgsfield:  hasHiggsfield(),
    heygen:      hasHeygen(),
    aiTextProvider: getAiTextProvider(),
    whisper:     getWhisperStatus(),
    ffmpeg:      getFfmpegStatus(),
    bundleListo: !!cachedBundleUrl,
    bundling:    isBundling,
    firstRun:         isFirstRun(),
    userDataDir:      USER_DATA_DIR,
    workspaceDir:     WORKSPACE_DIR,
    needsWorkspace:   needsWorkspaceSetup(),
    apiVersion:       2,
    aiMock:           process.env.AI_MOCK === "1",
    higgsfieldMock:   isHiggsfieldMock(),
    heygenMock:       isHeygenMock(),
    minimaxMock:      process.env.MINIMAX_MOCK === "1",
    minimaxModel:     getMinimaxConfig().text2videoModel,
    minimaxQuota,
    aiModels:         getAiModelsStatus().labels,
    storage: {
      scope: projectId ? "project" : "workspace",
      projectId: projectId ?? null,
      projectDir: projectDir ?? null,
      assets: assetDirs,
      renders: renderDir,
    },
  });
});

// ─── POST /api/render/clear-bundle-cache ─────────────────────────────────────
app.post("/api/render/clear-bundle-cache", (_req, res) => {
  clearBundleCache();
  void getBundle().catch(() => {});
  res.json({ ok: true, message: "Bundle invalidado; se regenerará en el próximo export" });
});

// ─── POST /api/transcribe ────────────────────────────────────────────────────
// Delegado en mediaCheck.ts (T11): misma resolución de URL local→ruta en disco
// que usa el preflight de exportación, una sola definición para todo el servidor.
function resolveMediaPathFromUrl(videoUrl: string): string | null {
  return resolveLocalMediaPath(videoUrl);
}

app.post("/api/transcribe-url", async (req, res) => {
  const { videoUrl } = req.body as { videoUrl?: string };
  if (!videoUrl?.trim()) return res.status(400).json({ error: "Falta videoUrl" });

  const filePath = resolveMediaPathFromUrl(videoUrl.trim());
  if (!filePath) {
    return res.status(404).json({ error: "No se encontró el vídeo en el servidor. Vuelve a subirlo." });
  }

  try {
    const transcription = await transcribeLocal(filePath);
    const basename = path.basename(filePath);
    const serverVideoUrl = filePath.includes(`${path.sep}uploads${path.sep}`)
      ? `http://localhost:${PORT}/uploads/${basename}`
      : `/user-assets/videos/${encodeURIComponent(basename)}`;

    res.json({
      texto: transcription.texto,
      duracion: transcription.duracion,
      segmentos: transcription.segmentos,
      palabras: transcription.palabras,
      silencios: transcription.silencios,
      recorte: transcription.recorte,
      serverVideoUrl,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al transcribir";
    console.error("[transcribe-url]", message);
    res.status(500).json({ error: message });
  }
});

// ─── POST /api/detect-silences — silencios de audio con ffmpeg (Fase 5) ──────
app.post("/api/detect-silences", async (req, res) => {
  const { videoUrl, noiseDb, minSilenceSec } = req.body as {
    videoUrl?: string;
    noiseDb?: number;
    minSilenceSec?: number;
  };
  if (!videoUrl?.trim()) return res.status(400).json({ error: "Falta videoUrl" });

  const filePath = resolveMediaPathFromUrl(videoUrl.trim());
  if (!filePath) {
    return res.status(404).json({ error: "No se encontró el vídeo en el servidor" });
  }
  try {
    const silences = await detectSilences(filePath, {
      noiseDb: typeof noiseDb === "number" ? noiseDb : undefined,
      minSilenceSec: typeof minSilenceSec === "number" ? minSilenceSec : undefined,
    });
    res.json({ silences });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al detectar silencios";
    console.error("[detect-silences]", message);
    res.status(500).json({ error: message });
  }
});

// ─── POST /api/normalize-volume — mide LUFS con ffmpeg y devuelve la ganancia
// necesaria (T09); NO re-codifica el archivo — el cliente aplica gainFactor al
// `volume` del clip, mismo patrón que /api/detect-silences.
app.post("/api/normalize-volume", async (req, res) => {
  const { videoUrl, targetLufs } = req.body as { videoUrl?: string; targetLufs?: number };
  if (!videoUrl?.trim()) return res.status(400).json({ error: "Falta videoUrl" });

  const filePath = resolveMediaPathFromUrl(videoUrl.trim());
  if (!filePath) {
    return res.status(404).json({ error: "No se encontró el archivo en el servidor" });
  }
  try {
    const result = await measureLoudness(filePath, typeof targetLufs === "number" ? targetLufs : undefined);
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al medir el volumen";
    console.error("[normalize-volume]", message);
    res.status(500).json({ error: message });
  }
});

app.post("/api/transcribe", upload.single("video"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No se recibió archivo" });

  const filePath = req.file.path;
  const fileId = path.basename(filePath);
  // NO borramos el archivo — lo reutilizamos para el render
  const serverVideoUrl = `http://localhost:${PORT}/uploads/${fileId}`;

  try {
    const transcription = await transcribeLocal(filePath);

    res.json({
      texto: transcription.texto,
      duracion: transcription.duracion,
      segmentos: transcription.segmentos,
      palabras: transcription.palabras,
      silencios: transcription.silencios,
      recorte: transcription.recorte,
      serverVideoUrl,
    });
  } catch (err: unknown) {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    const message = err instanceof Error ? err.message : "Error al transcribir";
    console.error("[transcribe]", message);
    res.status(500).json({ error: message });
  }
});

// ─── POST /api/generar-bloques — bloques editables para la timeline ───────────
app.post("/api/generar-bloques", async (req, res) => {
  const { transcripcion, brief, duracionSeg, referencias, bookmarks, sceneContext, formato, timelineResumen } = req.body as {
    transcripcion?: string;
    brief?: string;
    duracionSeg?: number;
    referencias?: { url: string; type: "video" | "image" | "audio"; name: string; prompt: string }[];
    bookmarks?: { frame: number; label?: string }[];
    sceneContext?: { activeName: string; scenes: { name: string; durationSec: number; clipCount: number }[] };
    formato?: { width?: number; height?: number };
    timelineResumen?: string;
  };
  if (!transcripcion?.trim() && !brief?.trim()) {
    return res.status(400).json({ error: "Indica transcripción o un brief" });
  }

  try {
    const estiloVisual = referencias?.length
      ? await analyzeReferenciasStyle(referencias, (t, f) => resolveAssetFile(t, f))
      : "";
    const bloques = await generateTimelineBlocks({
      transcripcion,
      brief,
      duracionSeg: duracionSeg ?? (transcripcion ? 120 : 60),
      estiloVisual,
      bookmarks: Array.isArray(bookmarks)
        ? bookmarks.filter(b => b && typeof b.frame === "number")
        : undefined,
      sceneContext: sceneContext?.activeName && Array.isArray(sceneContext.scenes)
        ? sceneContext
        : undefined,
      formato: Number(formato?.width) > 0 && Number(formato?.height) > 0
        ? { width: Number(formato!.width), height: Number(formato!.height) }
        : undefined,
      timelineResumen: typeof timelineResumen === "string" ? timelineResumen : undefined,
    });
    res.json({ bloques, estiloVisual: estiloVisual || undefined });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al generar bloques";
    console.error("[generar-bloques]", message);
    res.status(httpStatusForAiError(err)).json({ error: message });
  }
});

// ─── POST /api/generar-elemento — Element Pack(s) para biblioteca ─────────────
app.post("/api/generar-elemento", async (req, res) => {
  const { brief, count, referencias, formato } = req.body as {
    brief?: string;
    count?: number;
    referencias?: { url: string; type: "video" | "image" | "audio"; name: string; prompt: string }[];
    formato?: { width?: number; height?: number };
  };
  if (!brief?.trim()) {
    return res.status(400).json({ error: "Indica qué elemento quieres crear" });
  }

  try {
    const estiloVisual = referencias?.length
      ? await analyzeReferenciasStyle(referencias, (t, f) => resolveAssetFile(t, f))
      : "";
    const elementos = await generateElementPacks({
      brief: brief.trim(),
      count: count ?? 1,
      estiloVisual,
      formato: Number(formato?.width) > 0 && Number(formato?.height) > 0
        ? { width: Number(formato!.width), height: Number(formato!.height) }
        : undefined,
    });
    res.json({ elementos });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al generar elemento";
    console.error("[generar-elemento]", message);
    res.status(httpStatusForAiError(err)).json({ error: message });
  }
});

// ─── POST /api/refinar-elemento — refinar preset existente con IA ─────────────
app.post("/api/refinar-elemento", async (req, res) => {
  const { brief, elemento, referencias } = req.body as {
    brief?: string;
    elemento?: {
      id?: string;
      name?: string;
      icon?: string;
      clipType?: string;
      props?: Record<string, unknown>;
      transform?: Record<string, unknown>;
      durationSec?: number;
      description?: string;
      createdAt?: number;
    };
    referencias?: { url: string; type: "video" | "image" | "audio"; name: string; prompt: string }[];
  };
  if (!brief?.trim()) {
    return res.status(400).json({ error: "Indica qué quieres cambiar" });
  }
  if (!elemento?.clipType) {
    return res.status(400).json({ error: "Falta el elemento base" });
  }

  try {
    const estiloVisual = referencias?.length
      ? await analyzeReferenciasStyle(referencias, (t, f) => resolveAssetFile(t, f))
      : "";
    const refinado = await refineElementPack({
      brief: brief.trim(),
      base: elemento,
      estiloVisual,
    });
    res.json({ elemento: refinado });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al refinar elemento";
    console.error("[refinar-elemento]", message);
    res.status(httpStatusForAiError(err)).json({ error: message });
  }
});

// ─── POST /api/generar-proyecto — edición completa del vídeo ─────────────────
app.post("/api/generar-proyecto", async (req, res) => {
  const {
    transcripcion,
    segmentos,
    duracionSeg,
    plantilla,
    opciones,
  } = req.body as {
    transcripcion?: string;
    segmentos?: { inicio: number; fin: number; texto: string }[];
    duracionSeg?: number;
    plantilla?: "leccion" | "pildora" | "testimonio";
    opciones?: {
      intro?: boolean;
      outro?: boolean;
      captions?: "none" | "lowerthird" | "overlay";
      bloques?: boolean;
      trimSilencios?: boolean;
    };
    silencios?: { inicio: number; fin: number }[];
  };

  if (!transcripcion?.trim()) {
    return res.status(400).json({ error: "Indica la transcripción del vídeo" });
  }

  try {
    const propuesta = await generateProjectProposal({
      transcripcion: transcripcion.trim(),
      segmentos,
      duracionSeg: duracionSeg ?? 120,
      plantilla: plantilla ?? "leccion",
      intro: opciones?.intro ?? true,
      outro: opciones?.outro ?? true,
      captions: opciones?.captions ?? "lowerthird",
      bloques: opciones?.bloques ?? true,
      trimSilencios: opciones?.trimSilencios ?? false,
      silencios: (req.body as { silencios?: { inicio: number; fin: number }[] }).silencios,
    });
    res.json({ propuesta });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al generar proyecto";
    console.error("[generar-proyecto]", message);
    res.status(httpStatusForAiError(err)).json({ error: message });
  }
});

// ─── POST /api/montar-planificar — plan editorial interactivo ───────────────
app.post("/api/montar-planificar", async (req, res) => {
  const {
    brief,
    assets,
    opciones,
    conversacion,
  } = req.body as {
    brief?: string;
    assets?: {
      url: string;
      type: "video" | "image" | "audio";
      name: string;
      prompt: string;
      durationSec?: number;
      role?: "timeline" | "referencia";
    }[];
    opciones?: { transcribir?: boolean };
    conversacion?: { role: "user" | "assistant"; content: string }[];
  };

  if (!brief?.trim()) {
    return res.status(400).json({ error: "Indica un brief del vídeo" });
  }
  if (!assets?.length) {
    return res.status(400).json({ error: "Añade al menos un archivo con su descripción" });
  }

  try {
    const plan = await planificarMontaje({
      brief: brief.trim(),
      assets,
      resolveFile: (type, filename) => resolveAssetFile(type, filename),
      transcribir: opciones?.transcribir ?? false,
      conversacion: Array.isArray(conversacion) ? conversacion : undefined,
    });
    res.json({ plan });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al planificar montaje";
    console.error("[montar-planificar]", message);
    res.status(httpStatusForAiError(err)).json({ error: message });
  }
});

// ─── POST /api/montar-proyecto — multi-asset IA montage ─────────────────────
app.post("/api/montar-proyecto", async (req, res) => {
  const {
    brief,
    assets,
    opciones,
    bookmarks,
    plan,
    conversacion,
    refinar,
    formato,
  } = req.body as {
    brief?: string;
    assets?: {
      url: string;
      type: "video" | "image" | "audio";
      name: string;
      prompt: string;
      durationSec?: number;
      role?: "timeline" | "referencia";
    }[];
    opciones?: {
      captions?: "none" | "lowerthird" | "overlay";
      transcribir?: boolean;
      incluirGraficos?: boolean;
    };
    bookmarks?: { frame: number; label?: string }[];
    plan?: {
      analisis?: string;
      duracionEstimadaSec?: number;
      estructura?: { nombre: string; inicioSec: number; duracionSec: number; descripcion: string; elementos?: string[] }[];
      preguntas?: { id: string; pregunta: string; opciones?: string[]; requerida?: boolean }[];
      recomendaciones?: string[];
      listoParaMontar?: boolean;
    };
    conversacion?: { role: "user" | "assistant"; content: string }[];
    refinar?: string;
    formato?: { width?: number; height?: number };
  };

  if (!brief?.trim()) {
    return res.status(400).json({ error: "Indica un brief del vídeo" });
  }
  if (!assets?.length) {
    return res.status(400).json({ error: "Añade al menos un archivo con su descripción" });
  }

  const formatoParsed = Number(formato?.width) > 0 && Number(formato?.height) > 0
    ? { width: Number(formato!.width), height: Number(formato!.height) }
    : undefined;

  try {
    const propuesta = await generateMontarProyecto({
      brief: brief.trim(),
      assets,
      resolveFile: (type, filename) => resolveAssetFile(type, filename),
      captions: opciones?.captions ?? "none",
      transcribir: opciones?.transcribir ?? false,
      incluirGraficos: opciones?.incluirGraficos ?? true,
      bookmarks: Array.isArray(bookmarks)
        ? bookmarks.filter(b => b && typeof b.frame === "number")
        : undefined,
      plan: plan
        ? {
            analisis: plan.analisis ?? "",
            duracionEstimadaSec: Number(plan.duracionEstimadaSec) || 60,
            estructura: plan.estructura ?? [],
            preguntas: plan.preguntas ?? [],
            recomendaciones: plan.recomendaciones ?? [],
            listoParaMontar: plan.listoParaMontar !== false,
          } satisfies MontarPlanResult
        : undefined,
      conversacion: Array.isArray(conversacion) ? conversacion : undefined,
      refinar: typeof refinar === "string" ? refinar : undefined,
      formato: formatoParsed,
    });
    res.json({ propuesta });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al montar proyecto";
    console.error("[montar-proyecto]", message);
    res.status(httpStatusForAiError(err)).json({ error: message });
  }
});

// ─── POST /api/autopilot-stream — "1 clic → vídeo" con progreso (SSE) ─────────
app.post("/api/autopilot-stream", async (req, res) => {
  const { brief, assets, opciones, bookmarks, formato } = req.body as {
    brief?: string;
    assets?: {
      url: string;
      type: "video" | "image" | "audio";
      name: string;
      prompt: string;
      durationSec?: number;
      role?: "timeline" | "referencia";
    }[];
    opciones?: { captions?: "none" | "lowerthird" | "overlay" };
    bookmarks?: { frame: number; label?: string }[];
    formato?: { width?: number; height?: number };
  };

  if (!brief?.trim()) {
    return res.status(400).json({ error: "Indica un brief del vídeo" });
  }
  if (!assets?.length) {
    return res.status(400).json({ error: "Añade al menos un archivo con su descripción" });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (data: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    send({ stage: "inicio", label: "Preparando material…", pct: 5 });
    const propuesta = await runAutopilot(
      {
        brief: brief.trim(),
        assets,
        resolveFile: (type, filename) => resolveAssetFile(type, filename),
        captions: opciones?.captions ?? "lowerthird",
        bookmarks: Array.isArray(bookmarks)
          ? bookmarks.filter(b => b && typeof b.frame === "number")
          : undefined,
        formato: Number(formato?.width) > 0 && Number(formato?.height) > 0
          ? { width: Number(formato!.width), height: Number(formato!.height) }
          : undefined,
      },
      (s) => send(s),
    );
    send({ done: true, propuesta });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error en el autopilot";
    console.error("[autopilot-stream]", message);
    send({ error: message });
  } finally {
    res.end();
  }
});

// ─── POST /api/autopilot-lite-stream — primer corte SIN IA de texto (T14) ─────
// Ordena los archivos y, si se pide, transcribe+subtitula — cero llamadas a un
// LLM. Sin brief: no hay nada que un LLM tenga que leer. Pensado para usuarios
// sin proveedor de IA configurado, o que solo quieren un corte rápido y gratis.
app.post("/api/autopilot-lite-stream", async (req, res) => {
  const { assets, opciones, formato } = req.body as {
    assets?: {
      url: string;
      type: "video" | "image" | "audio";
      name: string;
      prompt: string;
      durationSec?: number;
      role?: "timeline" | "referencia";
    }[];
    opciones?: { captions?: "none" | "lowerthird" | "overlay" };
    formato?: { width?: number; height?: number };
  };

  if (!assets?.length) {
    return res.status(400).json({ error: "Añade al menos un archivo" });
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (data: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    send({ stage: "inicio", label: "Preparando material…", pct: 5 });
    const propuesta = await runAutopilotLite(
      {
        assets: assets.map(a => ({ ...a, prompt: a.prompt ?? "" })),
        resolveFile: (type, filename) => resolveAssetFile(type, filename),
        captions: opciones?.captions ?? "none",
        formato: Number(formato?.width) > 0 && Number(formato?.height) > 0
          ? { width: Number(formato!.width), height: Number(formato!.height) }
          : undefined,
      },
      (s) => send(s),
    );
    send({ done: true, propuesta });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error en el autopilot ligero";
    console.error("[autopilot-lite-stream]", message);
    send({ error: message });
  } finally {
    res.end();
  }
});

// ─── POST /api/generar ───────────────────────────────────────────────────────
app.post("/api/generar", async (req, res) => {
  const { transcripcion, plantilla } = req.body as {
    transcripcion: string; plantilla: "leccion" | "pildora" | "testimonio";
  };
  if (!transcripcion) return res.status(400).json({ error: "Falta transcripción" });

  const prompts: Record<string, string> = {
    leccion: `Eres un experto en contenido formativo${brandPromptContext().name ? ` para ${brandPromptContext().name}` : ""}. Dada esta transcripción, genera en JSON (sin markdown):
- "titulo": título motivador (máx 60 caracteres)
- "subtitulo": contexto de módulo/curso (máx 80 caracteres)
- "conceptoClave": idea principal, frase corta impactante (máx 50 caracteres)`,
    pildora: `Eres un experto en micro-contenido${brandPromptContext().name ? ` para ${brandPromptContext().name}` : ""}. Dada esta transcripción, genera en JSON (sin markdown):
- "titulo": título para redes (máx 50 caracteres)
- "conceptoClave": frase memorable y compartible (máx 45 caracteres)`,
    testimonio: `Eres un experto en testimonios${brandPromptContext().name ? ` para ${brandPromptContext().name}` : ""}. Dada esta transcripción, genera en JSON (sin markdown):
- "cita": frase más poderosa del testimonio (máx 120 caracteres)
- "conceptoClave": resultado o emoción clave (máx 40 caracteres)`,
  };

  try {
    const raw = await generateText(
      `${prompts[plantilla] ?? prompts.leccion}\n\nTRANSCRIPCIÓN:\n${transcripcion.slice(0, 3000)}`,
      { maxTokens: 1024, task: "textos" },
    );
    res.json(parseLlmJson(raw, { expectKey: "conceptoClave" }));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al generar";
    console.error("[generar]", message);
    res.status(httpStatusForAiError(err)).json({ error: message });
  }
});

app.post("/api/ai/review-render", async (req, res) => {
  const { clips, width = 1920, height = 1080, vision = false, focusClipIds, scope } = req.body;
  if (!Array.isArray(clips) || clips.length === 0 || clips.length > 500 ||
      !clips.every(c => c && typeof c.id === "string" && typeof c.type === "string" && c.props && typeof c.props === "object") ||
      !Number.isInteger(width) || !Number.isInteger(height) || width < 64 || height < 64 || width > 3840 || height > 3840) {
    return res.status(400).json({ error: "Clips o dimensiones de revisión inválidos." });
  }
  const focusIds = Array.isArray(focusClipIds) ? focusClipIds.filter((x: unknown): x is string => typeof x === "string") : undefined;
  try {
    const totalFrames = Math.max(30, ...clips.map(c => c.startFrame + c.durationFrames));
    if (!Number.isSafeInteger(totalFrames) || totalFrames > 108_000) return res.status(400).json({ error: "Duración fuera del límite de revisión (60 minutos)." });
    const invalid = inspectTimeline(clips).filter(i => i.level === "error");
    if (invalid.length) return res.status(400).json({ error: invalid.map(i => `${i.clipId}: ${i.message}`).join(" ") });
    const inputProps = await inputPropsForRender({ clips, totalFrames });
    const scopeStr = typeof scope === "string" ? scope : undefined;
    res.json(await reviewRender(await getBundle(), inputProps, { width, height }, vision === true, focusIds, scopeStr));
  } catch (e) { res.status(500).json({ error: e instanceof Error ? e.message : "No se pudo revisar el render." }); }
});

// ─── POST /api/render ────────────────────────────────────────────────────────
// Renderiza una composición a MP4 local y devuelve la URL de descarga
app.post("/api/render", async (req, res) => {
  const { compositionId, inputProps, projectId } = req.body as {
    compositionId: string;
    inputProps: Record<string, unknown>;
    projectId?: string;
  };

  if (!compositionId) return res.status(400).json({ error: "Falta compositionId" });

  let outputLocation: string | undefined;
  try {
    const serveUrl = await getBundle();
    const renderInputProps = await inputPropsForRender(inputProps ?? {});

    const composition = await selectComposition({
      serveUrl,
      id: compositionId,
      inputProps: renderInputProps,
    });

    const filename = `${compositionId}_${Date.now()}.mp4`;
    // Resuelve el directorio a partir del projectId explícito de la request, no del
    // "proyecto activo" global — si el usuario cambia de proyecto mientras este render
    // (con varios `await` antes de este punto) está en curso, el global ya puede
    // apuntar a otro proyecto y el archivo terminaría en la carpeta equivocada (T10).
    const renderDir = (projectId && resolveProjectRenderDir(projectId)) || getActiveRenderDir();
    fs.mkdirSync(renderDir, { recursive: true });
    outputLocation = path.join(renderDir, filename);

    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation,
      inputProps: renderInputProps,
      onProgress: ({ progress }) => {
        const pct = Math.round(progress * 100);
        process.stdout.write(`\r[render] ${compositionId} → ${pct}%`);
      },
    });

    console.log(`\n✅ Render listo: ${filename}`);

    res.json({
      filename,
      downloadUrl: renderUrlFor(filename, projectId),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al renderizar";
    console.error("\n[render]", message);
    if (outputLocation) await cleanupPartialRender(outputLocation);
    res.status(500).json({ error: message });
  }
});

// ─── POST /api/render-stream ─────────────────────────────────────────────────
// Server-Sent Events para progreso en tiempo real.
// Contrato SSE:
//   data: {"pct": 45}\n\n                              → progreso 0-100
//   data: {"done":true,"downloadUrl":"...","filename":"..."}\n\n → fin
//   data: {"error": "..."}\n\n                         → fallo
app.post("/api/render-stream", async (req, res) => {
  const { compositionId, inputProps, width, height, projectId } = req.body as {
    compositionId: string;
    inputProps: Record<string, unknown>;
    width?: number;
    height?: number;
    projectId?: string;
  };

  if (!compositionId) {
    res.status(400).json({ error: "Falta compositionId" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (data: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  let outputLocation: string | undefined;
  try {
    const serveUrl = await getBundle();
    const renderInputProps = await inputPropsForRender(inputProps ?? {});

    const composition = await selectComposition({ serveUrl, id: compositionId, inputProps: renderInputProps });

    const renderWidth = width ?? composition.width;
    const renderHeight = height ?? composition.height;
    const compositionForRender = { ...composition, width: renderWidth, height: renderHeight };

    const filename = `${compositionId}_${renderWidth}x${renderHeight}_${Date.now()}.mp4`;
    // Igual que en /api/render: projectId explícito de la request en vez del global,
    // que puede haber cambiado durante los `await` de bundling/selectComposition (T10).
    const renderDir = (projectId && resolveProjectRenderDir(projectId)) || getActiveRenderDir();
    fs.mkdirSync(renderDir, { recursive: true });
    outputLocation = path.join(renderDir, filename);

    await renderMedia({
      composition: compositionForRender,
      serveUrl,
      codec: "h264",
      outputLocation,
      inputProps: renderInputProps,
      onProgress: ({ progress }) => {
        send({ pct: Math.round(progress * 100) });
      },
    });

    const downloadUrl = renderUrlFor(filename, projectId);
    send({ done: true, downloadUrl, filename });
    console.log(`\n✅ Render-stream listo: ${filename}`);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al renderizar";
    console.error("\n[render-stream]", message);
    if (outputLocation) await cleanupPartialRender(outputLocation);
    send({ error: message });
  } finally {
    res.end();
  }
});

// ─── POST /api/render-batch — exporta varios proyectos en secuencia ───────────
app.post("/api/render-batch", async (req, res) => {
  const { projectIds } = req.body as { projectIds?: string[] };

  if (!Array.isArray(projectIds) || projectIds.length === 0) {
    return res.status(400).json({ error: "Indica projectIds: string[]" });
  }
  if (projectIds.length > 20) {
    return res.status(400).json({ error: "Máximo 20 proyectos por lote" });
  }

  try {
    const serveUrl = await getBundle();
    const renderDir = getActiveRenderDir();
    const results = await renderProjectBatch(
      serveUrl,
      projectIds,
      renderDir,
      (filename) => renderUrlFor(filename),
    );
    const ok = results.filter(r => !r.error).length;
    res.json({
      ok,
      failed: results.length - ok,
      results,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error en render batch";
    console.error("\n[render-batch]", message);
    res.status(500).json({ error: message });
  }
});

// ─── POST /api/render-batch-stream — batch con progreso SSE ───────────────────
app.post("/api/render-batch-stream", async (req, res) => {
  const { projectIds, presetId } = req.body as { projectIds?: string[]; presetId?: string };

  if (!Array.isArray(projectIds) || projectIds.length === 0) {
    res.status(400).json({ error: "Indica projectIds: string[]" });
    return;
  }
  if (projectIds.length > 20) {
    res.status(400).json({ error: "Máximo 20 proyectos por lote" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (data: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    send({ total: projectIds.length, phase: "bundling" });
    const serveUrl = await getBundle();
    send({ phase: "rendering" });
    const renderDir = getActiveRenderDir();
    const mediaBase = SERVER_URL;
    const results = await renderProjectBatch(
      serveUrl,
      projectIds,
      renderDir,
      (filename) => renderUrlFor(filename),
      (info) => {
        send({
          projectId: info.projectId,
          projectIndex: info.projectIndex,
          projectTotal: info.projectTotal,
          pct: info.pct,
        });
      },
      { presetOverrideId: presetId, mediaBaseUrl: mediaBase },
    );
    const ok = results.filter(r => !r.error).length;
    send({ done: true, ok, failed: results.length - ok, results });
    console.log(`\n✅ Render-batch-stream: ${ok}/${results.length} OK`);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error en render batch";
    console.error("\n[render-batch-stream]", message);
    send({ error: message });
  } finally {
    res.end();
  }
});

// ─── Assets permanentes ──────────────────────────────────────────────────────
function getAssetDirsForRequest(): Record<string, string> {
  return getActiveAssetDirs();
}

// POST /api/assets/upload?type=video|image|audio
app.post("/api/assets/upload", (req, res) => {
  const type = req.query.type as string;
  const assetDirs = getAssetDirsForRequest();
  if (!Object.prototype.hasOwnProperty.call(assetDirs, type)) {
    res.status(400).json({ error: "type debe ser video, image o audio" });
    return;
  }
  const dest = multer({ dest: assetDirs[type], preservePath: false, limits: { fileSize: MAX_UPLOAD_BYTES } });
  dest.single("file")(req, res, async (err) => {
    if (err) {
      const tooLarge = (err as { code?: string }).code === "LIMIT_FILE_SIZE";
      res.status(tooLarge ? 413 : 500).json({
        error: tooLarge ? `Archivo demasiado grande (máx ${MAX_UPLOAD_BYTES / (1024 ** 3)} GB)` : err.message,
      });
      return;
    }
    if (!req.file) { res.status(400).json({ error: "No se recibió archivo" }); return; }
    const original = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const finalName = `${Date.now()}_${original}`;
    const finalPath = path.join(assetDirs[type], finalName);
    await fsp.mkdir(path.dirname(finalPath), { recursive: true });
    await fsp.rename(req.file.path, finalPath);
    res.json({
      name: finalName,
      url: assetUrlFor(type, finalName),
      size: req.file.size,
    });
  });
});

// POST /api/assets/import-url { url, type?: video|image|audio, projectId? }
// Archivo directo o página de vídeo (con yt-dlp) → assets del proyecto indicado o del activo.
app.post("/api/assets/import-url", async (req, res) => {
  const { url, type = "video", projectId } = (req.body ?? {}) as { url?: unknown; type?: unknown; projectId?: unknown };
  if (typeof url !== "string" || !url.trim()) { res.status(400).json({ error: "Falta url" }); return; }
  if (type !== "video" && type !== "image" && type !== "audio") {
    res.status(400).json({ error: "type debe ser video, image o audio" });
    return;
  }
  if (projectId !== undefined && typeof projectId !== "string") { res.status(400).json({ error: "projectId no válido" }); return; }
  const dir = projectId ? resolveProjectAssetDir(projectId, type) : getAssetDirsForRequest()[type];
  if (!dir) { res.status(404).json({ error: "Proyecto no encontrado" }); return; }
  // Si quien pidió la descarga se va, se corta (también yt-dlp y su ffmpeg).
  const gone = new AbortController();
  res.on("close", () => { if (!res.writableEnded) gone.abort(); });
  try {
    const out = await importFromUrl(url.trim(), { type: type as ImportType, dir, maxBytes: MAX_UPLOAD_BYTES, signal: gone.signal });
    res.json({ name: out.filename, url: assetUrlFor(type, out.filename, projectId), size: out.size, source: out.source });
  } catch (err: unknown) {
    const status = err instanceof ImportUrlError ? err.status : 500;
    const message = err instanceof Error ? err.message : "Error trayendo el enlace";
    console.error("[import-url]", status, message);
    if (!res.headersSent && !gone.signal.aborted) res.status(status).json({ error: message });
  }
});

// GET /api/assets?type=video|image|audio
app.get("/api/assets", async (req, res) => {
  const type = req.query.type as string;
  const assetDirs = getAssetDirsForRequest();
  if (!Object.prototype.hasOwnProperty.call(assetDirs, type)) {
    res.status(400).json({ error: "type debe ser video, image o audio" });
    return;
  }
  // projectId explícito: un agente externo no depende del proyecto "activo" global.
  const projectId = typeof req.query.projectId === "string" ? req.query.projectId : undefined;
  const assetDir = projectId ? resolveProjectAssetDir(projectId, type) : assetDirs[type];
  if (!assetDir) {
    res.status(404).json({ error: "Proyecto no encontrado" });
    return;
  }
  try {
    await fsp.mkdir(assetDir, { recursive: true });
    const files = await fsp.readdir(assetDir);
    const assets = await Promise.all(
      files
        .filter((f) => !f.startsWith("."))
        .map(async (f) => {
          const stat = await fsp.stat(path.join(assetDir, f));
          return {
            name: f,
            size: stat.size,
            url: assetUrlFor(type, f, projectId),
            updatedAt: stat.mtime.toISOString(),
          };
        }),
    );
    assets.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json(assets);
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : "Error" });
  }
});

// DELETE /api/assets/:type/:filename
app.delete("/api/assets/:type/:filename", async (req, res) => {
  const { type, filename } = req.params;
  const assetDirs = getAssetDirsForRequest();
  if (!Object.prototype.hasOwnProperty.call(assetDirs, type)) { res.status(400).json({ error: "Tipo inválido" }); return; }
  const filePath = safeJoin(assetDirs[type]!, filename);
  if (!filePath) { res.status(400).json({ error: "Nombre de archivo inválido" }); return; }
  try {
    await fsp.unlink(filePath);
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: "Archivo no encontrado" });
  }
});

// ─── GET /api/renders ────────────────────────────────────────────────────────
app.get("/api/renders", async (_req, res) => {
  try {
    const renderDir = getActiveRenderDir();
    await fsp.mkdir(renderDir, { recursive: true });
    const files = await fsp.readdir(renderDir);
    const active = getActiveProject();
    const items = await Promise.all(
      files
        .filter(f => f.endsWith(".mp4"))
        .map(async f => {
          const stat = await fsp.stat(path.join(renderDir, f));
          return {
            filename: f,
            size: stat.size,
            createdAt: stat.mtime.getTime(),
            downloadUrl: renderUrlFor(f, active.id),
          };
        })
    );
    items.sort((a, b) => b.createdAt - a.createdAt);
    res.json(items);
  } catch {
    res.json([]);
  }
});

// ─── DELETE /api/renders/:filename ───────────────────────────────────────────
app.delete("/api/renders/:filename", (req, res) => {
  const renderDir = getActiveRenderDir();
  const filePath = safeJoin(renderDir, req.params.filename);
  if (!filePath) { res.status(400).json({ error: "Nombre de archivo inválido" }); return; }
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  res.json({ ok: true });
});

// ─── Workspace ───────────────────────────────────────────────────────────────
app.get("/api/workspace", (_req, res) => {
  res.json({
    workspaceDir: WORKSPACE_DIR,
    projectsDir: DIRS.projects,
    needsSetup: needsWorkspaceSetup(),
    activeProject: getActiveProject(),
  });
});

app.post("/api/workspace", (req, res) => {
  const { path: dirPath } = req.body as { path?: string };
  if (!dirPath?.trim()) {
    res.status(400).json({ error: "Se requiere path" });
    return;
  }
  try {
    const resolved = setWorkspaceDir(dirPath.trim());
    res.json({ ok: true, workspaceDir: resolved, projectsDir: DIRS.projects });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al configurar workspace";
    res.status(500).json({ error: message });
  }
});

app.post("/api/workspace/pick", (_req, res) => {
  const picked = pickFolderNative("Elige la carpeta donde guardar tus proyectos de AIEditor");
  if (!picked) {
    res.status(400).json({ error: "No se seleccionó carpeta" });
    return;
  }
  try {
    const resolved = setWorkspaceDir(picked);
    res.json({ ok: true, workspaceDir: resolved, projectsDir: DIRS.projects });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al configurar workspace";
    res.status(500).json({ error: message });
  }
});

app.post("/api/workspace/pick-project", (_req, res) => {
  const picked = pickFolderNative("Elige la carpeta del proyecto (vacía o con project.json)");
  if (!picked) {
    res.status(400).json({ error: "No se seleccionó carpeta" });
    return;
  }
  res.json({ ok: true, path: picked.trim().replace(/[/\\]+$/, "") });
});

// ─── Proyecto activo (sesión) ────────────────────────────────────────────────
app.post("/api/project/active", async (req, res) => {
  const { id } = req.body as { id?: string };
  if (!id?.trim()) {
    res.status(400).json({ error: "Se requiere id" });
    return;
  }
  try {
    const project = await readProject(id.trim());
    setActiveProject(project.id, project.dir);
    res.json({ ok: true, id: project.id, dir: project.dir, name: project.name });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Proyecto no encontrado";
    res.status(404).json({ error: message });
  }
});

// ─── GET /api/projects ───────────────────────────────────────────────────────
app.get("/api/projects", async (_req, res) => {
  try {
    const projects = await listProjects();
    res.json(projects.map(p => ({
      id: p.id,
      name: p.name,
      updatedAt: p.updatedAt,
      dir: p.dir,
    })));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al listar proyectos";
    console.error("[projects]", message);
    res.status(500).json({ error: message });
  }
});

// ─── GET /api/projects/recovery (antes de /:id) ─────────────────────────────
app.get("/api/projects/recovery", async (_req, res) => {
  try {
    const recovery = await findRecoveryAutosave();
    if (!recovery) {
      res.json({ hasRecovery: false });
      return;
    }
    res.json({
      hasRecovery: true,
      id: recovery.id,
      dir: recovery.dir,
      name: recovery.name,
      clips: recovery.clips,
      scenes: recovery.scenes,
      activeSceneId: recovery.activeSceneId,
      customElements: recovery.customElements,
      trackNames: recovery.trackNames,
      trackState: recovery.trackState,
      bookmarks: recovery.bookmarks,
      renderPresetId: recovery.renderPresetId,
      skills: recovery.skills,
      aiContext: recovery.aiContext,
      chat: recovery.chat,
      motionStyle: recovery.motionStyle,
      updatedAt: recovery.updatedAt,
    });
  } catch {
    res.json({ hasRecovery: false });
  }
});

// ─── GET /api/projects/:id ───────────────────────────────────────────────────
app.get("/api/projects/:id", async (req, res) => {
  try {
    const project = await readProject(req.params.id);
    res.json({ ...project, revision: await readProjectRevision(project.dir) });
  } catch {
    res.status(404).json({ error: "Proyecto no encontrado" });
  }
});

// ─── Puerta para agentes externos (MCP / terminal) ───────────────────────────
// Mismas tools que el chat del editor, aplicadas sobre project.json por escena.
app.get("/api/ops/schema", (_req, res) => {
  res.json({ fps: FPS, ops: [...claudeToolDefinitions(), ...PROJECT_OPS] });
});

app.get("/api/projects/:id/state", async (req, res) => {
  try {
    res.json(await projectState(req.params.id, typeof req.query.sceneId === "string" ? req.query.sceneId : undefined));
  } catch (err: unknown) {
    res.status(404).json({ error: err instanceof Error ? err.message : "Proyecto no encontrado" });
  }
});

app.post("/api/projects/:id/ops", async (req, res) => {
  const { ops, sceneId, baseRevision, dryRun } = req.body as { ops?: unknown; sceneId?: unknown; baseRevision?: unknown; dryRun?: unknown };
  if (!Array.isArray(ops) || ops.length === 0 || ops.length > 100
      || !ops.every(o => o && typeof o === "object" && typeof (o as ProjectOp).name === "string")) {
    return res.status(400).json({ error: "Se requiere ops: [{ name, args }] (entre 1 y 100)." });
  }
  try {
    res.json(await runProjectOps(req.params.id, {
      ops: ops as ProjectOp[],
      sceneId: typeof sceneId === "string" ? sceneId : undefined,
      baseRevision: typeof baseRevision === "string" ? baseRevision : undefined,
      dryRun: dryRun === true,
    }));
  } catch (err: unknown) {
    if (err instanceof RevisionConflictError) return res.status(409).json({ error: err.message, code: "REVISION_CONFLICT", revision: err.revision });
    if (err instanceof OpError) return res.status(422).json({ error: err.message, failedOp: err.index, applied: 0 });
    const message = err instanceof Error ? err.message : "No se pudieron aplicar las operaciones";
    res.status(message === "Proyecto no encontrado" ? 404 : 400).json({ error: message });
  }
});

app.get("/api/projects/:id/lint", async (req, res) => {
  try {
    res.json(await lintProject(req.params.id, typeof req.query.sceneId === "string" ? req.query.sceneId : undefined));
  } catch (err: unknown) {
    res.status(404).json({ error: err instanceof Error ? err.message : "Proyecto no encontrado" });
  }
});

app.post("/api/projects/:id/stills", async (req, res) => {
  const { sceneId, frames, seconds, clipIds, count, maxDim } = req.body as Record<string, unknown>;
  const nums = (v: unknown): number[] => (Array.isArray(v) ? v.filter((n): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0) : []);
  try {
    const input = await stillsInput(req.params.id, typeof sceneId === "string" ? sceneId : undefined);
    if (!input.clips.length) return res.status(400).json({ error: "La escena no tiene clips visibles que renderizar." });
    let wanted = [...nums(frames), ...nums(seconds).map(s => Math.round(s * FPS))];
    if (!wanted.length && Array.isArray(clipIds)) {
      wanted = pickFocusFrames(input.sceneClips.filter(c => clipIds.includes(c.id)), input.totalFrames, 8);
    }
    if (!wanted.length) wanted = spreadFrames(input.totalFrames, typeof count === "number" ? Math.max(1, Math.min(12, Math.round(count))) : 6);
    if (wanted.length > 12) return res.status(400).json({ error: "Máximo 12 fotogramas por petición." });
    const inputProps = await inputPropsForRender({ clips: input.clips, totalFrames: input.totalFrames });
    const size = { width: input.width, height: input.height };
    const dim = typeof maxDim === "number" ? Math.max(320, Math.min(1280, Math.round(maxDim))) : 960;
    const rendered = await renderStills(await getBundle(), inputProps, size, wanted, `stills:${req.params.id}`, dim);
    res.json({
      revision: input.revision, sceneId: input.sceneId, ...size, fps: FPS, totalFrames: rendered.totalFrames,
      frames: rendered.frames.map(f => ({ frame: f.frame, sec: Math.round((f.frame / FPS) * 100) / 100, image: f.image })),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "No se pudieron renderizar los fotogramas";
    res.status(message === "Proyecto no encontrado" ? 404 : 500).json({ error: message });
  }
});

app.get("/api/sfx", (_req, res) => {
  res.json(listSfx());
});

// Tempo y golpes de una pista (música de fondo), para cortar y colocar al ritmo.
app.post("/api/music/beats", async (req, res) => {
  const { url } = req.body as { url?: unknown };
  const file = typeof url === "string" ? resolveLocalMediaPath(url) : null;
  if (!file) return res.status(404).json({ error: "No se encontró ese audio en el servidor." });
  try {
    res.json(await detectBeats(file));
  } catch (err: unknown) {
    res.status(500).json({ error: err instanceof Error ? err.message : "No se pudo analizar el ritmo" });
  }
});

// Operaciones que analizan el archivo de vídeo (Whisper / ffmpeg) y escriben el resultado en la escena.
app.post("/api/projects/:id/captions", async (req, res) => {
  const { sceneId, clipIds, style, track } = req.body as Record<string, unknown>;
  try {
    res.json(await captionProject(req.params.id, {
      sceneId: typeof sceneId === "string" ? sceneId : undefined,
      clipIds: Array.isArray(clipIds) ? clipIds.filter((x): x is string => typeof x === "string") : undefined,
      style: style && typeof style === "object" && !Array.isArray(style) ? style as Record<string, unknown> : undefined,
      track: typeof track === "number" && Number.isInteger(track) && track >= 2 ? track : undefined,
    }));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "No se pudieron generar los subtítulos";
    res.status(message === "Proyecto no encontrado" ? 404 : 400).json({ error: message });
  }
});

app.post("/api/projects/:id/remove-silences", async (req, res) => {
  const { sceneId, clipIds, noiseDb, minSilenceSec } = req.body as Record<string, unknown>;
  try {
    res.json(await removeProjectSilences(req.params.id, {
      sceneId: typeof sceneId === "string" ? sceneId : undefined,
      clipIds: Array.isArray(clipIds) ? clipIds.filter((x): x is string => typeof x === "string") : undefined,
      noiseDb: typeof noiseDb === "number" ? noiseDb : undefined,
      minSilenceSec: typeof minSilenceSec === "number" ? minSilenceSec : undefined,
    }));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "No se pudieron quitar los silencios";
    res.status(message === "Proyecto no encontrado" ? 404 : 400).json({ error: message });
  }
});

// SSE: avisa cuando project.json cambia en disco, lo escriba quien lo escriba.
app.get("/api/projects/:id/events", async (req, res) => {
  let dir: string;
  try { dir = (await readProject(req.params.id)).dir; } catch { return res.status(404).json({ error: "Proyecto no encontrado" }); }
  const send = initSse(res);
  let last = await readProjectRevision(dir);
  send({ revision: last });
  let timer: NodeJS.Timeout | undefined;
  const check = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const revision = await readProjectRevision(dir);
      if (revision && revision !== last) { last = revision; send({ revision }); }
    }, 150);
  };
  // Se vigila la carpeta, no el archivo: el guardado atómico lo sustituye por rename.
  let watcher: fs.FSWatcher | null = null;
  try { watcher = fs.watch(dir, (_event, filename) => { if (!filename || filename === "project.json") check(); }); } catch { /* sin watch: el cliente sigue funcionando sin avisos */ }
  const beat = setInterval(() => res.write(": ping\n\n"), 25_000);
  req.on("close", () => { watcher?.close(); clearInterval(beat); clearTimeout(timer); });
});

// ─── POST /api/projects/create ───────────────────────────────────────────────
app.post("/api/projects/create", async (req, res) => {
  const { name, clips, folderPath, customElements, trackNames, renderPresetId, scenes, activeSceneId } = req.body as {
    name?: string;
    clips?: unknown[];
    folderPath?: string;
    customElements?: unknown[];
    trackNames?: Record<string, string>;
    renderPresetId?: string;
    scenes?: unknown[];
    activeSceneId?: string;
  };
  if (!name?.trim()) {
    res.status(400).json({ error: "Se requiere name" });
    return;
  }
  if (needsWorkspaceSetup()) {
    res.status(400).json({ error: "Configura primero la carpeta de trabajo" });
    return;
  }
  try {
    const created = await createProject(name.trim(), {
      clips: Array.isArray(clips) ? clips : [],
      scenes: Array.isArray(scenes) ? scenes as ProjectSaveBody["scenes"] : undefined,
      activeSceneId: typeof activeSceneId === "string" ? activeSceneId : undefined,
      customElements: Array.isArray(customElements) ? customElements : undefined,
      trackNames,
      renderPresetId,
    }, typeof folderPath === "string" ? folderPath : undefined);
    res.json(created);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al crear proyecto";
    res.status(500).json({ error: message });
  }
});

// ─── POST /api/projects/open-folder ──────────────────────────────────────────
app.post("/api/projects/open-folder", async (req, res) => {
  const { path: folderPath } = req.body as { path?: string };
  if (!folderPath?.trim()) {
    res.status(400).json({ error: "Se requiere path" });
    return;
  }
  try {
    const opened = await openProjectFolder(folderPath.trim());
    res.json(opened);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al abrir proyecto";
    res.status(400).json({ error: message });
  }
});

// ─── POST /api/projects ────────────────────────────────────────────────────────
app.post("/api/projects", async (req, res) => {
  const body = parseProjectSaveBody(req.body as Record<string, unknown>);
  const { id: bodyId } = req.body as { id?: string };
  if (!body) {
    return res.status(400).json({ error: "Se requiere name y clips" });
  }

  const active = getActiveProject();
  const id = bodyId?.trim() || active.id || null;
  if (!id) {
    return res.status(400).json({ error: "No hay proyecto activo. Crea o abre un proyecto primero." });
  }

  const broken = brokenProjectReason(body);
  if (broken) {
    return res.status(400).json({ error: `No se ha guardado: datos de clip inválidos (${broken}).` });
  }

  try {
    const projectDir = active.id === id ? active.dir ?? undefined : undefined;
    // Si el proyecto cambió en disco desde que el editor lo cargó (p. ej. un
    // agente lo editó desde el terminal), no se sobrescribe sin que el usuario decida.
    const { baseRevision, force } = req.body as { baseRevision?: unknown; force?: unknown };
    if (typeof baseRevision === "string" && force !== true) {
      const existing = await readProject(id).catch(() => null);
      const current = existing ? await readProjectRevision(existing.dir) : null;
      if (current && current !== baseRevision) {
        return res.status(409).json({ error: "El proyecto ha cambiado fuera del editor desde que lo abriste.", code: "REVISION_CONFLICT", revision: current });
      }
    }
    await writeProject(id, body, projectDir ?? undefined);
    const project = await readProject(id);
    setActiveProject(project.id, project.dir);
    res.json({ id, name: body.name, dir: project.dir, revision: await readProjectRevision(project.dir) });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al guardar proyecto";
    console.error("[projects]", message);
    res.status(500).json({ error: message });
  }
});

// ─── POST /api/projects/autosave ─────────────────────────────────────────────
app.post("/api/projects/autosave", async (req, res) => {
  const body = parseProjectSaveBody(req.body as Record<string, unknown>);
  if (!body) {
    return res.status(400).json({ error: "Se requiere name y clips" });
  }

  const active = getActiveProject();
  if (!active.dir || !active.id) {
    return res.status(400).json({ error: "No hay proyecto activo" });
  }

  try {
    await writeAutosave(active.dir, body);
    res.json({ ok: true, id: active.id, dir: active.dir });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error en auto-guardado";
    res.status(500).json({ error: message });
  }
});

// ─── DELETE /api/projects/:id ──────────────────────────────────────────────────
app.delete("/api/projects/:id", async (req, res) => {
  try {
    await deleteProjectById(req.params.id);
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: "Proyecto no encontrado" });
  }
});

// ─── Element Packs API ───────────────────────────────────────────────────────
app.get("/api/elements/schema", (_req, res) => {
  res.json(getElementsSchema());
});

app.get("/api/elements", async (_req, res) => {
  try {
    const { system, user } = await listAllElementPacks();
    res.json({ system, user });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al listar elementos";
    console.error("[elements]", message);
    res.status(500).json({ error: message });
  }
});

app.post("/api/elements", async (req, res) => {
  try {
    const saved = await saveUserElementPack(req.body);
    res.json(saved);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Element Pack inválido";
    res.status(400).json({ error: message });
  }
});

app.post("/api/elements/import", async (req, res) => {
  const { json } = req.body as { json?: string };
  if (!json?.trim()) return res.status(400).json({ error: "Falta json" });
  try {
    const imported = await importUserElementPacks(json);
    res.json({ imported, count: imported.length });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Importación inválida";
    res.status(400).json({ error: message });
  }
});

app.delete("/api/elements/:id", async (req, res) => {
  try {
    const ok = await deleteUserElementPack(req.params.id);
    if (!ok) return res.status(404).json({ error: "Elemento no encontrado" });
    res.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al eliminar";
    res.status(500).json({ error: message });
  }
});

// ─── Templates API ─────────────────────────────────────────────────────────────
type TemplatePayload = {
  name: string;
  clips: unknown[];
  thumbnail?: string | null;
  updatedAt?: string;
};

app.get("/api/templates", async (_req, res) => {
  try {
    const files = await fsp.readdir(DIRS.templates);
    const templates = await Promise.all(
      files
        .filter((f) => f.endsWith(".json"))
        .map(async (f) => {
          const id = f.replace(/\.json$/, "");
          const raw = await fsp.readFile(path.join(DIRS.templates, f), "utf-8");
          const data = JSON.parse(raw) as TemplatePayload;
          return {
            id,
            name: data.name ?? id,
            updatedAt: data.updatedAt ?? (await fsp.stat(path.join(DIRS.templates, f))).mtime.toISOString(),
            thumbnail: data.thumbnail ?? null,
          };
        }),
    );
    templates.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    res.json(templates);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al listar plantillas";
    console.error("[templates]", message);
    res.status(500).json({ error: message });
  }
});

app.get("/api/templates/:id", async (req, res) => {
  const filePath = path.join(DIRS.templates, `${req.params.id}.json`);
  try {
    const raw = await fsp.readFile(filePath, "utf-8");
    res.json(JSON.parse(raw));
  } catch {
    res.status(404).json({ error: "Plantilla no encontrada" });
  }
});

app.post("/api/templates", async (req, res) => {
  const { name, clips, thumbnail } = req.body as TemplatePayload;
  if (!name || !Array.isArray(clips)) {
    return res.status(400).json({ error: "Se requiere name y clips" });
  }
  const id = Date.now().toString();
  const payload = { id, name, clips, thumbnail: thumbnail ?? null, updatedAt: new Date().toISOString() };
  try {
    await fsp.writeFile(path.join(DIRS.templates, `${id}.json`), JSON.stringify(payload, null, 2));
    res.json({ id, name });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al guardar plantilla";
    console.error("[templates]", message);
    res.status(500).json({ error: message });
  }
});

app.put("/api/templates/:id", async (req, res) => {
  const { name, clips, thumbnail } = req.body as Partial<TemplatePayload>;
  const filePath = path.join(DIRS.templates, `${req.params.id}.json`);
  try {
    const raw = await fsp.readFile(filePath, "utf-8");
    const existing = JSON.parse(raw) as TemplatePayload & { id: string };
    const payload = {
      ...existing,
      name: name ?? existing.name,
      clips: clips ?? existing.clips,
      thumbnail: thumbnail !== undefined ? thumbnail : existing.thumbnail,
      updatedAt: new Date().toISOString(),
    };
    await fsp.writeFile(filePath, JSON.stringify(payload, null, 2));
    res.json({ id: req.params.id, name: payload.name });
  } catch {
    res.status(404).json({ error: "Plantilla no encontrada" });
  }
});

app.delete("/api/templates/:id", async (req, res) => {
  const filePath = path.join(DIRS.templates, `${req.params.id}.json`);
  try {
    await fsp.unlink(filePath);
    res.json({ ok: true });
  } catch {
    res.status(404).json({ error: "Plantilla no encontrada" });
  }
});

// ─── E4 — Waveform de audio ───────────────────────────────────────────────────
// GET /api/assets/waveform/:filename  →  { samples: number[] (256 puntos, 0..1) }
app.get("/api/assets/waveform/:filename", async (req, res) => {
  const safe = req.params.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filePath = resolveAssetFile("audio", safe);
  const POINTS = 256;

  if (!filePath) {
    const samples: number[] = [];
    for (let i = 0; i < POINTS; i++) {
      const t = i / POINTS;
      samples.push((Math.sin(t * Math.PI) * 0.7 + 0.3) * (Math.random() * 0.5 + 0.5));
    }
    return res.json({ samples });
  }

  try {
    const { spawnSync } = await import("child_process");
    const probe = spawnSync("ffprobe", [
      "-v", "error", "-select_streams", "a:0",
      "-show_entries", "stream=sample_rate,channels",
      "-of", "json", filePath,
    ], { encoding: "utf-8", timeout: 5000 });
    if (probe.status === 0 && resolveFfmpegPath()) {
      const proc = spawnFfmpeg([
        "-i", filePath, "-ac", "1", "-ar", "8000",
        "-f", "s16le", "-acodec", "pcm_s16le", "-",
      ], { stdio: ["ignore", "pipe", "ignore"] });

      const chunks: Buffer[] = [];
      if (!proc.stdout) throw new Error("sin stdout ffmpeg");
      proc.stdout.on("data", (c: Buffer) => chunks.push(c));
      const exitCode: number = await new Promise(resolve => {
        proc.on("close", resolve);
        proc.on("error", () => resolve(1));
        setTimeout(() => { try { proc.kill(); } catch { /* ya terminado */ } resolve(1); }, 10000);
      });

      if (exitCode === 0) {
        const buf = Buffer.concat(chunks);
        const samples = new Int16Array(buf.buffer, buf.byteOffset, buf.length / 2);
        const blockSize = Math.max(1, Math.floor(samples.length / POINTS));
        const result: number[] = [];
        for (let i = 0; i < POINTS; i++) {
          let max = 0;
          for (let j = 0; j < blockSize; j++) {
            const v = Math.abs(samples[i * blockSize + j] ?? 0) / 32768;
            if (v > max) max = v;
          }
          result.push(Math.min(1, max));
        }
        return res.json({ samples: result });
      }
    }
  } catch { /* fallback */ }

  const samples: number[] = [];
  for (let i = 0; i < POINTS; i++) {
    const t = i / POINTS;
    samples.push((Math.sin(t * Math.PI) * 0.7 + 0.3) * (Math.random() * 0.5 + 0.5));
  }
  res.json({ samples });
});

// ─── F5 — Thumbnails ──────────────────────────────────────────────────────────
// GET /api/assets/thumbnail/video/:filename  →  JPEG frame 0 (placeholder si no hay ffmpeg)
app.get("/api/assets/thumbnail/video/:filename", async (req, res) => {
  const safe = req.params.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filePath = resolveAssetFile("video", safe);
  if (!filePath) {
    res.setHeader("Content-Type", "image/png");
    return res.send(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkAAIAAAoAAv/lxKUAAAAASUVORK5CYII=", "base64"));
  }
  try {
    if (!resolveFfmpegPath()) throw new Error("sin ffmpeg");
    const proc = spawnFfmpeg([
      "-ss", "0", "-i", filePath, "-vframes", "1",
      "-vf", "scale=160:-1", "-q:v", "5",
      "-f", "image2pipe", "-vcodec", "mjpeg", "-",
    ], { stdio: ["ignore", "pipe", "ignore"] });

    const chunks: Buffer[] = [];
    if (!proc.stdout) throw new Error("sin stdout ffmpeg");
    proc.stdout.on("data", (c: Buffer) => chunks.push(c));
    const exitCode: number = await new Promise(resolve => {
      proc.on("close", resolve);
      proc.on("error", () => resolve(1));
      setTimeout(() => { try { proc.kill(); } catch { /* ya terminado */ } resolve(1); }, 10000);
    });

    if (exitCode === 0 && chunks.length > 0) {
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.send(Buffer.concat(chunks));
    }
  } catch { /* cae al placeholder */ }
  // Placeholder: 1×1 pixel transparente
  res.setHeader("Content-Type", "image/png");
  res.send(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkAAIAAAoAAv/lxKUAAAAASUVORK5CYII=", "base64"));
});

// GET /api/assets/thumbnail/image/:filename  →  JPEG reescalado a max 200px
app.get("/api/assets/thumbnail/image/:filename", async (req, res) => {
  const safe = req.params.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const filePath = resolveAssetFile("image", safe);
  if (!filePath) {
    res.setHeader("Content-Type", "image/png");
    return res.send(Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkAAIAAAoAAv/lxKUAAAAASUVORK5CYII=", "base64"));
  }
  try {
    if (!resolveFfmpegPath()) throw new Error("sin ffmpeg");
    const proc = spawnFfmpeg([
      "-i", filePath, "-vf", "scale=200:-1",
      "-q:v", "5", "-f", "image2pipe", "-vcodec", "mjpeg", "-",
    ], { stdio: ["ignore", "pipe", "ignore"] });

    const chunks: Buffer[] = [];
    if (!proc.stdout) throw new Error("sin stdout ffmpeg");
    proc.stdout.on("data", (c: Buffer) => chunks.push(c));
    const exitCode: number = await new Promise(resolve => {
      proc.on("close", resolve);
      proc.on("error", () => resolve(1));
      setTimeout(() => { try { proc.kill(); } catch { /* ya terminado */ } resolve(1); }, 10000);
    });

    if (exitCode === 0 && chunks.length > 0) {
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "public, max-age=3600");
      return res.send(Buffer.concat(chunks));
    }
  } catch { /* cae al fallback */ }
  // Fallback: enviar la imagen original
  res.sendFile(filePath, err => {
    if (err && !res.headersSent) res.status(404).end();
  });
});

// ─── D1/D2 — MiniMax M3 (text-to-video y image-to-video) ──────────────────────
// Helper: extrae clave MiniMax (env o config)
function getMinimaxKeyLocal(): string | null {
  return getProviderCreds("minimax").apiKey;
}

// POST /api/minimax/text2video  →  SSE { status, pct } y { done, assetUrl }
app.post("/api/minimax/text2video", async (req, res) => {
  const apiKey = getMinimaxKeyLocal();
  const { prompt, durationSeconds = 6, aspectRatio = "16:9", projectId } = req.body as {
    prompt?: string; durationSeconds?: number; aspectRatio?: string; projectId?: string;
  };

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  const send = (d: Record<string, unknown>) => res.write(`data: ${JSON.stringify(d)}\n\n`);

  if (!prompt) { send({ error: "Falta prompt" }); res.end(); return; }
  if (!apiKey && !isMinimaxMock()) {
    send({ error: "Falta MINIMAX_API_KEY (configúralo en .env o en Ajustes)" });
    res.end();
    return;
  }

  try {
    if (isMinimaxMock()) {
      const mock = await mockMinimaxVideo((pct, status) => send({ status: status ?? "generating", pct }), projectId);
      send({ done: true, assetUrl: mock.assetUrl, filename: mock.filename });
      res.end();
      return;
    }

    send({ status: "generating", pct: 5 });
    const taskId = await submitMinimaxText2Video(apiKey!, {
      prompt,
      durationSeconds,
      aspectRatio,
    });

    const videoUrl = await pollMinimaxVideoTask(apiKey!, taskId, pct => {
      send({ status: "generating", pct });
    });

    send({ status: "downloading", pct: 92 });
    const videoRes = await fetch(videoUrl);
    if (!videoRes.ok) throw new Error(`Error descargando vídeo ${videoRes.status}`);
    const buf = Buffer.from(await videoRes.arrayBuffer());
    const { filename, assetUrl } = await saveVideoBuffer(buf, projectId);
    send({ done: true, assetUrl, filename });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error desconocido";
    console.error("[minimax/text2video]", message);
    send({ error: message });
  } finally {
    res.end();
  }
});

// POST /api/minimax/img2video  →  SSE con imageUrl + prompt → assetUrl
app.post("/api/minimax/img2video", async (req, res) => {
  const apiKey = getMinimaxKeyLocal();
  const { imageUrl, prompt = "", durationSeconds = 4, projectId } = req.body as {
    imageUrl?: string; prompt?: string; durationSeconds?: number; projectId?: string;
  };

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();
  const send = (d: Record<string, unknown>) => res.write(`data: ${JSON.stringify(d)}\n\n`);

  if (!imageUrl) { send({ error: "Falta imageUrl" }); res.end(); return; }
  if (!apiKey && !isMinimaxMock()) {
    send({ error: "Falta MINIMAX_API_KEY (configúralo en .env o en Ajustes)" });
    res.end();
    return;
  }

  try {
    if (isMinimaxMock()) {
      const mock = await mockMinimaxVideo((pct, status) => send({ status: status ?? "generating", pct }), projectId);
      send({ done: true, assetUrl: mock.assetUrl, filename: mock.filename });
      res.end();
      return;
    }

    send({ status: "generating", pct: 5 });
    const taskId = await submitMinimaxImg2Video(apiKey!, {
      imageUrl,
      prompt,
      durationSeconds,
    });

    const videoUrl = await pollMinimaxVideoTask(apiKey!, taskId, pct => {
      send({ status: "generating", pct });
    });

    send({ status: "downloading", pct: 92 });
    const videoRes = await fetch(videoUrl);
    if (!videoRes.ok) throw new Error(`Error descargando vídeo ${videoRes.status}`);
    const buf = Buffer.from(await videoRes.arrayBuffer());
    const { filename, assetUrl } = await saveVideoBuffer(buf, projectId);
    send({ done: true, assetUrl, filename });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error desconocido";
    console.error("[minimax/img2video]", message);
    send({ error: message });
  } finally {
    res.end();
  }
});

// POST /api/media/img2video — enruta MiniMax o Higgsfield según Ajustes (con fallback)
app.post("/api/media/img2video", async (req, res) => {
  const { imageUrl, prompt = "", durationSeconds = 6, provider, model, projectId } = req.body as {
    imageUrl?: string;
    prompt?: string;
    durationSeconds?: number;
    provider?: "minimax" | "higgsfield";
    model?: string;
    projectId?: string;
  };
  const send = initSse(res);
  if (!imageUrl) { send({ error: "Falta imageUrl" }); res.end(); return; }

  const resolved = resolveImg2VideoProvider(provider);
  if (resolved === "higgsfield" && !hasHiggsfield() && !isHiggsfieldMock()) {
    send({ error: missingImg2VideoKeyMessage("higgsfield") });
    res.end();
    return;
  }
  if (resolved === "minimax" && !getMinimaxKeyLocal() && !isMinimaxMock()) {
    send({ error: missingImg2VideoKeyMessage("minimax") });
    res.end();
    return;
  }

  try {
    send({ status: "queued", pct: 3, provider: resolved });
    const result = await runImg2Video({
      imageUrl,
      prompt,
      durationSeconds,
      provider,
      model,
      projectId,
      onProgress: (pct, status) => send({ status, pct, provider: resolved }),
    });
    send({ done: true, assetUrl: result.assetUrl, type: "video", provider: result.provider });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al animar imagen";
    console.error("[media/img2video]", message);
    send({ error: message });
  } finally {
    res.end();
  }
});

// ─── Higgsfield AI (text2image, img2video) ───────────────────────────────────
app.post("/api/higgsfield/text2image", async (req, res) => {
  const { prompt, aspectRatio = "16:9", model, projectId } = req.body as { prompt?: string; aspectRatio?: string; model?: string; projectId?: string };
  const send = initSse(res);
  if (!prompt?.trim()) { send({ error: "Falta prompt" }); res.end(); return; }
  if (!hasHiggsfield() && !isHiggsfieldMock()) {
    send({ error: "Falta Higgsfield (KEY_ID:KEY_SECRET en .env o Ajustes)" });
    res.end();
    return;
  }
  try {
    if (isHiggsfieldMock()) {
      const mock = await mockHiggsfieldImage((pct, status) => send({ status, pct }), projectId);
      send({ done: true, assetUrl: mock.assetUrl, type: "image" });
      res.end();
      return;
    }
    send({ status: "queued", pct: 5 });
    const assetUrl = await higgsfieldText2Image(prompt.trim(), aspectRatio, (pct, status) => {
      send({ status, pct });
    }, model, projectId);
    send({ done: true, assetUrl, type: "image" });
  } catch (err: unknown) {
    const message = formatHiggsfieldError(err);
    console.error("[higgsfield/text2image]", message);
    send({ error: message });
  } finally {
    res.end();
  }
});

app.post("/api/higgsfield/img2video", async (req, res) => {
  const { imageUrl, prompt = "", model, projectId } = req.body as { imageUrl?: string; prompt?: string; model?: string; projectId?: string };
  const send = initSse(res);
  if (!imageUrl) { send({ error: "Falta imageUrl" }); res.end(); return; }
  if (!hasHiggsfield() && !isHiggsfieldMock()) {
    send({ error: "Falta Higgsfield (KEY_ID:KEY_SECRET en .env o Ajustes)" });
    res.end();
    return;
  }
  try {
    if (isHiggsfieldMock()) {
      const mock = await mockHiggsfieldVideo((pct, status) => send({ status, pct }), projectId);
      send({ done: true, assetUrl: mock.assetUrl, type: "video" });
      res.end();
      return;
    }
    send({ status: "uploading", pct: 5 });
    const assetUrl = await higgsfieldImg2Video(imageUrl, prompt, (pct, status) => {
      send({ status, pct });
    }, model, projectId);
    send({ done: true, assetUrl, type: "video" });
  } catch (err: unknown) {
    const message = formatHiggsfieldError(err);
    console.error("[higgsfield/img2video]", message);
    send({ error: message });
  } finally {
    res.end();
  }
});

// ─── HeyGen (avatares que hablan) ────────────────────────────────────────────
app.get("/api/heygen/avatars", async (req, res) => {
  if (isHeygenMock()) { res.json(mockHeygenAvatars()); return; }
  if (!hasHeygen()) { res.status(400).json({ error: HEYGEN_MISSING_KEY }); return; }
  try {
    const ownership = req.query.ownership === "public" ? "public" : "private";
    const token = typeof req.query.token === "string" ? req.query.token : undefined;
    res.json(await listHeygenAvatars({ ownership, token }));
  } catch (err: unknown) {
    res.status(502).json({ error: err instanceof Error ? err.message : "Error al listar avatares de HeyGen" });
  }
});

app.get("/api/heygen/voices", async (req, res) => {
  if (isHeygenMock()) { res.json(mockHeygenVoices()); return; }
  if (!hasHeygen()) { res.status(400).json({ error: HEYGEN_MISSING_KEY }); return; }
  try {
    const type = req.query.type === "private" ? "private" : "public";
    const language = typeof req.query.language === "string" ? req.query.language : undefined;
    const gender = req.query.gender === "male" || req.query.gender === "female" ? req.query.gender : undefined;
    const token = typeof req.query.token === "string" ? req.query.token : undefined;
    res.json(await listHeygenVoices({ type, language, gender, token }));
  } catch (err: unknown) {
    res.status(502).json({ error: err instanceof Error ? err.message : "Error al listar voces de HeyGen" });
  }
});

// GET /api/heygen/account — comprueba la key guardada y devuelve el saldo si la cuenta lo expone
app.get("/api/heygen/account", async (_req, res) => {
  if (isHeygenMock()) { res.json({ ok: true, billingType: "mock", remainingBalance: null, currency: null }); return; }
  if (!hasHeygen()) { res.status(400).json({ ok: false, error: HEYGEN_MISSING_KEY }); return; }
  try {
    res.json({ ok: true, ...(await getHeygenAccount()) });
  } catch (err: unknown) {
    res.status(502).json({ ok: false, error: err instanceof Error ? err.message : "No se pudo comprobar la cuenta de HeyGen" });
  }
});

// POST /api/heygen/avatar — guion + avatar + voz → vídeo en los assets del proyecto (SSE)
app.post("/api/heygen/avatar", async (req, res) => {
  const { script, avatarId, voiceId, aspectRatio, resolution, speed, engine, backgroundColor, title, projectId } = req.body as {
    script?: string; avatarId?: string; voiceId?: string; aspectRatio?: string; resolution?: string;
    speed?: number; engine?: string; backgroundColor?: string; title?: string; projectId?: string;
  };
  const send = initSse(res);
  if (!script?.trim()) { send({ error: "Escribe el guion que dirá el avatar" }); res.end(); return; }
  if (!hasHeygen() && !isHeygenMock()) { send({ error: HEYGEN_MISSING_KEY }); res.end(); return; }
  try {
    if (isHeygenMock()) {
      const mock = await mockHeygenVideo((pct, status) => send({ status, pct }), projectId);
      send({ done: true, assetUrl: mock.assetUrl, type: "video", videoId: mock.videoId });
      return;
    }
    const result = await generateHeygenAvatar(
      { script, avatarId: avatarId ?? "", voiceId: voiceId ?? "", aspectRatio, resolution, speed, engine, backgroundColor, title },
      {
        projectId,
        onProgress: (pct, status) => send({ status, pct }),
        onSubmitted: videoId => send({ videoId }),
      },
    );
    send({ done: true, assetUrl: result.assetUrl, type: "video", videoId: result.videoId });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al generar el avatar";
    console.error("[heygen/avatar]", message);
    send({ error: message, ...(err instanceof HeygenPendingError ? { pending: true, videoId: err.videoId } : {}) });
  } finally {
    res.end();
  }
});

// POST /api/heygen/resume — recupera un vídeo ya encargado (espera cortada, recarga del editor) sin volver a generarlo
app.post("/api/heygen/resume", async (req, res) => {
  const { videoId, projectId } = req.body as { videoId?: string; projectId?: string };
  const send = initSse(res);
  if (!videoId?.trim()) { send({ error: "Falta videoId" }); res.end(); return; }
  if (!hasHeygen() && !isHeygenMock()) { send({ error: HEYGEN_MISSING_KEY }); res.end(); return; }
  try {
    if (isHeygenMock()) {
      const mock = await mockHeygenVideo((pct, status) => send({ status, pct }), projectId);
      send({ done: true, assetUrl: mock.assetUrl, type: "video", videoId });
      return;
    }
    const assetUrl = await resumeHeygenVideo(videoId.trim(), (pct, status) => send({ status, pct }), projectId);
    send({ done: true, assetUrl, type: "video", videoId });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Error al recuperar el avatar";
    console.error("[heygen/resume]", message);
    send({ error: message, ...(err instanceof HeygenPendingError ? { pending: true, videoId: err.videoId } : {}) });
  } finally {
    res.end();
  }
});

// ─── UI compilada (npm start) ────────────────────────────────────────────────
// Con SERVE_EDITOR=1 el servidor sirve dist-editor/ en / (un solo puerto, sin Vite).
const DIST_EDITOR = path.join(ROOT, "dist-editor");
if (process.env.SERVE_EDITOR === "1" && fs.existsSync(path.join(DIST_EDITOR, "index.html"))) {
  app.use(express.static(DIST_EDITOR));
  app.get(/^(?!\/api\/|\/uploads\/|\/renders\/|\/user-assets\/|\/project-assets\/|\/project-renders\/|\/brand-assets\/).*/, (_req, res) => {
    res.sendFile(path.join(DIST_EDITOR, "index.html"));
  });
}

// ─── Manejo global de errores ────────────────────────────────────────────────
// Middleware de error de Express (debe ir después de todas las rutas).
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Express identifica el middleware de error por su aridad (4 args)
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error("[server] error no controlado en ruta:", message);
  if (res.headersSent) return;
  const status = typeof err === "object" && err !== null && "status" in err && typeof (err as { status: unknown }).status === "number"
    ? (err as { status: number }).status
    : 500;
  res.status(status).json({ error: message });
});

process.on("unhandledRejection", (reason) => {
  console.error("[server] unhandledRejection:", reason instanceof Error ? reason.stack ?? reason.message : reason);
});
process.on("uncaughtException", (err) => {
  console.error("[server] uncaughtException:", err.stack ?? err.message);
});

// ─── Inicio ───────────────────────────────────────────────────────────────────
const server = app.listen(PORT, HOST, () => {
  warmupWhisper();
  const whisper = getWhisperStatus();
  const ffmpeg = getFfmpegStatus();
  console.log(`🤖 Servidor IA → http://${HOST}:${PORT}${process.env.SERVE_EDITOR === "1" ? "  (UI incluida — abre esta URL)" : ""}`);
  console.log(`   Subtítulos:         Whisper local (sin API key)`);
  console.log(`   Whisper:            ${whisper.modelReady ? "✅ modelo listo" : "⬇️  se descargará al transcribir (~465 MB)"}`);
  console.log(`   ffmpeg:             ${ffmpeg.available ? `✅ ${ffmpeg.path}` : `⚠️  no instalado — ${ffmpeg.installHint}`}`);
  const ps = getAiProviderStatus();
  const customCreds = getProviderCreds("custom");
  console.log(`   Claude: ${ps.hasClaude ? "✅" : "—"} · OpenAI: ${ps.hasOpenAI ? "✅" : "—"} · MiniMax: ${ps.hasMinimax ? `✅ (${getMinimaxConfig().text2videoModel})` : "—"} · ${customCreds.name}: ${ps.hasCustom ? `✅ ${customCreds.baseUrl}` : "—"}`);
  console.log(`   Proveedor texto IA: ${getAiTextProvider()} ${ps.ready ? "(listo)" : "(⚠️ sin configurar — ⚙ Ajustes → IA)"}`);
  console.log(`   Higgsfield:         ${hasHiggsfield() ? "✅" : "—"}`);
  console.log(`   HeyGen:             ${hasHeygen() ? "✅" : "—"}`);
  console.log(`   Preparando bundle en background...`);
});

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(`❌ El puerto ${PORT} ya está en uso. Cierra la otra instancia o arranca con PORT=<otro> npm run dev`);
  } else {
    console.error("❌ No se pudo arrancar el servidor:", err.message);
  }
  process.exit(1);
});
