import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Player, PlayerRef } from "@remotion/player";
import { DynamicSequence, Clip, ClipType, ClipTransform } from "../compositions/DynamicSequence";
import { ContextMenu } from "./ContextMenu";
import { CanvasOverlay } from "./CanvasOverlay";
import { ClipDesignModal } from "./ClipDesignModal";
import { ProjectHome, type NewProjectTemplate } from "./ProjectHome";
import { WorkspaceSetup } from "./WorkspaceSetup";
import { UpdateBanner } from "./UpdateBanner";
import { useProjectEvents } from "./hooks/useProjectEvents";
import { runTimelineTool } from "./actions/timelineTools";
import { estimateWords, markEmphasis, type TimedWord } from "../utils/wordTiming";
import { DEFAULT_MOTION_STYLE_ID, resolveMotionStyle } from "../registry/motionStyle";
import { UpdateModal } from "./UpdateModal";
import { useUpdateCheck } from "./useUpdateCheck";
import { NewProjectModal } from "./NewProjectModal";
import { readApiJson, checkServerReady } from "./apiClient";
import {
  type CustomElement,
  loadCustomElements,
  addCustomElement,
  deleteCustomElement,
  updateCustomElement,
  replaceCustomElement,
  duplicateCustomElement,
  mergeCustomElements,
  exportCustomElementsPayload,
  parseCustomElementsImport,
  parseProjectFile,
  buildProjectFile,
} from "./customElements";
import { installTemplateElements, type StarterTemplateId } from "./starterTemplates";
import { ElementPackPasteModal } from "./ElementPackPasteModal";
import {
  fetchElementPacksFromServer,
  importElementPacksJson,
  packsToCustomElements,
  persistCustomElement,
  deleteElementPackFromServer,
} from "./elementSync";
import { newElementId } from "../registry/elementPack";
import {
  CLIP_META,
  TRANSFORM_TYPES,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSFORMS,
  getClipTransform,
  withDefaultTransform,
  blockSummary,
} from "../registry";
import { prepareClipsForExport } from "../compositions/normalizeClipsForRender";
import {
  type CaptionStyle,
  type TranscribeSegment,
  generateCaptionClips,
  generateWordCaptionClips,
  resyncCaptions,
  resolveServerTranscribeUrl,
  resolveVideoFileForTranscribe,
} from "./utils/captions";
import { OnboardingTip, useOnboardingTip } from "./OnboardingTip";
import { ResolutionPicker } from "./components/ResolutionPicker";
import {
  DEFAULT_RENDER_PRESET_ID,
  resolveRenderPreset,
} from "./utils/renderPresets";
import { useEditorLayout } from "./useEditorLayout";
import { LayoutExpandTab, LayoutResizeZone } from "./LayoutResize";

import { Inspector } from "./components/Inspector";
import { Transport } from "./components/Transport";
import { ShortcutsOverlay } from "./components/ShortcutsOverlay";
import { FirstRunWizard, type FirstRunKeys } from "./components/modals/FirstRunWizard";
import { useEditorBrand } from "./brandStore";
import { SettingsPanel } from "./components/modals/SettingsPanel";
import { SaveElementModal } from "./components/modals/SaveElementModal";
import { BatchExportModal } from "./components/modals/BatchExportModal";
import { ElementEditorModal } from "./components/modals/ElementEditorModal";
import { LeftPanel } from "./components/LeftPanel";
import type { ChatProposalActions, ChatProposalState } from "./components/ia/ChatAgentPanel";
import { applyEditProposal } from "./actions/editProposal";
import { buildProposalOverlay } from "./actions/proposalView";
import { readSseStream } from "./components/ia/readSse";
import { IconBack, IconExport, IconKeyboard, IconMore, IconSave, IconSettings } from "./components/EditorIcons";
import {
  ClipHistory,
  SetClipsCommand,
  PatchClipsCommand,
  buildClipPatches,
  cloneClips,
  computeDuplicateClip,
  computeDeleteClips,
  computeSplitClip,
} from "./actions";
import { Timeline } from "./components/Timeline";

import {
  FPS, MIN_CLIP_FRAMES, STORAGE_KEY, uid,
  calcTotal, fmtTime, DEFAULT_TRACK_NAMES,
  parseTrackNames, trackNamesToRecord,
} from "./utils/constants";
import {
  getVideoDurationFromFile, getVideoDurationFromUrl, getAudioDurationFromUrl,
  upsertMainVideo, reflowAfterVideoChange,
  clipsHaveEphemeralBlobs, projectEndFrame,
} from "./utils/videoUtils";
import {
  type ProjectScene,
  normalizeProjectScenes,
  syncSceneClips,
  createScene,
  duplicateScene,
  createLessonScenes,
  flattenScenesForExport,
} from "./utils/scenes";
import { handleEditorKeydown, type EditorKeyContext, type KeybindingMap } from "./actions/keybindings";
import { type StickerPreset } from "../elements/stickerCatalog";
import {
  toggleTransformKeyframe,
  syncTransformKeyframeValue,
  getLocalFrame,
  setKeyframeEasingAt,
} from "./utils/keyframes";
import type { AnimatableTransformPath } from "../compositions/keyframeResolve";
import type { LayerEase } from "../compositions/motionLayers";
import { extractWaveformFromMediaUrl, waveformCacheKey } from "./utils/videoWaveform";
import {
  canInsertTransitionAfter,
  insertTransitionAtCut,
  resyncTransitions,
  type TransitionSubtipo,
} from "./utils/clipTransitions";
import { TRANS } from "../registry/chipOptions";
import { makeClips, makeBlankClips } from "./utils/clipUtils";
import {
  proposedToClip, isCustomElementArray, montarProposalsToClips, apiBloquesToProposed,
  type ProposedBlock, type MontarProyectoProposal,
} from "./utils/proposedBlocks";
import type { Skill } from "../registry/skills";
import {
  loadProjects, mergeProjectLists,
  type SavedProject, type ApiProjectSummary, type LoadedProjectData, type ProjectChat,
} from "./utils/projectStorage";
import {
  type TimelineBookmark,
  type TrackStateMap,
  parseTrackState,
  trackStateToRecord,
  parseBookmarks,
  clipsForRenderWithTrackState,
  toggleBookmarkAtFrame,
  updateBookmark,
  toggleTrackFlag,
  loadRipplePreference,
  saveRipplePreference,
  applyClipPatchesWithRipple,
  applyTrimWithRipple,
  buildSeparatedAudioClip,
  pickSeparatedAudioTrack,
  resyncSeparatedAudio,
} from "./utils/timelineExtras";
import { computeSilenceRemoval, sourceSilencesToFrameRanges } from "./utils/silenceRemoval";

// ─── Tipos locales ─────────────────────────────────────────────────────────────
type ExportStatus = "idle" | "bundling" | "rendering" | "listo" | "error";

type ClipWithTransform = Clip & { transform?: ClipTransform };

function formatSaveAge(seconds: number): string {
  if (seconds < 10) return "Guardado ahora";
  if (seconds < 60) return `Guardado hace ${seconds} s`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `Guardado hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  return `Guardado hace ${hours} h`;
}

type SaveStatus = "saved" | "unsaved" | "saving";

type RecoveryBannerState = {
  id: string;
  dir: string;
  name: string;
  clips: Clip[];
  scenes?: { id: string; name: string; clips: Clip[] }[];
  activeSceneId?: string;
  customElements?: CustomElement[];
  trackNames?: Record<string, string>;
  trackState?: Record<string, { muted?: boolean; hidden?: boolean }>;
  bookmarks?: TimelineBookmark[];
  renderPresetId?: string;
  skills?: Skill[];
  aiContext?: string;
  chat?: ProjectChat;
  motionStyle?: { preset: string };
};

// ─── Componentes principales importados ──────────────────────────────────────
// (Inspector, Transport, Timeline, LeftPanel, IAPanel, SaveElementModal,
//  ElementEditorModal, SettingsPanel, FirstRunWizard están en ./components)

const SAVEABLE_AS_ELEMENT: ClipType[] = [
  "custom", "textbox", "shape", "sticker", "statbar", "cta", "countdown",
  "quote", "bulletlist", "steps", "badge", "compare", "pricing", "iconrow", "profile", "barchart", "alert", "milestones", "modulecard",
  "text", "lowerthird", "overlay", "typewriter", "countup", "colorbg", "imageoverlay", "watermark", "transition", "freeblock",
];

// ─── App principal ─────────────────────────────────────────────────────────────
export const EditorApp: React.FC = () => {
  const [screen, setScreen] = useState<"home" | "editor">("home");
  const [projectName, setProjectName] = useState("");
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeProjectDir, setActiveProjectDir] = useState<string | null>(null);
  const [workspaceDir, setWorkspaceDir] = useState("");
  const [needsWorkspaceSetup, setNeedsWorkspaceSetup] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<NewProjectTemplate | null>(null);
  const updateCheck = useUpdateCheck(true);
  const [showUpdateModal, setShowUpdateModal] = useState(false);

  const [clips, setClips]           = useState<Clip[]>([]);
  /** Congela los clips del Player mientras se arrastra en la timeline */
  const [playerFrozen, setPlayerFrozen] = useState(false);
  const frozenClipsRef = useRef<Clip[]>([]);
  const currentFrameRef = useRef(0);
  const isPlayingRef = useRef(false);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const clipHistoryRef = useRef(new ClipHistory());
  const clipsRef      = useRef<Clip[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; clipId: string } | null>(null);
  const styleClipboardRef = useRef<{ props: Record<string, unknown>; transform?: ClipTransform } | null>(null);
  const [renderPresetId, setRenderPresetId] = useState(DEFAULT_RENDER_PRESET_ID);
  const renderPreset = resolveRenderPreset(renderPresetId);
  const [isPlaying, setIsPlaying]   = useState(false);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [speed, setSpeed]           = useState(1);
  const [videoFile, setVideoFile]   = useState<File|null>(null);
  const [serverVideoUrl, setServerVideoUrl] = useState<string|null>(null);
  const [transcription, setTranscription] = useState<{ texto: string; segmentos: TranscribeSegment[]; palabras?: TimedWord[] } | null>(null);
  const [captionStyle, setCaptionStyle] = useState<CaptionStyle>("lowerthird");
  const [pendingCaptions, setPendingCaptions] = useState<Clip[] | null>(null);
  const [transcribeBusy, setTranscribeBusy] = useState(false);
  const [transcribeError, setTranscribeError] = useState<string | null>(null);
  const [generarProyectoBusy, setGenerarProyectoBusy] = useState(false);
  const [removeSilencesBusy, setRemoveSilencesBusy] = useState(false);
  const [normalizingClipId, setNormalizingClipId] = useState<string | null>(null);
  const [hasAiTextKey, setHasAiTextKey] = useState(true);
  const [exportStatus, setExportStatus] = useState<ExportStatus>("idle");
  const [exportPct, setExportPct]   = useState(0);
  // Alcance de exportación (T08 item 4 / T11 item 2): antes "Exportar MP4"
  // exportaba SIEMPRE solo la escena activa, en silencio, sin ninguna forma de
  // elegir ni ningún aviso de que las demás escenas quedaban fuera — un
  // proyecto con varias escenas (p.ej. la plantilla Lección) podía exportar
  // solo un cuarto del vídeo sin que el usuario lo supiera. Por defecto sigue
  // exportando solo la escena activa (mismo comportamiento de siempre); el
  // selector solo aparece cuando de verdad hay más de una escena entre las que elegir.
  const [exportScope, setExportScope] = useState<"scene" | "project">("scene");
  const [projects, setProjects]     = useState<SavedProject[]>(loadProjects);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [secondsSinceSave, setSecondsSinceSave] = useState(0);
  const [recoveryBanner, setRecoveryBanner] = useState<RecoveryBannerState | null>(null);
  const [autoSaveEnabled, setAutoSaveEnabled] = useState(true);
  const [autoSaveIntervalMs, setAutoSaveIntervalMs] = useState(30_000);
  const defaultResolutionRef = useRef(DEFAULT_RENDER_PRESET_ID);
  const clipsDirtyRef = useRef(false);
  // Revisión de project.json con la que se abrió/guardó; `diskDirtyRef` indica
  // cambios aún no escritos en project.json (el autoguardado no cuenta).
  const knownRevisionRef = useRef<string | null>(null);
  // Revisiones que este editor ya ha visto (las que cargó y las de sus guardados).
  // Las huellas no tienen orden: un aviso con una de estas es antiguo o propio, no un cambio externo.
  const seenRevisionsRef = useRef(new Set<string>());
  const pendingRevisionRef = useRef<string | null>(null);
  const diskDirtyRef = useRef(false);
  const savingRef = useRef(false);
  const [externalChange, setExternalChange] = useState(false);
  // Capa elegida con doble clic en el lienzo (`at` permite volver a pedir la misma).
  const [focusedLayer, setFocusedLayer] = useState<{ clipId: string; target: string; at: number } | null>(null);
  // Dirección de arte del movimiento (se guarda con el proyecto).
  const [motionStyleId, setMotionStyleId] = useState<string>(DEFAULT_MOTION_STYLE_ID);
  const motionStyleIdRef = useRef<string>(DEFAULT_MOTION_STYLE_ID);
  const customElementsRef = useRef<CustomElement[]>([]);
  const trackNamesRef = useRef<Record<number, string>>({ ...DEFAULT_TRACK_NAMES });
  const trackStateRef = useRef<TrackStateMap>({});
  const bookmarksRef = useRef<TimelineBookmark[]>([]);
  const keybindingsRef = useRef<KeybindingMap>({});
  const renderPresetIdRef = useRef(DEFAULT_RENDER_PRESET_ID);
  const projectSkillsRef = useRef<Skill[]>([]);

  // ─── MiniMax M3 additions ──────────────────────────────────────────────────
  const [trackNames, setTrackNames]         = useState<Record<number, string>>(() => ({ ...DEFAULT_TRACK_NAMES }));
  const [trackState, setTrackState]         = useState<TrackStateMap>({});
  const [bookmarks, setBookmarks]           = useState<TimelineBookmark[]>([]);
  const [scenes, setScenes]                 = useState<ProjectScene[]>([]);
  const [activeSceneId, setActiveSceneId]   = useState("");
  const scenesRef = useRef<ProjectScene[]>([]);
  const activeSceneIdRef = useRef("");
  const [rippleEditing, setRippleEditing]   = useState(() => loadRipplePreference());
  const [showShortcuts, setShowShortcuts]   = useState(false);
  const [showSettings, setShowSettings]     = useState(false);
  const [showBatchExport, setShowBatchExport] = useState(false);
  const [showMoreMenu, setShowMoreMenu]     = useState(false);
  const [isFullscreen, setIsFullscreen]     = useState(false);
  const [showWizard, setShowWizard]         = useState(false);
  const [wizardDone, setWizardDone]         = useState(true);
  const [waveformCache, setWaveformCache]   = useState<Record<string, number[]>>({});
  const [customElements, setCustomElements] = useState<CustomElement[]>(() => loadCustomElements());
  const [projectSkills, setProjectSkills] = useState<Skill[]>([]);
  // Memoria/contexto de IA del proyecto (editable) + historial de chat, persistidos en project.json
  const [aiContext, setAiContext] = useState("");
  const aiContextRef = useRef("");
  const chatRef = useRef<ProjectChat>({ entries: [], conversation: [] });
  const [systemElements, setSystemElements] = useState<CustomElement[]>([]);
  const [showElementPasteModal, setShowElementPasteModal] = useState(false);
  const allElementLibrary = useMemo(
    () => [...systemElements, ...customElements],
    [systemElements, customElements],
  );

  useEffect(() => {
    if (screen !== "editor") return;
    fetchElementPacksFromServer()
      .then(data => {
        setSystemElements(packsToCustomElements(data.system));
        if (data.user.length > 0) {
          setCustomElements(mergeCustomElements(packsToCustomElements(data.user)));
        }
      })
      .catch(() => {
        /* localStorage fallback */
      });
  }, [screen]);
  const [saveElementModal, setSaveElementModal] = useState<Clip | null>(null);
  const [editingElement, setEditingElement] = useState<CustomElement | null>(null);
  const [designClip, setDesignClip] = useState<Clip | null>(null);
  const [toast, setToast] = useState<string | null>(null);


  const playerRef = useRef<PlayerRef>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);

  const totalFrames = useMemo(() => calcTotal(clips), [clips]);
  // ── Propuesta pendiente de la IA: se pinta en timeline y lienzo sin aplicarse ──
  const [aiProposalRaw, setAiProposal] = useState<ChatProposalState | null>(null);
  const proposalActionsRef = useRef<ChatProposalActions | null>(null);
  const [iaChatOpenSignal, setIaChatOpenSignal] = useState(0);
  const [leftShowsIa, setLeftShowsIa] = useState(false);
  /** En el lienzo: true = cómo quedaría con la propuesta; false = el timeline tal como está. */
  const [viewProposal, setViewProposal] = useState(true);
  const iaScope = `${activeProjectId ?? "no-project"}/${activeSceneId ?? "scene"}`;
  const aiProposal = aiProposalRaw && aiProposalRaw.scope === iaScope && aiProposalRaw.count > 0 ? aiProposalRaw : null;
  const aiProposalId = aiProposal?.proposal.id;
  useEffect(() => { setViewProposal(true); }, [aiProposalId]);
  // Al abrir un proyecto o cambiar de escena, la propuesta guardada con el chat vuelve a verse aunque el chat esté cerrado.
  useEffect(() => {
    const draft = chatRef.current?.drafts?.[iaScope];
    setAiProposal(draft
      ? { proposal: draft.proposal, scope: iaScope, count: draft.proposal.operations.length, total: draft.proposal.operations.length }
      : null);
  }, [iaScope]);
  const proposalOverlay = useMemo(
    () => aiProposal ? buildProposalOverlay(aiProposal.proposal) : null,
    [aiProposal],
  );
  /** Timeline resultante de la propuesta; null si choca con una edición manual posterior. */
  const proposalClips = useMemo(() => {
    if (!aiProposal) return null;
    try { return applyEditProposal(aiProposal.proposal, iaScope, clips); }
    catch { return null; }
  }, [aiProposal, iaScope, clips]);
  const showingProposal = !!proposalClips && viewProposal;

  const clipsForPreview = useMemo(
    () => clipsForRenderWithTrackState(
      playerFrozen ? frozenClipsRef.current : showingProposal ? proposalClips! : clips,
      trackState,
    ),
    [clips, trackState, playerFrozen, showingProposal, proposalClips],
  );
  const playerTotalFrames = useMemo(
    () => calcTotal(clipsForPreview),
    [clipsForPreview],
  );
  const editorBrand = useEditorBrand();
  const playerInputProps = useMemo(
    () => ({ clips: clipsForPreview, totalFrames: playerTotalFrames, brand: editorBrand }),
    [clipsForPreview, playerTotalFrames, editorBrand],
  );

  useEffect(() => { currentFrameRef.current = currentFrame; }, [currentFrame]);
  useEffect(() => { isPlayingRef.current = isPlaying; }, [isPlaying]);
  const previewTip = useOnboardingTip("preview-start", screen === "editor" && clips.length === 0);
  const {
    layout,
    cssVars,
    leftWidth: leftPanelWidth,
    bottomRow,
    setLeftWidth,
    setRightWidth,
    setBottomHeight,
    toggleLeftCollapsed,
    toggleRightCollapsed,
    toggleBottomMinimized,
    resetLayout,
    resetLeftWidth,
    resetRightWidth,
    resetBottomHeight,
  } = useEditorLayout(leftShowsIa);
  const timelineTip = useOnboardingTip("timeline", screen === "editor" && clips.length > 0 && !layout.bottomMinimized);
  const previewAspect = renderPreset.width / renderPreset.height;
  const previewCanvasStyle = useMemo(() => ({
    position: "relative" as const,
    aspectRatio: `${renderPreset.width}/${renderPreset.height}`,
    maxWidth: `min(100%, calc((100vh - 44px - ${bottomRow}px - 52px) * ${previewAspect}))`,
  }), [renderPreset.width, renderPreset.height, previewAspect, bottomRow]);
  const selectedClip = useMemo(() => {
    if (selectedIds.size !== 1) return null;
    const id = [...selectedIds][0];
    return clips.find(c => c.id === id) ?? null;
  }, [clips, selectedIds]);

  const selectedVideoClip = selectedClip?.type === "video" ? selectedClip : null;

  const projectContextStr = useMemo(() => {
    const trackCounts: Record<number, number> = {};
    for (const c of clips) {
      trackCounts[c.track] = (trackCounts[c.track] ?? 0) + 1;
    }
    const parts: string[] = [`Duración: ${(totalFrames / FPS).toFixed(0)}s`];
    if (trackCounts[0]) parts.push(`${trackCounts[0]} clip(s) vídeo`);
    const graficos = (trackCounts[2] ?? 0) + (trackCounts[3] ?? 0);
    if (graficos > 0) parts.push(`${graficos} gráfico(s)`);
    if (transcription) parts.push("transcripción disponible");
    if (bookmarks.length > 0) {
      parts.push(`${bookmarks.length} marcador(es): ${bookmarks.map(b => `${(b.frame / FPS).toFixed(0)}s${b.label ? ` (${b.label})` : ""}`).join(", ")}`);
    }
    return parts.join(" · ");
  }, [clips, totalFrames, transcription, bookmarks]);

  const sceneContextForIa = useMemo(() => {
    if (scenes.length <= 1) return undefined;
    const active = scenes.find(s => s.id === activeSceneId) ?? scenes[0];
    const sceneDurationSec = (sceneClips: Clip[]) =>
      sceneClips.reduce((max, c) => Math.max(max, (c.startFrame + c.durationFrames) / FPS), 0);
    return {
      activeName: active?.name ?? "Principal",
      scenes: scenes.map(s => {
        const sceneClips = s.id === activeSceneId ? clips : s.clips;
        return {
          name: s.name,
          durationSec: Math.round(sceneDurationSec(sceneClips) * 10) / 10,
          clipCount: sceneClips.length,
        };
      }),
    };
  }, [scenes, activeSceneId, clips]);

  const selectSingle = useCallback((id: string) => {
    setSelectedIds(new Set([id]));
  }, []);

  const selectToggle = useCallback((id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  // ─── Workspace ─────────────────────────────────────────────────────────────
  const loadWorkspace = useCallback(async () => {
    try {
      const res = await fetch("/api/workspace");
      const data = await readApiJson<{
        workspaceDir?: string;
        needsSetup?: boolean;
      }>(res);
      if (!res.ok) throw new Error("No se pudo leer la carpeta de trabajo");
      if (data.workspaceDir) setWorkspaceDir(data.workspaceDir);
      setNeedsWorkspaceSetup(!!data.needsSetup);
      setServerError(null);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Servidor no disponible";
      setServerError(msg);
      setNeedsWorkspaceSetup(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
    void checkServerReady().then(r => {
      if (!r.ok) setServerError(r.reason);
    });
  }, [loadWorkspace]);

  const activateProjectSession = useCallback(async (id: string) => {
    try {
      const res = await fetch("/api/project/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      if (res.ok) {
        const data = await res.json() as { dir?: string };
        if (data.dir) setActiveProjectDir(data.dir);
      }
    } catch { /* sesión local */ }
  }, []);

  const defaultWorkspaceSuggestion = useMemo(() => {
    if (workspaceDir) return workspaceDir;
    return "~/AIEditor";
  }, [workspaceDir]);

  // ─── First-run wizard (C6) ─────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    fetch("/api/status")
      .then(r => r.json())
      .then(s => {
        if (cancelled) return;
        if (s.firstRun === true) { setShowWizard(true); setWizardDone(false); }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // ─── Preferencias de usuario (auto-save) ───────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    fetch("/api/config")
      .then(r => r.json())
      .then((cfg: {
        preferences?: { autoSave?: boolean; autoSaveIntervalMs?: number; defaultResolution?: string; keybindings?: KeybindingMap };
        hasAnthropic?: boolean;
        hasOpenAI?: boolean;
        hasMinimax?: boolean;
        hasCustom?: boolean;
        textProviderReady?: boolean;
      }) => {
        if (cancelled) return;
        setAutoSaveEnabled(cfg.preferences?.autoSave ?? true);
        setAutoSaveIntervalMs(cfg.preferences?.autoSaveIntervalMs ?? 30_000);
        defaultResolutionRef.current = cfg.preferences?.defaultResolution ?? "1080p";
        keybindingsRef.current = cfg.preferences?.keybindings ?? {};
        setHasAiTextKey(cfg.textProviderReady ?? !!(cfg.hasAnthropic || cfg.hasOpenAI || cfg.hasMinimax || cfg.hasCustom));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // ─── Fullscreen Escape (F1) ────────────────────────────────────────────────
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);

  // ─── Waveform fetching (audio assets + audio embebido en vídeo) ───────────
  useEffect(() => {
    if (screen !== "editor") return;
    const pending = clips.filter(c => {
      if (c.type !== "audio" && c.type !== "video") return false;
      const src = (c.props.src || c.props.serverSrc) as string | undefined;
      if (!src) return false;
      return !waveformCache[waveformCacheKey(src)];
    });
    if (pending.length === 0) return;
    const controller = new AbortController();
    (async () => {
      for (const clip of pending) {
        const url = (clip.props.src || clip.props.serverSrc) as string;
        const key = waveformCacheKey(url);
        if (clip.type === "audio" && url.includes("/user-assets/audio/")) {
          const filename = url.split("/").pop();
          if (!filename) continue;
          try {
            const res = await fetch(`/api/assets/waveform/${encodeURIComponent(filename)}`, { signal: controller.signal });
            if (res.ok) {
              const data = await res.json() as { samples: number[] };
              setWaveformCache(prev => ({ ...prev, [key]: data.samples }));
              continue;
            }
          } catch { /* fallback abajo */ }
        }
        try {
          const samples = await extractWaveformFromMediaUrl(url);
          if (samples && !controller.signal.aborted) {
            setWaveformCache(prev => ({ ...prev, [key]: samples }));
          }
        } catch { /* ignorar */ }
      }
    })();
    return () => controller.abort();
  }, [clips, waveformCache, screen]);

  // ─── Eventos del Player ────────────────────────────────────────────────────
  const attachPlayerListeners = useCallback(() => {
    const p = playerRef.current;
    if (!p) return undefined;
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onFrame = (e: { detail: { frame: number } }) => setCurrentFrame(e.detail.frame);
    p.addEventListener("play", onPlay);
    p.addEventListener("pause", onPause);
    p.addEventListener("ended", onPause);
    p.addEventListener("frameupdate", onFrame);
    return () => {
      p.removeEventListener("play", onPlay);
      p.removeEventListener("pause", onPause);
      p.removeEventListener("ended", onPause);
      p.removeEventListener("frameupdate", onFrame);
    };
  }, []);

  useEffect(() => {
    if (screen !== "editor") return;
    let cleanup: (() => void) | undefined;
    const id = requestAnimationFrame(() => { cleanup = attachPlayerListeners(); });
    return () => {
      cancelAnimationFrame(id);
      cleanup?.();
    };
  }, [screen, attachPlayerListeners, renderPreset.width, renderPreset.height]);

  // Fallback: sincronizar playhead mientras reproduce
  useEffect(() => {
    if (screen !== "editor" || !isPlaying) return;
    let raf = 0;
    const tick = () => {
      const frame = playerRef.current?.getCurrentFrame();
      if (typeof frame === "number") setCurrentFrame(frame);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [screen, isPlaying]);

  // ─── Seek ─────────────────────────────────────────────────────────────────
  const seekTo = useCallback((f: number) => {
    const frame = Math.max(0, Math.min(totalFrames - 1, Math.round(f)));
    currentFrameRef.current = frame;
    setCurrentFrame(frame);
    playerRef.current?.seekTo(frame);
  }, [totalFrames]);

  // Clampear playhead si la duración del proyecto se acorta
  useEffect(() => {
    if (screen !== "editor") return;
    const max = Math.max(0, totalFrames - 1);
    if (currentFrameRef.current > max) {
      seekTo(max);
    }
  }, [screen, totalFrames, seekTo]);

  const togglePlay = useCallback(() => {
    if (playerRef.current?.isPlaying()) playerRef.current.pause();
    else playerRef.current?.play();
  }, []);

  const enterEditor = useCallback((
    newClips: Clip[],
    name: string,
    projectId: string | null = null,
    projectDir: string | null = null,
    meta?: LoadedProjectData,
  ) => {
    const scenePack = normalizeProjectScenes({
      clips: newClips,
      scenes: meta?.scenes,
      activeSceneId: meta?.activeSceneId,
    });
    scenesRef.current = scenePack.scenes.map(s => ({
      ...s,
      clips: s.clips.map(c => withDefaultTransform(c)),
    }));
    activeSceneIdRef.current = scenePack.activeSceneId;
    setScenes(scenesRef.current);
    setActiveSceneId(scenePack.activeSceneId);

    const normalized = (scenePack.activeClips.length ? scenePack.activeClips : newClips)
      .map(c => withDefaultTransform(c));
    clipHistoryRef.current = new ClipHistory();
    clipHistoryRef.current.reset(normalized);
    setHistoryIndex(-1);
    clipsRef.current = normalized;
    setClips(normalized);
    setPlayerFrozen(false);
    setSelectedIds(new Set());
    setVideoFile(null);
    setServerVideoUrl(null);
    setTranscription(null);
    setPendingCaptions(null);
    setTranscribeError(null);
    setCurrentFrame(0);
    setProjectName(name);
    setActiveProjectId(projectId);
    setActiveProjectDir(projectDir);
    if (meta) {
      setCustomElements(isCustomElementArray(meta.customElements) ? meta.customElements : []);
      setTrackNames(parseTrackNames(meta.trackNames));
      setTrackState(parseTrackState(meta.trackState));
      setBookmarks(parseBookmarks(meta.bookmarks));
      setRenderPresetId(meta.renderPresetId ?? "1080p");
      const skills = Array.isArray(meta.skills) ? meta.skills as Skill[] : [];
      setProjectSkills(skills);
      projectSkillsRef.current = skills;
      const ctx = typeof meta.aiContext === "string" ? meta.aiContext : "";
      setAiContext(ctx);
      aiContextRef.current = ctx;
      motionStyleIdRef.current = resolveMotionStyle(meta.motionStyle).id;
      setMotionStyleId(motionStyleIdRef.current);
      chatRef.current = meta.chat && Array.isArray(meta.chat.entries)
        ? { drafts: meta.chat.drafts, activeSkills: meta.chat.activeSkills, entries: meta.chat.entries, conversation: Array.isArray(meta.chat.conversation) ? meta.chat.conversation : [] }
        : { entries: [], conversation: [] };
    } else {
      setCustomElements([]);
      setProjectSkills([]);
      projectSkillsRef.current = [];
      setAiContext("");
      aiContextRef.current = "";
      chatRef.current = { entries: [], conversation: [] };
      motionStyleIdRef.current = DEFAULT_MOTION_STYLE_ID;
      setMotionStyleId(DEFAULT_MOTION_STYLE_ID);
      setTrackNames({ ...DEFAULT_TRACK_NAMES });
      setTrackState({});
      setBookmarks([]);
      setRenderPresetId("1080p");
    }
    setSaveStatus("saved");
    setLastSavedAt(Date.now());
    clipsDirtyRef.current = false;
    diskDirtyRef.current = false;
    knownRevisionRef.current = meta?.revision ?? null;
    seenRevisionsRef.current = new Set(meta?.revision ? [meta.revision] : []);
    pendingRevisionRef.current = null;
    setExternalChange(false);
    setRecoveryBanner(null);
    setScreen("editor");
    setTimeout(() => playerRef.current?.seekTo(0), 50);
  }, []);

  const openNewProject = useCallback((template: NewProjectTemplate) => {
    if (needsWorkspaceSetup) {
      setToast("Elige primero la carpeta de trabajo");
      return;
    }
    setPendingTemplate(template);
  }, [needsWorkspaceSetup]);

  const confirmNewProject = useCallback(async (name: string, folderPath?: string) => {
    const template = pendingTemplate;
    if (!template) return;
    setPendingTemplate(null);

    const newClips = template === "blank" ? makeBlankClips() : makeClips(template);
    const lessonScenes = template === "leccion"
      ? createLessonScenes().map((s, i) => (i === 1 ? { ...s, clips: newClips } : s))
      : undefined;
    const initialScenes = lessonScenes ?? undefined;
    const initialActiveId = lessonScenes?.[1]?.id;
    let projectCustomElements: CustomElement[] = [];
    if (template !== "blank") {
      projectCustomElements = installTemplateElements(template as StarterTemplateId);
    }

    try {
      const res = await fetch("/api/projects/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          clips: newClips,
          scenes: initialScenes,
          activeSceneId: initialActiveId,
          folderPath,
          customElements: projectCustomElements,
          trackNames: trackNamesToRecord({ ...DEFAULT_TRACK_NAMES }),
          renderPresetId: defaultResolutionRef.current,
        }),
      });
      const data = await readApiJson<{ id?: string; dir?: string; error?: string }>(res);
      if (!res.ok) throw new Error(data.error ?? "Error al crear proyecto");

      const id = data.id ?? uid();
      const p: SavedProject = { id, nombre: name, clips: newClips, savedAt: Date.now() };
      setProjects(prev => {
        const updated = [p, ...prev.filter(x => x.id !== id)];
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        return updated;
      });

      enterEditor(newClips, name, id, data.dir ?? null, {
        customElements: projectCustomElements,
        trackNames: trackNamesToRecord({ ...DEFAULT_TRACK_NAMES }),
        renderPresetId: defaultResolutionRef.current,
        scenes: initialScenes,
        activeSceneId: initialActiveId,
      });

      if (projectCustomElements.length > 0) {
        setToast(`${projectCustomElements.length} presets de plantilla · carpeta creada`);
      } else {
        setToast("Proyecto creado en tu carpeta de trabajo");
      }
    } catch (e: unknown) {
      setPendingTemplate(template);
      setToast(e instanceof Error ? e.message : "Error al crear proyecto");
    }
  }, [pendingTemplate, enterEditor]);

  const openSavedProject = useCallback(async (p: SavedProject) => {
    try {
      const res = await fetch(`/api/projects/${p.id}`);
      if (!res.ok) throw new Error("Proyecto no encontrado");
      const data = await res.json() as LoadedProjectData & { name?: string; id?: string };
      const clips = Array.isArray(data.clips) ? data.clips : [];
      const nombre = data.name ?? p.nombre;
      await activateProjectSession(p.id);
      enterEditor(clips, nombre, p.id, data.dir ?? null, data);
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : "Error al abrir proyecto");
    }
  }, [enterEditor, activateProjectSession]);

  const openProjectFolder = useCallback(async () => {
    try {
      const pickRes = await fetch("/api/workspace/pick-project", { method: "POST" });
      const picked = await pickRes.json() as { path?: string; error?: string };
      if (!pickRes.ok || !picked.path) return;

      const res = await fetch("/api/projects/open-folder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: picked.path }),
      });
      const data = await res.json() as { id?: string; name?: string; dir?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Error al abrir proyecto");

      const fullRes = await fetch(`/api/projects/${data.id}`);
      const full = fullRes.ok
        ? await fullRes.json() as { clips?: Clip[]; name?: string; dir?: string }
        : { clips: [] as Clip[] };

      const clips = Array.isArray(full.clips) ? full.clips : [];
      const nombre = full.name ?? data.name ?? "Proyecto";
      const id = data.id ?? uid();

      enterEditor(clips, nombre, id, data.dir ?? full.dir ?? null, full);
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : "Error al abrir carpeta");
    }
  }, [enterEditor]);

  const goHome = useCallback(async () => {
    if (clipsDirtyRef.current || saveStatus === "unsaved") {
      if (confirm("¿Guardar el proyecto antes de volver al inicio?")) {
        const ok = await saveProjectRef.current(projectName || "Proyecto sin título");
        if (!ok) return;
      } else if (!confirm("¿Volver al inicio sin guardar los cambios?")) {
        return;
      }
    }
    setScreen("home");
  }, [saveStatus, projectName]);

  // ─── Historial undo/redo ──────────────────────────────────────────────────
  useEffect(() => { clipsRef.current = clips; }, [clips]);
  useEffect(() => { customElementsRef.current = customElements; }, [customElements]);
  useEffect(() => { trackNamesRef.current = trackNames; }, [trackNames]);
  useEffect(() => { trackStateRef.current = trackState; }, [trackState]);
  useEffect(() => { bookmarksRef.current = bookmarks; }, [bookmarks]);
  useEffect(() => { scenesRef.current = scenes; }, [scenes]);
  useEffect(() => { activeSceneIdRef.current = activeSceneId; }, [activeSceneId]);

  const syncActiveSceneToRef = useCallback((): ProjectScene[] => {
    const id = activeSceneIdRef.current;
    if (!id) return scenesRef.current;
    const updated = syncSceneClips(scenesRef.current, id, clipsRef.current);
    scenesRef.current = updated;
    setScenes(updated);
    return updated;
  }, []);

  const buildSavePayload = useCallback(() => {
    const syncedScenes = syncActiveSceneToRef();
    return {
      name: projectName || "Proyecto sin título",
      clips: clipsRef.current,
      scenes: syncedScenes,
      activeSceneId: activeSceneIdRef.current,
      customElements: customElementsRef.current,
      trackNames: trackNamesToRecord(trackNamesRef.current),
      trackState: trackStateToRecord(trackStateRef.current),
      bookmarks: bookmarksRef.current,
      renderPresetId: renderPresetIdRef.current,
      skills: projectSkillsRef.current,
      aiContext: aiContextRef.current,
      chat: chatRef.current,
      motionStyle: { preset: motionStyleIdRef.current },
    };
  }, [projectName, syncActiveSceneToRef]);

  const saveProjectRef = useRef<(nombre: string) => Promise<boolean>>(async () => false);
  const checkExternalChangeRef = useRef<() => void>(() => {});

  useEffect(() => { renderPresetIdRef.current = renderPresetId; }, [renderPresetId]);

  const applyClips = useCallback((newClips: Clip[], pushHistory = true, label?: string) => {
    const before = clipsRef.current;
    const synced = resyncSeparatedAudio(resyncCaptions(resyncTransitions(newClips)));
    clipsRef.current = synced;
    setClips(synced);
    clipsDirtyRef.current = true;
    setSaveStatus("unsaved");
    if (!pushHistory) return;
    clipHistoryRef.current.push(new SetClipsCommand(before, synced, label));
    setHistoryIndex(clipHistoryRef.current.index);
  }, []);

  const undo = useCallback(() => {
    const next = clipHistoryRef.current.undo(clipsRef.current);
    if (!next) return;
    clipsRef.current = next;
    setClips(next);
    clipsDirtyRef.current = true;
    setSaveStatus("unsaved");
    setHistoryIndex(clipHistoryRef.current.index);
  }, []);

  const redo = useCallback(() => {
    const next = clipHistoryRef.current.redo(clipsRef.current);
    if (!next) return;
    clipsRef.current = next;
    setClips(next);
    clipsDirtyRef.current = true;
    setSaveStatus("unsaved");
    setHistoryIndex(clipHistoryRef.current.index);
  }, []);

  const onTimelineDragStart = useCallback(() => {
    frozenClipsRef.current = cloneClips(clipsRef.current);
    setPlayerFrozen(true);
  }, []);

  const commitDrag = useCallback(() => {
    setPlayerFrozen(false);
    const before = frozenClipsRef.current;
    const synced = resyncSeparatedAudio(resyncCaptions(resyncTransitions(clipsRef.current)));
    if (synced !== clipsRef.current) {
      clipsRef.current = synced;
      setClips(synced);
    }
    const after = clipsRef.current;
    const patches = before.length > 0 ? buildClipPatches(before, after) : [];
    if (patches.length === 0) return;
    clipHistoryRef.current.push(new PatchClipsCommand(patches, "drag"));
    setHistoryIndex(clipHistoryRef.current.index);
    clipsDirtyRef.current = true;
    setSaveStatus("unsaved");
  }, []);

  const canUndo = historyIndex >= 0;
  const canRedo = historyIndex < clipHistoryRef.current.length - 1;

  // ─── Mutaciones de clips ──────────────────────────────────────────────────
  const updateClip = useCallback((id: string, patch: Partial<Clip>) => {
    const next = clipsRef.current.map(c => {
      if (c.id !== id) return c;
      const merged: Clip = { ...c, ...patch };
      if (patch.props) merged.props = { ...c.props, ...patch.props };
      return merged;
    });
    clipsRef.current = next;
    setClips(next);
  }, []);

  const applyDragPatches = useCallback((
    patches: Record<string, Partial<Clip>>,
    mode: "move" | "trim",
    clipId?: string,
  ) => {
    const base = frozenClipsRef.current.length > 0 ? frozenClipsRef.current : clipsRef.current;
    const next = rippleEditing && mode === "trim" && clipId
      ? applyTrimWithRipple(base, clipId, patches[clipId] ?? {}, true)
      : applyClipPatchesWithRipple(base, patches, rippleEditing);
    clipsRef.current = next;
    setClips(next);
  }, [rippleEditing]);

  const updateProp = useCallback((id: string, key: string, value: unknown) => {
    const newClips = key === "__track"
      ? clipsRef.current.map(c => c.id===id ? {...c, track:+Number(value)} : c)
      : clipsRef.current.map(c => c.id===id ? {...c, props:{...c.props, [key]:value}} : c);
    applyClips(newClips, true);
  }, [applyClips]);

  const updateProps = useCallback((id: string, patch: Record<string, unknown>) => {
    applyClips(clipsRef.current.map(c =>
      c.id === id ? { ...c, props: { ...c.props, ...patch } } : c,
    ), true);
  }, [applyClips]);

  const switchScene = useCallback((nextId: string) => {
    if (!nextId || nextId === activeSceneIdRef.current) return;
    const synced = syncSceneClips(scenesRef.current, activeSceneIdRef.current, clipsRef.current);
    const target = synced.find(s => s.id === nextId);
    if (!target) return;
    scenesRef.current = synced;
    setScenes(synced);
    activeSceneIdRef.current = nextId;
    setActiveSceneId(nextId);
    const loaded = target.clips.map(c => withDefaultTransform(c));
    clipHistoryRef.current = new ClipHistory();
    clipHistoryRef.current.reset(loaded);
    setHistoryIndex(-1);
    applyClips(loaded, false);
    setSelectedIds(new Set());
    setCurrentFrame(0);
    setPlayerFrozen(false);
    setTimeout(() => playerRef.current?.seekTo(0), 30);
    setSaveStatus("unsaved");
    clipsDirtyRef.current = true;
  }, [applyClips]);

  const addScene = useCallback(() => {
    const synced = syncSceneClips(scenesRef.current, activeSceneIdRef.current, clipsRef.current);
    const newSc = createScene(undefined, synced.length);
    const updated = [...synced, newSc];
    scenesRef.current = updated;
    setScenes(updated);
    switchScene(newSc.id);
  }, [switchScene]);

  const duplicateSceneAction = useCallback((id: string) => {
    const synced = syncSceneClips(scenesRef.current, activeSceneIdRef.current, clipsRef.current);
    const source = synced.find(s => s.id === id);
    if (!source) return;
    const sourceIndex = synced.findIndex(s => s.id === id);
    const copy = duplicateScene(source);
    const updated = [...synced.slice(0, sourceIndex + 1), copy, ...synced.slice(sourceIndex + 1)];
    scenesRef.current = updated;
    setScenes(updated);
    switchScene(copy.id);
  }, [switchScene]);

  const renameScene = useCallback((id: string, name: string) => {
    const updated = scenesRef.current.map(s => (s.id === id ? { ...s, name: name.trim() || s.name } : s));
    scenesRef.current = updated;
    setScenes(updated);
    setSaveStatus("unsaved");
    clipsDirtyRef.current = true;
  }, []);

  const deleteScene = useCallback((id: string) => {
    if (scenesRef.current.length <= 1) return;
    const synced = syncSceneClips(scenesRef.current, activeSceneIdRef.current, clipsRef.current);
    const updated = synced.filter(s => s.id !== id);
    scenesRef.current = updated;
    setScenes(updated);
    if (activeSceneIdRef.current === id) {
      switchScene(updated[0]!.id);
    } else {
      setSaveStatus("unsaved");
      clipsDirtyRef.current = true;
    }
  }, [switchScene]);

  const updateAnimations = useCallback((id: string, animations: Clip["animations"]) => {
    applyClips(clipsRef.current.map(c =>
      c.id === id ? { ...c, animations } : c
    ), true, "keyframes");
  }, [applyClips]);

  const updateTransformWithKeyframes = useCallback((
    id: string,
    patch: Partial<ClipTransform>,
    recordHistory = false,
  ) => {
    const clip = clipsRef.current.find(c => c.id === id);
    if (!clip) return;
    const localFrame = getLocalFrame(clip, currentFrameRef.current);
    const current = getClipTransform(clip) ?? DEFAULT_TRANSFORM;
    const nextTransform = { ...current, ...patch };

    let animations = clip.animations;
    const paths: AnimatableTransformPath[] = [];
    if (patch.opacity !== undefined) paths.push("transform.opacity");
    if (patch.x !== undefined) paths.push("transform.x");
    if (patch.y !== undefined) paths.push("transform.y");
    if (patch.rotation !== undefined) paths.push("transform.rotation");
    for (const path of paths) {
      const val = path === "transform.opacity" ? nextTransform.opacity
        : path === "transform.x" ? nextTransform.x
          : path === "transform.y" ? nextTransform.y
            : nextTransform.rotation;
      const synced = syncTransformKeyframeValue(
        { ...clip, animations },
        path,
        localFrame,
        val,
      );
      if (synced !== animations) animations = synced;
    }

    applyClips(clipsRef.current.map(c => {
      if (c.id !== id) return c;
      return { ...c, transform: nextTransform, animations };
    }), recordHistory, recordHistory ? "transform" : undefined);
  }, [applyClips]);

  const updateTransform = useCallback((id: string, patch: Partial<ClipTransform>, recordHistory = false) => {
    updateTransformWithKeyframes(id, patch, recordHistory);
  }, [updateTransformWithKeyframes]);

  const applyDesignCode = useCallback((id: string, props: Record<string, unknown>, transform?: ClipTransform) => {
    applyClips(clipsRef.current.map(c => {
      if (c.id !== id) return c;
      const next: Clip = { ...c, props: { ...props } };
      if (transform && TRANSFORM_TYPES.includes(c.type)) {
        return { ...next, transform: { ...transform } } as Clip;
      }
      return next;
    }), true);
  }, [applyClips]);

  const applyClipDesign = useCallback((updated: Clip) => {
    applyClips(clipsRef.current.map(c => c.id === updated.id ? withDefaultTransform(updated) : c), true);
    setDesignClip(null);
    setToast("Estilo del clip actualizado");
  }, [applyClips]);

  const deleteClip = useCallback((id: string) => {
    const target = clipsRef.current.find(c => c.id === id);
    if (!target) return;
    applyClips(computeDeleteClips(clipsRef.current, [target], rippleEditing), true, "delete");
    setSelectedIds(prev => { const n = new Set(prev); n.delete(id); return n; });
  }, [applyClips, rippleEditing]);

  const deleteSelected = useCallback(() => {
    const toRemove = clipsRef.current.filter(c => selectedIds.has(c.id) && !c.locked);
    if (toRemove.length === 0) return;
    applyClips(computeDeleteClips(clipsRef.current, toRemove, rippleEditing), true, "delete");
    setSelectedIds(new Set());
  }, [applyClips, selectedIds, rippleEditing]);

  const separateVideoAudio = useCallback((videoId: string) => {
    const video = clipsRef.current.find(c => c.id === videoId);
    if (!video || video.type !== "video") return;
    if (video.props._linkedAudioId) {
      setToast("El audio de este vídeo ya está separado");
      return;
    }
    const audioTrack = pickSeparatedAudioTrack(clipsRef.current);
    const pair = buildSeparatedAudioClip(video, audioTrack);
    if (!pair) {
      setToast("No hay fuente de vídeo para separar el audio");
      return;
    }
    const newClips = clipsRef.current
      .map(c => (c.id === videoId ? pair.video : c))
      .concat(pair.audio);
    setTrackNames(prev => ({
      ...prev,
      [audioTrack]: prev[audioTrack] ?? "Audio · separado",
    }));
    applyClips(newClips, true);
    setSelectedIds(new Set([pair.audio.id]));
    setToast("Audio movido a pista independiente — el vídeo queda mudo");
  }, [applyClips]);

  const duplicateClip = useCallback((id: string) => {
    const result = computeDuplicateClip(clipsRef.current, id);
    if (!result) return;
    applyClips(result.clips, true, "duplicate");
    setSelectedIds(new Set([result.newId]));
  }, [applyClips]);

  const splitClip = useCallback((
    id: string,
    atFrame: number,
    retainSide: "both" | "left" | "right" = "both",
  ) => {
    const result = computeSplitClip(clipsRef.current, id, atFrame, retainSide);
    if (!result) return;
    applyClips(result.clips, true, "split");
    setSelectedIds(new Set([result.focusId]));
  }, [applyClips]);

  const copyStyle = useCallback((id: string) => {
    const src = clipsRef.current.find(c => c.id === id);
    if (!src) return;
    styleClipboardRef.current = {
      props: { ...src.props },
      transform: (src as ClipWithTransform).transform
        ? { ...(src as ClipWithTransform).transform! }
        : undefined,
    };
    setToast("Estilo copiado");
  }, []);

  const pasteStyle = useCallback((id: string) => {
    const clip = styleClipboardRef.current;
    if (!clip) {
      setToast("No hay estilo copiado");
      return;
    }
    applyClips(clipsRef.current.map(c => {
      if (c.id !== id) return c;
      const next: Clip = { ...c, props: { ...clip.props } };
      if (clip.transform) (next as ClipWithTransform).transform = { ...clip.transform };
      return next;
    }), true);
    setToast("Estilo pegado");
  }, [applyClips]);

  const toggleLock = useCallback((id: string) => {
    applyClips(clipsRef.current.map(c =>
      c.id === id ? { ...c, locked: !c.locked } : c
    ), true);
  }, [applyClips]);

  const handleContextMenu = useCallback((e: React.MouseEvent, clip: Clip) => {
    if (!selectedIds.has(clip.id)) setSelectedIds(new Set([clip.id]));
    setContextMenu({ x: e.clientX, y: e.clientY, clipId: clip.id });
  }, [selectedIds]);

  const addClip = useCallback((type: ClipType, atFrame: number, trackIndex?: number) => {
    const meta = CLIP_META[type];
    const maxTrack = Math.max(2, ...clipsRef.current.map(c => c.track));
    const defaultTrack =
      type === "video" || type === "intro" || type === "outro" ? 0
      : type === "watermark" ? 1
      : maxTrack + 1;
    const newClip: Clip = withDefaultTransform({
      id: uid(), type,
      track: trackIndex ?? defaultTrack,
      startFrame: atFrame,
      durationFrames: meta.defaultDuration,
      props: { ...meta.defaultProps },
    });
    applyClips([...clipsRef.current, newClip], true);
    setSelectedIds(new Set([newClip.id]));
  }, [applyClips]);

  const addStickerFromPreset = useCallback((preset: StickerPreset, atFrame: number, trackIndex?: number) => {
    const meta = CLIP_META.sticker;
    const maxTrack = Math.max(2, ...clipsRef.current.map(c => c.track));
    const base = withDefaultTransform({
      id: uid(),
      type: "sticker",
      track: trackIndex ?? maxTrack + 1,
      startFrame: atFrame,
      durationFrames: meta.defaultDuration,
      props: {
        ...meta.defaultProps,
        emoji: preset.emoji,
        animacion: preset.animacion ?? meta.defaultProps.animacion,
        colorFondo: preset.colorFondo ?? meta.defaultProps.colorFondo,
      },
    });
    const newClip = preset.transform
      ? ({
          ...base,
          transform: { ...DEFAULT_TRANSFORMS.sticker, ...preset.transform },
        } as Clip)
      : base;
    applyClips([...clipsRef.current, newClip], true);
    setSelectedIds(new Set([newClip.id]));
  }, [applyClips]);

  const addCustomElementToTimeline = useCallback((el: CustomElement, atFrame: number, trackIndex?: number) => {
    const maxTrack = Math.max(2, ...clipsRef.current.map(c => c.track));
    const defaultTrack = el.clipType === "watermark" ? 1 : maxTrack + 1;
    const base: Clip = {
      id: uid(),
      type: el.clipType,
      track: trackIndex ?? defaultTrack,
      startFrame: atFrame,
      durationFrames: Math.max(MIN_CLIP_FRAMES, Math.round(el.durationSec * FPS)),
      props: { ...el.props },
    };
    const newClip = el.transform
      ? ({ ...base, transform: { ...el.transform } } as Clip)
      : withDefaultTransform(base);
    applyClips([...clipsRef.current, newClip], true);
    setSelectedIds(new Set([newClip.id]));
  }, [applyClips]);

  const saveGeneratedElement = useCallback(async (el: CustomElement) => {
    setCustomElements(addCustomElement(el));
    try {
      await persistCustomElement(el);
    } catch {
      setToast("Guardado local; no se pudo sincronizar con el servidor");
      return;
    }
    setToast(`"${el.name}" en Mis elementos`);
  }, []);

  const removeCustomElement = useCallback((id: string) => {
    setCustomElements(deleteCustomElement(id));
    void deleteElementPackFromServer(id).catch(() => {});
  }, []);

  const duplicateToLibrary = useCallback((el: CustomElement) => {
    const copy: CustomElement = {
      ...el,
      id: newElementId(),
      name: `${el.name} (copia)`,
      props: { ...el.props },
      transform: el.transform ? { ...el.transform } : undefined,
      createdAt: Date.now(),
    };
    setCustomElements(addCustomElement(copy));
    void persistCustomElement(copy).catch(() => setToast("Guardado local; no se pudo sincronizar con el servidor"));
    setToast(`"${copy.name}" en Mis elementos`);
  }, []);

  const renameCustomElement = useCallback((id: string, name: string) => {
    setCustomElements(updateCustomElement(id, { name }));
  }, []);

  const exportCustomElementsFile = useCallback(() => {
    const blob = new Blob([exportCustomElementsPayload(customElements)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `aieditor-elementos-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }, [customElements]);

  const importCustomElementsFile = useCallback(async (file: File) => {
    try {
      const before = customElements.length;
      const imported = parseCustomElementsImport(await file.text());
      const items = mergeCustomElements(imported);
      setCustomElements(items);
      for (const el of imported) {
        void persistCustomElement(el).catch(() => {});
      }
      const added = items.length - before;
      setToast(added > 0 ? `+${added} elemento(s) importado(s)` : `${imported.length} actualizado(s)`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Error al importar");
    }
  }, [customElements.length]);

  const importElementJsonFromLlm = useCallback(async (json: string) => {
    const items = await importElementPacksJson(json);
    setCustomElements(items);
    setToast(`${items.length} elemento(s) en la biblioteca`);
  }, []);

  const saveEditedElement = useCallback((updated: CustomElement) => {
    setCustomElements(replaceCustomElement(updated));
    void persistCustomElement(updated).catch(() => {});
    setEditingElement(null);
    setToast(`"${updated.name}" actualizado`);
  }, []);

  const saveClipAsCustom = useCallback((clip: Clip) => {
    if (clip.locked || !SAVEABLE_AS_ELEMENT.includes(clip.type)) return;
    setSaveElementModal(clip);
  }, []);

  const confirmSaveElement = useCallback((name: string, icon: string, updateId?: string) => {
    const clip = saveElementModal;
    if (!clip) return;
    const t = getClipTransform(clip);
    if (updateId) {
      const existing = customElements.find(e => e.id === updateId);
      if (!existing) return;
      const el: CustomElement = {
        ...existing,
        name,
        icon,
        clipType: clip.type,
        props: { ...clip.props },
        transform: TRANSFORM_TYPES.includes(clip.type) && t ? { ...t } : undefined,
        durationSec: clip.durationFrames / FPS,
      };
      setCustomElements(replaceCustomElement(el));
      void persistCustomElement(el).catch(() => {});
      setSaveElementModal(null);
      setToast(`"${name}" actualizado`);
      return;
    }
    const el: CustomElement = {
      id: newElementId(),
      name,
      icon,
      clipType: clip.type,
      props: { ...clip.props },
      transform: TRANSFORM_TYPES.includes(clip.type) && t ? { ...t } : undefined,
      durationSec: clip.durationFrames / FPS,
      createdAt: Date.now(),
    };
    setCustomElements(addCustomElement(el));
    void persistCustomElement(el).catch(() => {});
    setSaveElementModal(null);
    setToast(`"${name}" guardado`);
  }, [saveElementModal, customElements]);

  const saveSelectedAsCustom = useCallback(() => {
    if (selectedClip) saveClipAsCustom(selectedClip);
  }, [selectedClip, saveClipAsCustom]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const canSplit = useMemo(() => {
    if (selectedIds.size !== 1) return false;
    const id = [...selectedIds][0];
    const clip = clips.find(c => c.id === id);
    if (!clip || clip.locked) return false;
    const rel = currentFrame - clip.startFrame;
    return rel > 0 && rel < clip.durationFrames;
  }, [selectedIds, clips, currentFrame]);

  const splitAtPlayhead = useCallback(() => {
    if (!canSplit) return;
    splitClip([...selectedIds][0], currentFrame, "both");
  }, [canSplit, selectedIds, currentFrame, splitClip]);

  const splitLeftAtPlayhead = useCallback(() => {
    if (!canSplit) return;
    splitClip([...selectedIds][0], currentFrame, "left");
  }, [canSplit, selectedIds, currentFrame, splitClip]);

  const splitRightAtPlayhead = useCallback(() => {
    if (!canSplit) return;
    splitClip([...selectedIds][0], currentFrame, "right");
  }, [canSplit, selectedIds, currentFrame, splitClip]);

  // ─── Sonido: efectos en el cursor y golpes de la música ───────────────────
  const addSfxAtPlayhead = useCallback((kind: string) => {
    try {
      const result = runTimelineTool("addSfx", clipsRef.current, { kind, atSec: currentFrameRef.current / FPS });
      applyClips(result.clips, true, "efecto de sonido");
      if (result.focusId) setSelectedIds(new Set([result.focusId]));
    } catch (e) {
      setToast(e instanceof Error ? e.message : "No se pudo añadir el efecto");
    }
  }, [applyClips]);

  const markMusicBeats = useCallback(async (clipId: string) => {
    const music = clipsRef.current.find(c => c.id === clipId);
    const src = music && String(music.props.src ?? "");
    if (!music || !src) return;
    try {
      const res = await fetch("/api/music/beats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: src }) });
      const data = await res.json() as { bpm?: number; beats?: number[]; error?: string };
      if (!res.ok) throw new Error(data.error ?? "No se pudo analizar el ritmo");
      const startAt = Number(music.props.startAt) || 0;
      const end = music.startFrame + music.durationFrames;
      const frames = (data.beats ?? [])
        .map(sec => music.startFrame + Math.round((sec - startAt) * FPS))
        .filter(f => f >= music.startFrame && f < end)
        .slice(0, 240);
      if (!frames.length) { setToast("No se detectó un pulso claro en esta música"); return; }
      setBookmarks(prev => {
        const taken = new Set(prev.map(b => b.frame));
        const next = [...prev, ...frames.filter(f => !taken.has(f)).map(frame => ({ id: uid(), frame, label: "♪", color: "#6BCBFF" }))].sort((a, b) => a.frame - b.frame);
        bookmarksRef.current = next;
        return next;
      });
      clipsDirtyRef.current = true;
      setSaveStatus("unsaved");
      setToast(`${frames.length} golpes marcados · ${data.bpm} BPM`);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "No se pudo analizar el ritmo");
    }
  }, []);

  const toggleBookmarkAtPlayhead = useCallback(() => {
    setBookmarks(prev => {
      const next = toggleBookmarkAtFrame(prev, currentFrame, fmtTime(currentFrame));
      bookmarksRef.current = next;
      clipsDirtyRef.current = true;
      setSaveStatus("unsaved");
      const removed = prev.some(b => b.frame === currentFrame);
      setToast(removed ? "Marcador quitado" : "Marcador añadido");
      return next;
    });
  }, [currentFrame]);

  const removeBookmark = useCallback((id: string) => {
    setBookmarks(prev => {
      const next = prev.filter(b => b.id !== id);
      bookmarksRef.current = next;
      clipsDirtyRef.current = true;
      setSaveStatus("unsaved");
      return next;
    });
  }, []);

  const editBookmark = useCallback((id: string, patch: Partial<Pick<TimelineBookmark, "label" | "color" | "note">>) => {
    setBookmarks(prev => {
      const next = updateBookmark(prev, id, patch);
      bookmarksRef.current = next;
      clipsDirtyRef.current = true;
      setSaveStatus("unsaved");
      return next;
    });
  }, []);

  const toggleTrackMute = useCallback((track: number) => {
    setTrackState(prev => {
      const next = toggleTrackFlag(prev, track, "muted");
      trackStateRef.current = next;
      clipsDirtyRef.current = true;
      setSaveStatus("unsaved");
      return next;
    });
  }, []);

  const toggleRippleEditing = useCallback(() => {
    setRippleEditing(prev => {
      const next = !prev;
      saveRipplePreference(next);
      setToast(next ? "Ripple ON — al borrar se cierra el hueco" : "Ripple OFF");
      return next;
    });
  }, []);

  const toggleTrackHidden = useCallback((track: number) => {
    setTrackState(prev => {
      const next = toggleTrackFlag(prev, track, "hidden");
      trackStateRef.current = next;
      clipsDirtyRef.current = true;
      setSaveStatus("unsaved");
      return next;
    });
  }, []);

  const duplicateSelected = useCallback(() => {
    [...selectedIds].forEach(id => duplicateClip(id));
  }, [selectedIds, duplicateClip]);

  const hasSelection = selectedIds.size > 0;

  const canDeleteSelected = useMemo(() => {
    if (selectedIds.size === 0) return false;
    return [...selectedIds].some(id => {
      const clip = clips.find(c => c.id === id);
      return clip && !clip.locked;
    });
  }, [selectedIds, clips]);

  const [subtitlesPanelOpenSignal, setSubtitlesPanelOpenSignal] = useState(0);
  const [audioPanelOpenSignal, setAudioPanelOpenSignal] = useState(0);

  // ─── Proyectos guardados (servidor + localStorage como caché) ────────────
  // Carga inicial desde servidor al montar
  useEffect(() => {
    fetch("/api/projects")
      .then(r => r.json())
      .then((list: ApiProjectSummary[]) => {
        const merged = mergeProjectLists(list, loadProjects());
        setProjects(merged);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      })
      .catch(() => {});
  }, []);

  const saveProject = useCallback(async (nombre: string): Promise<boolean> => {
    if (!activeProjectId) {
      setToast("No hay proyecto activo — crea o abre un proyecto primero");
      return false;
    }
    if (clipsHaveEphemeralBlobs(clipsRef.current)) {
      setToast("Hay vídeos sin subir al servidor. Transcríbelos o súbelos desde Assets antes de guardar.");
      return false;
    }

    const payload = { ...buildSavePayload(), name: nombre };
    const send = (force: boolean) => fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...payload,
        id: activeProjectId,
        baseRevision: knownRevisionRef.current ?? undefined,
        ...(force ? { force: true } : {}),
      }),
    });
    try {
      setSaveStatus("saving");
      savingRef.current = true;
      let res = await send(false);
      if (res.status === 409) {
        // Alguien (p. ej. un agente desde el terminal) escribió el proyecto
        // después de abrirlo aquí: no se pisa sin que el usuario lo decida.
        if (!confirm("El proyecto ha cambiado fuera del editor (por ejemplo, desde el terminal).\n\n¿Guardar tu versión y descartar esos cambios?")) {
          setSaveStatus("unsaved");
          setExternalChange(true);
          return false;
        }
        res = await send(true);
      }
      const data = await res.json() as { id?: string; dir?: string; error?: string; revision?: string };
      if (!res.ok) throw new Error(data.error ?? "Error al guardar");
      if (data.revision) {
        knownRevisionRef.current = data.revision;
        seenRevisionsRef.current.add(data.revision);
      }
      diskDirtyRef.current = false;
      setExternalChange(false);

      const serverId = data.id ?? activeProjectId;
      const p: SavedProject = { id: serverId, nombre, clips: clipsRef.current, savedAt: Date.now() };
      const withoutDup = projects.filter(x => x.id !== serverId);
      const updated = [p, ...withoutDup];
      setProjects(updated);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setActiveProjectId(serverId);
      if (data.dir) setActiveProjectDir(data.dir);
      setProjectName(nombre);
      setSaveStatus("saved");
      clipsDirtyRef.current = false;
      setLastSavedAt(Date.now());
      setToast(`Proyecto «${nombre}» guardado`);
      return true;
    } catch (e: unknown) {
      setSaveStatus("unsaved");
      setToast(e instanceof Error ? e.message : "Error al guardar el proyecto");
      return false;
    } finally {
      savingRef.current = false;
      checkExternalChangeRef.current();
    }
  }, [activeProjectId, projects, buildSavePayload]);

  useEffect(() => {
    saveProjectRef.current = saveProject;
  }, [saveProject]);

  // ─── Cambios externos (agente por MCP / terminal) ─────────────────────────
  useEffect(() => {
    if (saveStatus === "unsaved") diskDirtyRef.current = true;
  }, [saveStatus]);

  const loadExternalProject = useCallback(async (force = false) => {
    if (!activeProjectId) return;
    try {
      const res = await fetch(`/api/projects/${activeProjectId}`);
      if (!res.ok) throw new Error("No se pudo recargar el proyecto");
      const data = await res.json() as LoadedProjectData;
      if (data.revision && seenRevisionsRef.current.has(data.revision)) {
        pendingRevisionRef.current = null;
        return;
      }
      // El usuario pudo editar mientras llegaba la respuesta: entonces decide él.
      if (diskDirtyRef.current && !force) {
        setExternalChange(true);
        return;
      }
      const currentSceneId = activeSceneIdRef.current;
      // Se mantiene la escena que el usuario está viendo si sigue existiendo.
      const pack = normalizeProjectScenes(data.scenes?.length
        ? {
            clips: data.clips ?? [],
            scenes: data.scenes,
            activeSceneId: data.scenes.some(s => s.id === currentSceneId) ? currentSceneId : data.activeSceneId,
          }
        : {
            scenes: [{ id: currentSceneId, name: scenesRef.current[0]?.name ?? "Principal", clips: data.clips ?? [] }],
            activeSceneId: currentSceneId,
          });
      const sameScene = pack.activeSceneId === currentSceneId;
      scenesRef.current = pack.scenes.map(s => ({ ...s, clips: s.clips.map(c => withDefaultTransform(c)) }));
      setScenes(scenesRef.current);
      activeSceneIdRef.current = pack.activeSceneId;
      setActiveSceneId(pack.activeSceneId);

      const next = pack.activeClips.map(c => withDefaultTransform(c));
      if (!sameScene) {
        clipHistoryRef.current = new ClipHistory();
        clipHistoryRef.current.reset(next);
        setHistoryIndex(-1);
      }
      // En la misma escena entra en el historial: Deshacer recupera lo que
      // había en el editor antes del cambio externo.
      applyClips(next, sameScene, "cambio externo");
      setSelectedIds(prev => new Set([...prev].filter(id => next.some(c => c.id === id))));

      if (data.name) setProjectName(data.name);
      setCustomElements(isCustomElementArray(data.customElements) ? data.customElements : []);
      setTrackNames(parseTrackNames(data.trackNames));
      setTrackState(parseTrackState(data.trackState));
      setBookmarks(parseBookmarks(data.bookmarks));
      if (data.renderPresetId) setRenderPresetId(data.renderPresetId);
      const ctx = typeof data.aiContext === "string" ? data.aiContext : "";
      setAiContext(ctx);
      aiContextRef.current = ctx;
      motionStyleIdRef.current = resolveMotionStyle(data.motionStyle).id;
      setMotionStyleId(motionStyleIdRef.current);

      knownRevisionRef.current = data.revision ?? null;
      if (data.revision) seenRevisionsRef.current.add(data.revision);
      pendingRevisionRef.current = null;
      clipsDirtyRef.current = false;
      diskDirtyRef.current = false;
      setSaveStatus("saved");
      setLastSavedAt(Date.now());
      setExternalChange(false);
      setToast("Proyecto actualizado desde fuera del editor");
    } catch (e: unknown) {
      setToast(e instanceof Error ? e.message : "No se pudo recargar el proyecto");
    }
  }, [activeProjectId, applyClips]);

  const checkExternalChange = useCallback(() => {
    const pending = pendingRevisionRef.current;
    if (!pending || savingRef.current) return;
    if (knownRevisionRef.current === null) {
      knownRevisionRef.current = pending;
      seenRevisionsRef.current.add(pending);
    }
    if (seenRevisionsRef.current.has(pending)) {
      pendingRevisionRef.current = null;
      return;
    }
    if (diskDirtyRef.current) setExternalChange(true);
    else void loadExternalProject();
  }, [loadExternalProject]);

  useEffect(() => {
    checkExternalChangeRef.current = checkExternalChange;
  }, [checkExternalChange]);

  useProjectEvents(screen === "editor" ? activeProjectId : null, useCallback((revision: string) => {
    pendingRevisionRef.current = revision;
    // Margen para que un guardado propio en curso registre antes su revisión.
    setTimeout(() => checkExternalChangeRef.current(), 300);
  }, []));

  const keepLocalVersion = useCallback(() => {
    // La próxima vez que guarde, su versión sustituye a la externa sin preguntar de nuevo.
    if (pendingRevisionRef.current) {
      knownRevisionRef.current = pendingRevisionRef.current;
      seenRevisionsRef.current.add(pendingRevisionRef.current);
    }
    pendingRevisionRef.current = null;
    setExternalChange(false);
  }, []);

  const deleteProject = useCallback(async (id: string) => {
    try {
      await fetch(`/api/projects/${id}`, { method: "DELETE" });
    } catch { /* ignora error de red */ }
    const updated = projects.filter(p => p.id !== id);
    setProjects(updated);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }, [projects]);

  // ─── Auto-save (C5) ───────────────────────────────────────────────────────
  const forceSave = useCallback(async () => {
    if (!activeProjectId || !activeProjectDir) return;
    setSaveStatus("saving");
    try {
      const res = await fetch("/api/projects/autosave", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(buildSavePayload()),
      });
      if (!res.ok) throw new Error("autosave failed");
      setLastSavedAt(Date.now());
      setSaveStatus("saved");
      clipsDirtyRef.current = false;
    } catch {
      setSaveStatus("unsaved");
    }
  }, [activeProjectId, activeProjectDir, buildSavePayload]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/projects/recovery")
      .then(r => r.json())
      .then((data: {
        hasRecovery?: boolean;
        id?: string;
        dir?: string;
        name?: string;
        clips?: Clip[];
        scenes?: { id: string; name: string; clips: Clip[] }[];
        activeSceneId?: string;
        customElements?: CustomElement[];
        trackNames?: Record<string, string>;
        trackState?: Record<string, { muted?: boolean; hidden?: boolean }>;
        bookmarks?: TimelineBookmark[];
        renderPresetId?: string;
        skills?: Skill[];
        aiContext?: string;
        chat?: ProjectChat;
        motionStyle?: { preset: string };
      }) => {
        if (cancelled || !data.hasRecovery || !data.id || !data.dir) return;
        if (!Array.isArray(data.clips) || data.clips.length === 0) return;
        setRecoveryBanner({
          id: data.id,
          dir: data.dir,
          name: data.name ?? "Sesión recuperada",
          clips: data.clips,
          scenes: data.scenes,
          activeSceneId: data.activeSceneId,
          customElements: isCustomElementArray(data.customElements) ? data.customElements : undefined,
          trackNames: data.trackNames,
          trackState: data.trackState,
          bookmarks: data.bookmarks,
          renderPresetId: data.renderPresetId,
          skills: Array.isArray(data.skills) ? data.skills as Skill[] : undefined,
          aiContext: typeof data.aiContext === "string" ? data.aiContext : undefined,
          chat: data.chat,
          motionStyle: data.motionStyle,
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (screen !== "editor" || !autoSaveEnabled) return;
    const id = setInterval(() => {
      if (clipsDirtyRef.current) void forceSave();
    }, autoSaveIntervalMs);
    return () => clearInterval(id);
  }, [forceSave, autoSaveIntervalMs, screen, autoSaveEnabled]);

  useEffect(() => {
    if (screen !== "editor") return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (clipsDirtyRef.current || saveStatus === "unsaved") {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [screen, saveStatus]);

  useEffect(() => {
    if (!lastSavedAt) return;
    const tick = () => setSecondsSinceSave(Math.floor((Date.now() - lastSavedAt) / 1000));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [lastSavedAt]);

  const recoverAutosave = useCallback(async () => {
    if (!recoveryBanner) return;
    await activateProjectSession(recoveryBanner.id);
    enterEditor(
      recoveryBanner.clips,
      recoveryBanner.name,
      recoveryBanner.id,
      recoveryBanner.dir,
      recoveryBanner,
    );
  }, [recoveryBanner, enterEditor, activateProjectSession]);

  useEffect(() => {
    if (screen !== "home") return;
    fetch("/api/projects")
      .then(r => r.json())
      .then((list: ApiProjectSummary[]) => {
        const merged = mergeProjectLists(list, loadProjects());
        setProjects(merged);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      })
      .catch(() => {});
  }, [screen]);

  const addAssetClip = useCallback(async (
    assetType: "video"|"image"|"audio",
    url: string,
    atFrame: number,
    trackIndex?: number,
    options?: { asBackgroundMusic?: boolean },
  ) => {
    const clipType: ClipType = assetType === "video" ? "video" : assetType === "image" ? "imageoverlay" : "audio";
    const meta = CLIP_META[clipType];
    const maxTrack = Math.max(2, ...clipsRef.current.map(c => c.track));
    const track = trackIndex ?? (assetType === "video" ? 0 : options?.asBackgroundMusic ? pickSeparatedAudioTrack(clipsRef.current) : maxTrack + 1);

    if (assetType === "video") {
      let durationFrames = meta.defaultDuration;
      try {
        const sec = await getVideoDurationFromUrl(url);
        if (Number.isFinite(sec) && sec > 0) {
          durationFrames = Math.max(MIN_CLIP_FRAMES, Math.round(sec * FPS));
        }
      } catch { /* duración por defecto */ }
      if (url.startsWith("http")) setServerVideoUrl(url);

      const videoClip: Clip = {
        id: uid(),
        type: "video",
        track,
        startFrame: atFrame,
        durationFrames,
        props: { src: url, serverSrc: url, startAt: 0 },
      };
      const newClips = track === 0
        ? upsertMainVideo(clipsRef.current, videoClip)
        : [...clipsRef.current, videoClip];
      applyClips(newClips, true);
      const vid = newClips.find(c => c.type === "video" && c.props.src === url) ?? newClips.find(c => c.type === "video");
      if (vid) setSelectedIds(new Set([vid.id]));
      return;
    }

    const props = assetType === "image"
      ? { ...meta.defaultProps, src: url }
      : options?.asBackgroundMusic
        ? {
            ...meta.defaultProps,
            src: url,
            rolAudio: "musica",
            volume: 0.35,
            duckLevel: 0.3,
            fadeIn: 30,
            fadeOut: 30,
          }
        : { ...meta.defaultProps, src: url };

    let durationFrames = meta.defaultDuration;
    if (options?.asBackgroundMusic) {
      const end = projectEndFrame(clipsRef.current);
      durationFrames = Math.max(MIN_CLIP_FRAMES, end - atFrame);
      try {
        const sec = await getAudioDurationFromUrl(url);
        if (Number.isFinite(sec) && sec > 0) {
          durationFrames = Math.min(durationFrames, Math.max(MIN_CLIP_FRAMES, Math.round(sec * FPS)));
        }
      } catch { /* duración del proyecto */ }
    }

    const newClip = withDefaultTransform({
      id: uid(),
      type: clipType,
      track,
      startFrame: atFrame,
      durationFrames,
      props,
    });
    applyClips([...clipsRef.current, newClip], true);
    setSelectedIds(new Set([newClip.id]));
  }, [applyClips]);

  const applyBlocks = useCallback((blocks: ProposedBlock[]) => {
    const newClips = blocks.map(proposedToClip);
    applyClips([...clipsRef.current, ...newClips], true);
    if (newClips.length > 0) setSelectedIds(new Set([newClips[0].id]));
  }, [applyClips]);

  const applyMontar = useCallback((proposal: MontarProyectoProposal, replaceTimeline: boolean) => {
    const newClips = montarProposalsToClips(proposal.clips);
    applyClips(replaceTimeline ? newClips : [...clipsRef.current, ...newClips], true);
    const mainVideo = newClips.find(c => c.type === "video");
    const videoSrc = mainVideo?.props.serverSrc ?? mainVideo?.props.src;
    if (typeof videoSrc === "string" && videoSrc.startsWith("http")) {
      setServerVideoUrl(videoSrc);
    }
    if (newClips.length > 0) setSelectedIds(new Set([newClips[0]!.id]));
    setToast(`Montaje aplicado: ${newClips.length} clips`);
  }, [applyClips]);

  const removeSilences = useCallback(async () => {
    const video = clipsRef.current.find(c => c.type === "video");
    if (!video) { setToast("No hay vídeo en el timeline"); return; }
    if (video.locked) { setToast("El vídeo está bloqueado — desbloquéalo para quitar silencios"); return; }
    const src = (video.props.serverSrc ?? video.props.src) as string | undefined;
    if (!src) { setToast("El vídeo no tiene fuente en el servidor"); return; }

    setRemoveSilencesBusy(true);
    try {
      const res = await fetch("/api/detect-silences", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: src }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Error al detectar silencios");

      const silences = (data.silences ?? []) as { start: number; end: number }[];
      if (!silences.length) { setToast("No se encontraron silencios que quitar"); return; }

      const ranges = sourceSilencesToFrameRanges(video, silences, FPS);
      const result = computeSilenceRemoval(clipsRef.current, video.id, ranges, FPS);
      if (result.cuts === 0) { setToast("No se encontraron silencios que quitar"); return; }

      applyClips(result.clips, true, "quitar silencios");
      setToast(`${result.cuts} silencio(s) eliminados · ${(result.removedFrames / FPS).toFixed(1)}s recortados`);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Error al quitar silencios");
    } finally {
      setRemoveSilencesBusy(false);
    }
  }, [applyClips]);

  /**
   * Normalización de volumen (T09): mide la sonoridad (LUFS) del archivo con
   * ffmpeg en el servidor y aplica la ganancia calculada al `volume` del clip
   * — no re-codifica el archivo, solo ajusta el multiplicador que el render
   * ya respeta. Mismo patrón que `removeSilences`: análisis en servidor,
   * aplicación como props del clip.
   */
  const normalizeClipVolume = useCallback(async (clipId: string) => {
    const clip = clipsRef.current.find(c => c.id === clipId);
    if (!clip) return;
    const src = (clip.props.serverSrc ?? clip.props.src) as string | undefined;
    if (!src) { setToast("Este clip no tiene un archivo en el servidor"); return; }

    setNormalizingClipId(clipId);
    try {
      const res = await fetch("/api/normalize-volume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoUrl: src }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Error al medir el volumen");

      const gainFactor = Number(data.gainFactor);
      if (!Number.isFinite(gainFactor) || gainFactor <= 0) throw new Error("Medición de volumen inválida");
      const currentVolume = Number(clip.props.volume ?? 1);
      const nextVolume = Math.min(4, Math.max(0, currentVolume * gainFactor));
      updateProp(clipId, "volume", nextVolume);
      setToast(`Volumen normalizado: ${Number(data.inputLufs).toFixed(1)} LUFS → ${Number(data.targetLufs).toFixed(1)} LUFS (${data.gainDb >= 0 ? "+" : ""}${Number(data.gainDb).toFixed(1)} dB)`);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Error al normalizar el volumen");
    } finally {
      setNormalizingClipId(null);
    }
  }, [updateProp]);

  const generarProyectoCompleto = useCallback(async () => {
    if (!transcription?.texto.trim()) {
      setToast("Transcribe el vídeo primero");
      return;
    }
    setGenerarProyectoBusy(true);
    try {
      const res = await fetch("/api/generar-proyecto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcripcion: transcription.texto,
          segmentos: transcription.segmentos,
          duracionSeg: totalFrames / FPS,
          plantilla: "leccion",
          opciones: {
            intro: true,
            outro: true,
            captions: captionStyle,
            bloques: true,
          },
        }),
      });
      const data = await res.json() as { error?: string; propuesta?: { bloques?: unknown[] } };
      if (!res.ok) throw new Error(data.error ?? "Error al generar proyecto");
      const blocks = apiBloquesToProposed(data.propuesta?.bloques ?? []);
      if (!blocks.length) throw new Error("La IA no devolvió capas válidas");
      applyBlocks(blocks);
      setToast(`Proyecto IA aplicado · ${blocks.length} capas`);
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Error");
    } finally {
      setGenerarProyectoBusy(false);
    }
  }, [transcription, captionStyle, totalFrames, applyBlocks]);

  const animateWithAI = useCallback(async (
    clip: Clip,
    prompt: string,
    onProgress?: (pct: number) => void,
  ) => {
    const imageSrc = String(clip.props.src ?? clip.props.serverSrc ?? "");
    if (!imageSrc) return;
    const motionPrompt = prompt.trim() || "Cinematic motion, subtle camera movement";
    try {
      const res = await fetch("/api/media/img2video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageUrl: imageSrc, prompt: motionPrompt }),
      });
      let assetUrl = "";
      await readSseStream(res, (payload) => {
        if (payload.pct !== undefined) onProgress?.(payload.pct as number);
        if (payload.assetUrl) assetUrl = String(payload.assetUrl);
      });
      if (assetUrl) {
        const sec = await getVideoDurationFromUrl(assetUrl).catch(() => 6);
        const animatedClip: Clip = {
          ...clip,
          type: "video",
          props: { src: assetUrl, serverSrc: assetUrl, startAt: 0 },
          durationFrames: Math.max(MIN_CLIP_FRAMES, Math.round(sec * FPS)),
        };
        applyClips(clipsRef.current.map(c => c.id === clip.id ? animatedClip : c), true);
        setToast("Clip animado con IA");
      } else {
        setToast("No se pudo generar la animación");
      }
    } catch (e) {
      console.error("[animateWithAI]", e);
      setToast("Error al animar con IA");
    }
  }, [applyClips]);

  const handleTranscribeDone = useCallback((tr: {
    texto: string;
    serverVideoUrl?: string;
    recorte?: { inicio: number; fin: number };
    duracion?: number;
    segmentos?: TranscribeSegment[];
    palabras?: TimedWord[];
  }) => {
    if (tr.segmentos?.length || tr.texto) {
      setTranscription({
        texto: tr.texto ?? "",
        segmentos: tr.segmentos ?? [],
        palabras: tr.palabras,
      });
      setPendingCaptions(null);
      setTranscribeError(null);
    }
    if (tr.serverVideoUrl) setServerVideoUrl(tr.serverVideoUrl);
    if (!tr.serverVideoUrl && !tr.recorte && !tr.duracion) return;

    let prevVideo: Clip | null = null;
    let videoClip: Clip | null = null;
    const next = clipsRef.current.map(c => {
      if (c.type !== "video") return c;
      prevVideo = { ...c };
      let clip = c;
      if (tr.serverVideoUrl) clip = { ...clip, props: { ...clip.props, serverSrc: tr.serverVideoUrl } };
      if (tr.recorte) {
        clip = {
          ...clip,
          props: { ...clip.props, startAt: tr.recorte.inicio },
          durationFrames: Math.max(MIN_CLIP_FRAMES, Math.round((tr.recorte.fin - tr.recorte.inicio) * FPS)),
        };
      } else if (tr.duracion && tr.duracion > 0) {
        clip = { ...clip, durationFrames: Math.max(MIN_CLIP_FRAMES, Math.round(tr.duracion * FPS)) };
      }
      videoClip = clip;
      return clip;
    });

    if (videoClip && prevVideo) {
      applyClips(reflowAfterVideoChange(next, prevVideo, videoClip));
    } else {
      applyClips(next);
    }
  }, [applyClips]);

  // Editor de transcripción (T09 item 4): corrige el texto reconocido sin tocar
  // tiempos ni vídeo. `texto` (usado como contexto para "Proyecto completo con
  // IA") se recompone uniendo los segmentos para que las correcciones también
  // lleguen a la IA, no solo a los subtítulos generados después de editar.
  const editTranscriptSegment = useCallback((index: number, texto: string) => {
    setTranscription(prev => {
      if (!prev) return prev;
      const segmentos = prev.segmentos.map((s, i) => (i === index ? { ...s, texto } : s));
      return { segmentos, texto: segmentos.map(s => s.texto).join(" ") };
    });
  }, []);

  // Calcula el reemplazo de forma síncrona a partir del `transcription` actual
  // en vez de dentro del updater de `setTranscription`: React no garantiza que
  // ese updater se ejecute antes de que esta función retorne (batching), así
  // que un contador de coincidencias mutado ahí dentro llegaba siempre en 0 al
  // llamador — el reemplazo funcionaba pero el aviso decía "Sin coincidencias".
  const replaceInTranscript = useCallback((find: string, replace: string) => {
    if (!find || !transcription) return 0;
    const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi");
    let count = 0;
    const segmentos = transcription.segmentos.map(s => {
      const next = s.texto.replace(re, () => { count += 1; return replace; });
      return next === s.texto ? s : { ...s, texto: next };
    });
    if (count > 0) {
      setTranscription({ segmentos, texto: segmentos.map(s => s.texto).join(" ") });
    }
    return count;
  }, [transcription]);

  const transcribeVideo = useCallback(async () => {
    const videoClip = clipsRef.current.find(c => c.type === "video");
    if (!videoClip) {
      setToast("No hay clip de vídeo en la timeline");
      return;
    }

    const hasSource = Boolean(videoFile || videoClip.props.src || videoClip.props.serverSrc);
    if (!hasSource) {
      const msg = "Sube un vídeo en ➕ Añadir antes de transcribir";
      setTranscribeError(msg);
      setToast(msg);
      return;
    }

    setTranscribeBusy(true);
    setTranscribeError(null);
    try {
      const serverUrl = resolveServerTranscribeUrl(videoClip.props);
      let data: {
        error?: string;
        texto?: string;
        serverVideoUrl?: string;
        recorte?: { inicio: number; fin: number };
        duracion?: number;
        segmentos?: TranscribeSegment[];
        palabras?: TimedWord[];
      };

      if (serverUrl) {
        const res = await fetch("/api/transcribe-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ videoUrl: serverUrl }),
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Error al transcribir");
      } else {
        const file = await resolveVideoFileForTranscribe(
          videoFile,
          typeof videoClip.props.src === "string" ? videoClip.props.src : undefined,
          typeof videoClip.props.serverSrc === "string" ? videoClip.props.serverSrc : undefined,
        );
        if (!file) {
          throw new Error("No se pudo leer el vídeo. Vuelve a subirlo en ➕ Añadir.");
        }
        const fd = new FormData();
        fd.append("video", file);
        const res = await fetch("/api/transcribe", { method: "POST", body: fd });
        data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Error al transcribir");
      }

      if (!data.segmentos?.length && !data.texto) {
        throw new Error("No se detectó habla en el vídeo");
      }

      handleTranscribeDone({
        texto: data.texto ?? "",
        serverVideoUrl: data.serverVideoUrl,
        recorte: data.recorte,
        duracion: data.duracion,
        segmentos: data.segmentos ?? [],
        palabras: data.palabras,
      });
      setToast(`Transcripción lista · ${(data.segmentos ?? []).length} segmentos`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error al transcribir";
      setTranscribeError(msg);
      setToast(msg);
    } finally {
      setTranscribeBusy(false);
    }
  }, [videoFile, handleTranscribeDone]);

  const generateCaptions = useCallback(() => {
    if (!transcription?.segmentos.length) {
      setToast("Transcribe el vídeo primero");
      return;
    }
    const videoClip = clipsRef.current.find(c => c.type === "video");
    if (!videoClip) return;
    if (captionStyle === "words") {
      // Todos los trozos del mismo archivo (tras cortar silencios hay varios): cada uno lleva sus palabras.
      const source = videoClip.props.serverSrc || videoClip.props.src;
      const pieces = clipsRef.current.filter(c => c.type === "video" && (c.props.serverSrc || c.props.src) === source);
      const words = markEmphasis(transcription.palabras?.length ? transcription.palabras : estimateWords(transcription.segmentos));
      const byWord = generateWordCaptionClips(pieces, words, 3);
      if (byWord.length === 0) {
        setToast("No hay palabras en los tramos de vídeo que quedan en la timeline");
        return;
      }
      setPendingCaptions(byWord);
      return;
    }
    const startAt = typeof videoClip.props.startAt === "number" ? videoClip.props.startAt : 0;
    const next = generateCaptionClips(
      transcription.segmentos,
      captionStyle,
      videoClip.startFrame,
      startAt,
      3,
      videoClip.id,
    );
    if (next.length === 0) {
      setToast("No se generaron subtítulos con esos segmentos");
      return;
    }
    setPendingCaptions(next);
  }, [transcription, captionStyle]);

  const acceptCaptions = useCallback(() => {
    if (!pendingCaptions?.length) return;
    const withoutAuto = clipsRef.current.filter(c => !c.props._autoCaption);
    applyClips([...withoutAuto, ...pendingCaptions], true);
    setPendingCaptions(null);
    setToast(pendingCaptions.every(c => c.type === "wordcaptions")
      ? "Subtítulos palabra a palabra añadidos a la timeline"
      : `${pendingCaptions.length} subtítulos añadidos a la timeline`);
  }, [pendingCaptions, applyClips]);

  const discardCaptions = useCallback(() => {
    setPendingCaptions(null);
  }, []);

  const focusSubtitlesPanel = useCallback(() => {
    const vid = clipsRef.current.find(c => c.type === "video");
    if (!vid) {
      setToast("Sube un vídeo en ➕ Añadir");
      return;
    }
    setSelectedIds(new Set([vid.id]));
    if (layout.leftCollapsed) toggleLeftCollapsed();
    setSubtitlesPanelOpenSignal(s => s + 1);
  }, [layout.leftCollapsed, toggleLeftCollapsed]);

  const focusAudioPanel = useCallback(() => {
    const vid = clipsRef.current.find(c => c.type === "video");
    const audio = clipsRef.current.find(c => c.type === "audio");
    const target = vid ?? audio;
    if (target) setSelectedIds(new Set([target.id]));
    if (layout.leftCollapsed) toggleLeftCollapsed();
    setAudioPanelOpenSignal(s => s + 1);
  }, [layout.leftCollapsed, toggleLeftCollapsed]);

  const hasVideoClip = useMemo(() => clips.some(c => c.type === "video"), [clips]);
  const mainVideoClip = useMemo(() => clips.find(c => c.type === "video") ?? null, [clips]);
  const audioClips = useMemo(
    () => clips.filter(c => c.type === "audio" && c.props.src).sort((a, b) => a.track - b.track || a.startFrame - b.startFrame),
    [clips],
  );

  const editorKeyCtxRef = useRef<EditorKeyContext>(null!);
  editorKeyCtxRef.current = {
    screen,
    currentFrame,
    totalFrames,
    selectedIds,
    canDeleteSelected,
    projectName,
    clipsRef,
    undo,
    redo,
    saveProject: saveProjectRef.current,
    duplicateClip,
    splitClip,
    splitLeftAtPlayhead,
    splitRightAtPlayhead,
    toggleBookmarkAtPlayhead,
    toggleRippleEditing,
    deleteSelected,
    clearSelection,
    togglePlay,
    seekTo,
    setSelectedIds,
    setContextMenu: () => setContextMenu(null),
    setShowShortcuts,
    setIsFullscreen,
    setToast,
    toggleLeftCollapsed,
    toggleRightCollapsed,
    toggleBottomMinimized,
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handleEditorKeydown(e, () => editorKeyCtxRef.current, keybindingsRef.current);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ─── Vídeo / IA ──────────────────────────────────────────────────────────
  const uploadVideo = useCallback(async (file: File) => {
    setVideoFile(file);
    setTranscription(null);
    setPendingCaptions(null);
    const blobUrl = URL.createObjectURL(file);
    let durationFrames = CLIP_META.video.defaultDuration;
    try {
      const sec = await getVideoDurationFromFile(file);
      if (Number.isFinite(sec) && sec > 0) {
        durationFrames = Math.max(MIN_CLIP_FRAMES, Math.round(sec * FPS));
      }
    } catch { /* duración por defecto */ }

    const current = clipsRef.current;
    const videoClip: Clip = {
      id: uid(),
      type: "video",
      track: 0,
      startFrame: 0,
      durationFrames,
      props: { src: blobUrl, serverSrc: "", startAt: 0 },
    };
    const newClips = upsertMainVideo(current, videoClip);
    applyClips(newClips, true);
    const vid = newClips.find(c => c.type === "video")!;
    setSelectedIds(new Set([vid.id]));
    if (layout.leftCollapsed) toggleLeftCollapsed();
    setSubtitlesPanelOpenSignal(s => s + 1);
    setToast("Vídeo añadido · Pestaña 💬 Subtítulos");
  }, [applyClips, layout.leftCollapsed, toggleLeftCollapsed]);

  // ─── Template export/import (B5) ───────────────────────────────────────────
  const exportTemplate = useCallback((clipsToExport: Clip[], name: string, elements: CustomElement[]) => {
    const data = buildProjectFile(name, clipsToExport, elements);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${name.replace(/[^a-zA-Z0-9._-]/g, "_")}.aieditor`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (elements.length > 0) {
      setToast(`Proyecto exportado con ${elements.length} elemento(s)`);
    }
  }, []);

  const importProjectFile = useCallback(async (file: File) => {
    try {
      const project = parseProjectFile(await file.text());
      if (project.customElements && project.customElements.length > 0) {
        setCustomElements(mergeCustomElements(project.customElements));
      }

      const res = await fetch("/api/projects/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: project.name,
          clips: project.clips,
          customElements: project.customElements ?? [],
          trackNames: trackNamesToRecord({ ...DEFAULT_TRACK_NAMES }),
          renderPresetId: "1080p",
        }),
      });
      const data = await res.json() as { id?: string; dir?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Error al crear proyecto");

      enterEditor(project.clips as Clip[], project.name, data.id ?? null, data.dir ?? null, {
        customElements: project.customElements,
        trackNames: trackNamesToRecord({ ...DEFAULT_TRACK_NAMES }),
        renderPresetId: "1080p",
      });
      if (project.customElements?.length) {
        setToast(`Proyecto importado · ${project.customElements.length} elemento(s)`);
      } else {
        setToast("Proyecto importado en carpeta propia");
      }
    } catch (err: unknown) {
      alert(`Error al importar: ${err instanceof Error ? err.message : "desconocido"}`);
    }
  }, [enterEditor]);

  const duplicateCustomElementById = useCallback((id: string) => {
    setCustomElements(duplicateCustomElement(id));
    setToast("Elemento duplicado");
  }, []);

  const applyPresetToClip = useCallback((clipId: string, el: CustomElement) => {
    const clip = clipsRef.current.find(c => c.id === clipId);
    if (!clip || clip.locked) return;
    const updated = el.transform
      ? ({
          ...clip,
          type: el.clipType,
          durationFrames: Math.max(MIN_CLIP_FRAMES, Math.round(el.durationSec * FPS)),
          props: { ...el.props },
          transform: { ...el.transform },
        } as Clip)
      : withDefaultTransform({
          ...clip,
          type: el.clipType,
          durationFrames: Math.max(MIN_CLIP_FRAMES, Math.round(el.durationSec * FPS)),
          props: { ...el.props },
        });
    applyClips(clipsRef.current.map(c => c.id === clipId ? updated : c), true);
    setToast(`«${el.name}» aplicado al clip`);
  }, [applyClips]);

  const applyPresetToSelectedClip = useCallback((el: CustomElement) => {
    if (selectedIds.size !== 1) {
      setToast("Selecciona un clip en la timeline");
      return;
    }
    applyPresetToClip([...selectedIds][0], el);
  }, [selectedIds, applyPresetToClip]);

  const completeFirstRun = useCallback(async (keys?: FirstRunKeys) => {
    try {
      const body: Record<string, unknown> = {
        preferences: {
          onboardingDone: true,
          ...(keys?.textProvider ? { aiModels: { textProvider: keys.textProvider, ...keys.aiModels } } : {}),
        },
      };
      if (keys?.anthropicKey?.trim()) body.anthropicKey = keys.anthropicKey.trim();
      if (keys?.openaiKey?.trim()) body.openaiKey = keys.openaiKey.trim();
      if (keys?.minimaxKey?.trim()) body.minimaxKey = keys.minimaxKey.trim();
      if (keys?.llm) body.llm = keys.llm;
      await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch { /* ignora */ }
    setShowWizard(false);
    setWizardDone(true);
  }, []);

  // ─── First-run wizard submit (C6) ──────────────────────────────────────────
  const submitWizard = useCallback(async (keys: FirstRunKeys) => {
    await completeFirstRun(keys);
    // El proveedor puede haber cambiado → refrescar disponibilidad de IA de texto
    fetch("/api/config").then(r => r.json())
      .then((cfg: { textProviderReady?: boolean }) => setHasAiTextKey(Boolean(cfg.textProviderReady)))
      .catch(() => {});
  }, [completeFirstRun]);

  // ─── Export (usa /api/render-stream para progreso real en tiempo real) ────
  const exportVideo = useCallback(async () => {
    // "Todo el proyecto" concatena TODAS las escenas (con los cambios sin
    // guardar de la activa ya incluidos vía syncSceneClips); "Esta escena"
    // (por defecto) mantiene el comportamiento de siempre.
    const currentClips = exportScope === "project"
      ? flattenScenesForExport(syncSceneClips(scenesRef.current, activeSceneIdRef.current, clipsRef.current))
      : clipsRef.current;
    const exportTotal = calcTotal(currentClips);
    const hasVideo = currentClips.some(c =>
      c.type === "video" && (c.props.src || c.props.serverSrc),
    );
    if (!hasVideo && !confirm("No hay vídeo en el proyecto. ¿Exportar de todas formas?")) return;

    setExportStatus("bundling"); setExportPct(0);
    try {
      const exportClips = prepareClipsForExport(
        clipsForRenderWithTrackState(currentClips, trackStateRef.current),
      );
      setExportStatus("rendering");
      const res = await fetch("/api/render-stream", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({
          compositionId:"DynamicSequence",
          inputProps:{ clips:exportClips, totalFrames: exportTotal },
          width: renderPreset.width,
          height: renderPreset.height,
          projectId: activeProjectId,
        }),
      });
      if (!res.ok || !res.body) throw new Error("Error al iniciar el render");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const payload = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
          if (payload.pct !== undefined) setExportPct(payload.pct as number);
          if (payload.done) {
            setExportPct(100); setExportStatus("listo");
            const a = document.createElement("a");
            a.href = payload.downloadUrl as string;
            a.download = payload.filename as string;
            document.body.appendChild(a); a.click(); document.body.removeChild(a);
            setToast("Exportación completada");
            setTimeout(() => { setExportStatus("idle"); setExportPct(0); }, 5000);
          }
          if (payload.error) throw new Error(payload.error as string);
        }
      }
    } catch(err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error("[export]", msg);
      setExportStatus("error");
      setToast(msg ? `Error al exportar: ${msg}` : "Error al exportar");
      setTimeout(() => { setExportStatus("idle"); setExportPct(0); }, 5000);
    }
  }, [renderPreset, activeProjectId, exportScope]);

  const exporting = exportStatus==="bundling"||exportStatus==="rendering";
  /** Ir a un cambio de la propuesta: selecciona el clip si ya existe; si es nuevo, lleva el cursor a su sitio. */
  const focusProposalChange = (clipId: string, frame: number) => {
    const target = clipsRef.current.find(c => c.id === clipId);
    if (target) setSelectedIds(new Set([clipId]));
    else clearSelection();
    seekTo(Math.max(0, frame) + 1);
  };
  const askAiAboutClip = (clipId: string) => {
    setSelectedIds(new Set([clipId]));
    setIaChatOpenSignal(n => n + 1);
  };
  /** Aplicar o descartar la propuesta desde el lienzo; si el chat está cerrado, se abre para decidir allí. */
  const runProposalAction = (action: keyof ChatProposalActions) => {
    const actions = proposalActionsRef.current;
    if (actions) actions[action]();
    else setIaChatOpenSignal(n => n + 1);
  };

  const contextClip = contextMenu ? clips.find(c => c.id === contextMenu.clipId) : null;

  const statusMessage = useMemo(() => {
    if (exporting) return { text: `Exportando ${Math.round(exportPct)}%`, cls: "is-busy", dot: "loading" as const };
    if (exportStatus === "listo") return { text: "Exportación lista", cls: "is-ready", dot: "ready" as const };
    if (exportStatus === "error") return { text: "Error al exportar", cls: "is-unsaved", dot: "error" as const };
    if (saveStatus === "saving") return { text: "Guardando…", cls: "is-saving", dot: "loading" as const };
    if (saveStatus === "unsaved") return { text: "Cambios sin guardar", cls: "is-unsaved", dot: undefined };
    if (lastSavedAt) return { text: formatSaveAge(secondsSinceSave), cls: "is-ready", dot: "ready" as const };
    return { text: "Listo", cls: "", dot: undefined };
  }, [exporting, exportPct, exportStatus, saveStatus, lastSavedAt, secondsSinceSave]);

  // ─── Render ───────────────────────────────────────────────────────────────
  if (screen === "home") {
    return (
      <>
        {needsWorkspaceSetup && (
          <WorkspaceSetup
            defaultPath={defaultWorkspaceSuggestion}
            onComplete={dir => {
              setWorkspaceDir(dir);
              setNeedsWorkspaceSetup(false);
              setServerError(null);
              setToast("Carpeta de trabajo configurada");
            }}
          />
        )}
        {serverError && (
          <div className="home-server-alert" role="alert">
            <strong>Servidor desactualizado</strong>
            <p>{serverError}</p>
          </div>
        )}
        <ProjectHome
          projects={projects}
          workspaceDir={workspaceDir || defaultWorkspaceSuggestion}
          hasRecovery={recoveryBanner !== null}
          updateBanner={updateCheck.visible && updateCheck.info ? (
            <UpdateBanner
              info={updateCheck.info}
              onDismiss={updateCheck.dismiss}
              onUpdateClick={() => setShowUpdateModal(true)}
            />
          ) : undefined}
          onNewProject={openNewProject}
          onOpenProject={openSavedProject}
          onOpenProjectFolder={() => void openProjectFolder()}
          onDeleteProject={deleteProject}
          onImportProject={importProjectFile}
          onRecoverAutosave={recoverAutosave}
          onDismissRecovery={() => setRecoveryBanner(null)}
          onOpenSettings={() => setShowSettings(true)}
        />
        {pendingTemplate && (
          <NewProjectModal
            template={pendingTemplate}
            workspaceDir={workspaceDir || defaultWorkspaceSuggestion}
            onConfirm={(name, folderPath) => void confirmNewProject(name, folderPath)}
            onCancel={() => setPendingTemplate(null)}
          />
        )}
        {showWizard && !wizardDone && (
          <FirstRunWizard
            onSubmit={submitWizard}
            onSkip={() => void completeFirstRun()}
          />
        )}
        {showSettings && (
          <SettingsPanel
            onClose={() => setShowSettings(false)}
            onToast={setToast}
            onPreferencesSaved={prefs => {
              setAutoSaveEnabled(prefs.autoSave);
              setAutoSaveIntervalMs(prefs.autoSaveIntervalMs);
              defaultResolutionRef.current = prefs.defaultResolution;
              if (prefs.keybindings) keybindingsRef.current = prefs.keybindings;
            }}
            onWorkspaceChanged={dir => {
              setWorkspaceDir(dir);
              void loadWorkspace();
            }}
            onResetLayout={resetLayout}
            onUpdateClick={() => setShowUpdateModal(true)}
            onRestartOnboarding={() => { setShowSettings(false); setWizardDone(false); setShowWizard(true); }}
          />
        )}
        <UpdateModal
          open={showUpdateModal}
          updateInfo={updateCheck.info}
          onClose={() => setShowUpdateModal(false)}
          onComplete={() => {
            updateCheck.recheck();
            updateCheck.dismiss();
          }}
        />
        {toast && <div className="editor-toast">{toast}</div>}
      </>
    );
  }

  return (
    <div
      className={[
        "editor-shell",
        layout.leftCollapsed && "is-left-collapsed",
        layout.rightCollapsed && "is-right-collapsed",
        layout.bottomMinimized && "is-bottom-minimized",
      ].filter(Boolean).join(" ")}
      style={cssVars}
    >
      {/* ── TOPBAR ── */}
      <header className="topbar">
        <div className="topbar-left">
          <button type="button" className="topbar-back" onClick={goHome} title="Volver a proyectos">
            <IconBack />
            <span className="topbar-back-label">Proyectos</span>
          </button>
          <div className="topbar-divider" aria-hidden />
          <div className="topbar-project">
            <input
              className="topbar-project-name"
              value={projectName}
              onChange={e => { setProjectName(e.target.value); setSaveStatus("unsaved"); clipsDirtyRef.current = true; }}
              title={activeProjectDir ? `Carpeta: ${activeProjectDir}` : "Nombre del proyecto"}
              placeholder="Nombre del proyecto"
            />
          </div>
        </div>

        <div className="topbar-spacer" />

        {updateCheck.visible && updateCheck.info && (
          <UpdateBanner
            info={updateCheck.info}
            onDismiss={updateCheck.dismiss}
            onUpdateClick={() => setShowUpdateModal(true)}
            compact
          />
        )}

        <div className="topbar-actions">
          <div className={`status-pill ${statusMessage.cls}`} title={statusMessage.text}>
            {statusMessage.dot && <span className={`status-dot ${statusMessage.dot}`} />}
            <span>{statusMessage.text}</span>
          </div>

          {exporting && (
            <div className="topbar-export-progress" role="progressbar" aria-valuenow={exportPct} aria-valuemin={0} aria-valuemax={100}>
              <div className="topbar-export-progress-bar" style={{ width: `${exportPct}%` }} />
            </div>
          )}

          <div className="topbar-export-group">
            {scenes.length > 1 && (
              <select
                className="export-scope-select"
                value={exportScope}
                onChange={e => setExportScope(e.target.value as "scene" | "project")}
                disabled={exporting}
                title="Qué se exporta: solo esta escena, o todas concatenadas en un único vídeo"
              >
                <option value="scene">Esta escena ({fmtTime(calcTotal(clips))})</option>
                <option value="project">
                  Todo el proyecto — {scenes.length} escenas ({fmtTime(calcTotal(flattenScenesForExport(syncSceneClips(scenes, activeSceneId, clips))))})
                </option>
              </select>
            )}
            <ResolutionPicker
              renderPresetId={renderPresetId}
              onChange={setRenderPresetId}
              disabled={exporting}
            />
            <button
              type="button"
              className="toolbar-btn toolbar-btn--save"
              onClick={() => void saveProject(projectName || "Proyecto sin título")}
              title="Guardar proyecto (⌘S)"
            >
              <IconSave />
              <span>Guardar</span>
            </button>
            <button type="button" className="btn-primary" onClick={exportVideo} disabled={exporting}>
              {exporting ? <span className="spin">⟳</span> : <IconExport />}
              <span>{exporting ? "Exportando…" : exportStatus === "listo" ? "Descargado" : "Exportar MP4"}</span>
            </button>
          </div>

          <div className="topbar-divider" aria-hidden />

          <div className="topbar-utils">
            <button type="button" className="icon-btn icon-btn--labeled" onClick={() => setShowShortcuts(true)} title="Atajos de teclado (?)">
              <IconKeyboard />
              <span>Atajos</span>
            </button>
            <button type="button" className="icon-btn icon-btn--labeled" onClick={() => setShowSettings(true)} title="Ajustes">
              <IconSettings />
              <span>Ajustes</span>
            </button>
            <div className="topbar-more" style={{ position: "relative" }}>
              <button
                type="button"
                className={`icon-btn icon-btn--labeled ${showMoreMenu ? "is-active" : ""}`}
                onClick={() => setShowMoreMenu(v => !v)}
                title="Más opciones"
                aria-expanded={showMoreMenu}
              >
                <IconMore />
                <span>Más</span>
              </button>
              {showMoreMenu && (
                <>
                  <div className="dropdown-backdrop" onClick={() => setShowMoreMenu(false)} />
                  <div className="dropdown-menu">
                    <button type="button" className="dropdown-item" onClick={() => { setShowBatchExport(true); setShowMoreMenu(false); }}>
                      Exportar lote de proyectos
                    </button>
                    <div className="dropdown-divider" />
                    <button type="button" className="dropdown-item" onClick={() => { exportTemplate(clips, projectName || "proyecto", customElements); setShowMoreMenu(false); }}>
                      Exportar proyecto .aieditor
                      {customElements.length > 0 && (
                        <span className="dropdown-item-meta">+{customElements.length} elem.</span>
                      )}
                    </button>
                    <label className="dropdown-item" style={{ cursor: "pointer" }}>
                      Importar .aieditor
                      <input type="file" accept=".aieditor,.json" style={{ display: "none" }}
                        onChange={e => { const f = e.target.files?.[0]; if (f) void importProjectFile(f); e.target.value = ""; setShowMoreMenu(false); }} />
                    </label>
                    <div className="dropdown-divider" />
                    <button type="button" className="dropdown-item" onClick={() => { resetLayout(); setShowMoreMenu(false); setToast("Paneles restablecidos"); }}>
                      Restablecer paneles
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ── PANEL IZQUIERDO ── */}
      <LeftPanel
        onAddClip={addClip}
        onAddSticker={preset => addStickerFromPreset(preset, currentFrame)}
        currentFrame={currentFrame}
        onAddAssetClip={addAssetClip}
        videoFile={videoFile}
        serverVideoUrl={serverVideoUrl}
        onUploadVideo={uploadVideo}
        onApplyBlocks={applyBlocks}
        onApplyMontar={applyMontar}
        agentClips={clips}
        onFocusClip={(id) => {
          const target = clipsRef.current.find(c => c.id === id);
          if (!target) return;
          setSelectedIds(new Set([id]));
          seekTo(target.startFrame + Math.min(15, Math.floor(target.durationFrames / 2)));
        }}
        onApplyAgentResult={(next) => applyClips(next, true, "agente IA")}
        renderSize={{ width: renderPreset.width, height: renderPreset.height }}
        motionStyleId={motionStyleId}
        onAddSfx={addSfxAtPlayhead}
        onMarkBeats={markMusicBeats}
        onTranscribeDone={handleTranscribeDone}
        totalDurationSec={totalFrames / FPS}
        customElements={customElements}
        systemElements={systemElements}
        onAddCustomElement={addCustomElementToTimeline}
        onDeleteCustomElement={removeCustomElement}
        onRenameCustomElement={renameCustomElement}
        onExportCustomElements={exportCustomElementsFile}
        onImportCustomElements={importCustomElementsFile}
        onEditCustomElement={setEditingElement}
        onDuplicateCustomElement={duplicateCustomElementById}
        onApplyPresetToClip={applyPresetToSelectedClip}
        onDuplicateToLibrary={duplicateToLibrary}
        onOpenPasteModal={() => setShowElementPasteModal(true)}
        mainVideoClip={mainVideoClip}
        audioClips={audioClips}
        selectedClipIds={selectedIds}
        onChangeClipProp={updateProp}
        transcription={transcription}
        captionStyle={captionStyle}
        onCaptionStyleChange={setCaptionStyle}
        pendingCaptionCount={pendingCaptions?.length ?? 0}
        transcribeBusy={transcribeBusy}
        onTranscribeVideo={() => void transcribeVideo()}
        onGenerateCaptions={generateCaptions}
        onAcceptCaptions={acceptCaptions}
        onDiscardCaptions={discardCaptions}
        onEditTranscriptSegment={editTranscriptSegment}
        onReplaceInTranscript={replaceInTranscript}
        onGenerarProyecto={() => void generarProyectoCompleto()}
        generarProyectoBusy={generarProyectoBusy}
        onRemoveSilences={() => void removeSilences()}
        removeSilencesBusy={removeSilencesBusy}
        onNormalizeVolume={(clipId) => void normalizeClipVolume(clipId)}
        normalizingClipId={normalizingClipId}
        hasAiTextKey={hasAiTextKey}
        transcribeError={transcribeError}
        hasVideoClip={hasVideoClip}
        hasSelectedClip={selectedIds.size === 1}
        onToast={setToast}
        subtitlesPanelOpenSignal={subtitlesPanelOpenSignal}
        audioPanelOpenSignal={audioPanelOpenSignal}
        onSaveGeneratedElement={saveGeneratedElement}
        selectedVideoClip={selectedVideoClip}
        selectedClipId={selectedClip?.id ?? null}
        sceneId={activeSceneId}
        projectContextStr={projectContextStr}
        sceneContext={sceneContextForIa}
        bookmarks={bookmarks}
        projectSkills={projectSkills}
        onProjectSkillsChange={(skills: Skill[]) => {
          setProjectSkills(skills);
          projectSkillsRef.current = skills;
          clipsDirtyRef.current = true;
          setSaveStatus("unsaved");
        }}
        projectId={activeProjectId}
        aiContext={aiContext}
        onAiContextChange={(v: string) => {
          setAiContext(v);
          aiContextRef.current = v;
          clipsDirtyRef.current = true;
          setSaveStatus("unsaved");
        }}
        onProposalChange={setAiProposal}
        onFocusProposalChange={focusProposalChange}
        proposalActionsRef={proposalActionsRef}
        iaChatOpenSignal={iaChatOpenSignal}
        onIaTabActiveChange={setLeftShowsIa}
        initialChat={chatRef.current}
        onChatChange={(chat: ProjectChat) => {
          chatRef.current = chat;
          clipsDirtyRef.current = true;
          setSaveStatus("unsaved");
        }}
        bodyCollapsed={layout.leftCollapsed}
        onRequestExpand={() => { if (layout.leftCollapsed) toggleLeftCollapsed(); }}
        resizeHandle={(
          <LayoutResizeZone
            axis="left"
            getStartValue={() => leftPanelWidth}
            onCommit={setLeftWidth}
            onReset={resetLeftWidth}
            onToggleCollapse={toggleLeftCollapsed}
            collapsed={layout.leftCollapsed}
            collapseTitle={layout.leftCollapsed ? "Expandir panel izquierdo" : "Contraer panel izquierdo"}
            title="Arrastra para redimensionar · doble clic restablece · botón para contraer"
          />
        )}
      />

      {/* ── PREVIEW ── */}
      <main className="preview-panel">
        {layout.rightCollapsed && hasVideoClip && (
          <button
            type="button"
            className="preview-collapsed-hint"
            onClick={focusSubtitlesPanel}
          >
            Generar subtítulos →
          </button>
        )}
        {layout.leftCollapsed && (
          <LayoutExpandTab
            side="left"
            onClick={toggleLeftCollapsed}
            title="Mostrar panel izquierdo"
          />
        )}
        {layout.rightCollapsed && (
          <>
            <LayoutExpandTab
              side="right"
              onClick={toggleRightCollapsed}
              title="Mostrar inspector"
            />
            <LayoutResizeZone
              axis="right"
              edge="right"
              getStartValue={() => layout.rightWidth}
              onCommit={setRightWidth}
              onReset={resetRightWidth}
              onToggleCollapse={toggleRightCollapsed}
              collapsed={layout.rightCollapsed}
              collapseTitle="Expandir inspector"
              title="Arrastra para redimensionar · doble clic restablece"
            />
          </>
        )}
        {aiProposal && (
          <div className="ai-proposal-banner" role="status">
            <div className="ai-proposal-banner-text">
              <strong>✨ Propuesta de la IA</strong>
              <span>
                {aiProposal.count} cambio{aiProposal.count === 1 ? "" : "s"}
                {aiProposal.count !== aiProposal.total ? ` de ${aiProposal.total}` : ""}
                {proposalClips ? " · sin aplicar" : " · choca con una edición tuya"}
              </span>
            </div>
            {proposalClips && (
              <div className="ai-proposal-banner-toggle" role="radiogroup" aria-label="Qué se ve en el lienzo">
                <button type="button" role="radio" aria-checked={!viewProposal}
                  className={viewProposal ? "" : "active"} onClick={() => setViewProposal(false)}>
                  Ahora
                </button>
                <button type="button" role="radio" aria-checked={viewProposal}
                  className={viewProposal ? "active" : ""} onClick={() => setViewProposal(true)}>
                  Con la propuesta
                </button>
              </div>
            )}
            <div className="ai-proposal-banner-actions">
              <button type="button" className="ai-proposal-btn ai-proposal-btn--primary" disabled={!proposalClips} onClick={() => runProposalAction("apply")}>Aplicar</button>
              <button type="button" className="ai-proposal-btn" onClick={() => runProposalAction("discard")}>Descartar</button>
              <button type="button" className="ai-proposal-btn" onClick={() => setIaChatOpenSignal(n => n + 1)}>Revisar en el chat</button>
            </div>
          </div>
        )}
        <div
          className={`preview-canvas${isFullscreen ? " preview-canvas--fullscreen" : ""}`}
          ref={canvasContainerRef}
          style={isFullscreen ? undefined : previewCanvasStyle}
          onDragOver={e => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }}
          onDrop={e => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f?.type.startsWith("video/")) void uploadVideo(f);
          }}
        >
          <div
            className="preview-player-wrap"
            style={isFullscreen ? {
              width: `min(calc(100vw - 32px), calc((100vh - 32px) * ${previewAspect}))`,
              maxHeight: "calc(100vh - 32px)",
              aspectRatio: `${renderPreset.width}/${renderPreset.height}`,
            } : undefined}
          >
          <Player
            key={`player-${renderPreset.width}x${renderPreset.height}`}
            ref={playerRef}
            component={DynamicSequence as React.FC}
            inputProps={playerInputProps}
            durationInFrames={Math.max(1, playerTotalFrames)}
            fps={FPS}
            compositionWidth={renderPreset.width}
            compositionHeight={renderPreset.height}
            style={{ width:"100%", height:"100%", aspectRatio:`${renderPreset.width}/${renderPreset.height}` }}
            controls={false}
            loop={false}
            playbackRate={speed}
            acknowledgeRemotionLicense
          />
          </div>
          {clips.length === 0 && (
            <div className="preview-empty">
              <span className="preview-empty-icon">🎬</span>
              <p>Timeline vacía</p>
              <span>Arrastra un vídeo aquí o súbelo en <strong>➕ Añadir</strong></span>
            </div>
          )}
          <OnboardingTip
            visible={previewTip.visible}
            onDismiss={previewTip.dismiss}
            className="onboarding-tip--preview"
            title="Primer paso"
          >
            Sube tu vídeo principal en <strong>➕ Añadir</strong> o arrástralo aquí. Luego añade títulos y gráficos desde la timeline.
          </OnboardingTip>
          {pendingCaptions && pendingCaptions.length > 0 && (
            <div className="caption-proposal-banner caption-proposal-banner--preview">
              <div className="caption-proposal-text">
                <strong>{pendingCaptions.length} subtítulos</strong> generados
              </div>
              <div className="caption-proposal-actions">
                <button type="button" className="btn-export" onClick={acceptCaptions}>Aceptar</button>
                <button type="button" className="tpl-btn" onClick={generateCaptions}>Regenerar</button>
                <button type="button" className="tpl-btn" onClick={discardCaptions}>Descartar</button>
              </div>
            </div>
          )}
          <CanvasOverlay
            clip={showingProposal ? null : selectedClip}
            containerRef={canvasContainerRef}
            resolveTransform={getClipTransform}
            onTransformChange={updateTransform}
            onCommit={commitDrag}
            onDragStart={onTimelineDragStart}
            onPickLayer={(clipId, target) => setFocusedLayer({ clipId, target, at: Date.now() })}
          />
          <div className="preview-toolbar">
            {isFullscreen && (
              <>
                <span className="preview-badge">{fmtTime(currentFrame)} / {fmtTime(totalFrames)}</span>
                <button type="button" className="preview-tool-btn play" onClick={togglePlay} title="Play/Pausa">
                  {isPlaying ? "⏸" : "▶"}
                </button>
                <button type="button" className="preview-tool-btn" onClick={() => setIsFullscreen(false)} title="Salir (Esc)">✕</button>
              </>
            )}
            {!isFullscreen && (
              <>
            <span className="preview-badge">{renderPreset.width}×{renderPreset.height}</span>
            <span className="preview-badge">{fmtTime(totalFrames)}</span>
            {selectedClip && (
              <span className="preview-badge">{CLIP_META[selectedClip.type].label}</span>
            )}
            <button type="button" className="preview-tool-btn" onClick={() => setIsFullscreen(true)} title="Pantalla completa (F)">⛶</button>
              </>
            )}
          </div>
        </div>
      </main>

      {/* ── PANEL DERECHO (Inspector) ── */}
      {!layout.rightCollapsed && (
      <aside className="right-panel">
        <LayoutResizeZone
          axis="right"
          getStartValue={() => layout.rightWidth}
          onCommit={setRightWidth}
          onReset={resetRightWidth}
          onToggleCollapse={toggleRightCollapsed}
          collapsed={layout.rightCollapsed}
          collapseTitle="Contraer inspector"
          title="Arrastra para redimensionar · doble clic restablece · botón para contraer"
        />
        <div className="panel-body-header" style={{ borderLeft: "none" }}>Propiedades</div>
        <Inspector
          clip={selectedClip}
          currentFrame={currentFrame}
          focusedLayer={focusedLayer && selectedClip && focusedLayer.clipId === selectedClip.id ? focusedLayer : null}
          motionStyleId={motionStyleId}
          onChangeMotionStyle={(id) => {
            motionStyleIdRef.current = id;
            setMotionStyleId(id);
            setSaveStatus("unsaved");
            clipsDirtyRef.current = true;
          }}
          onChangeProp={updateProp}
          onChangeProps={updateProps}
          onChangeTime={(id, s, d) => updateClip(id, {startFrame:s, durationFrames:d})}
          onChangeTransform={(id, patch) => updateTransform(id, patch, true)}
          onToggleTransformKeyframe={(id, path, localFrame, value) => {
            const clip = clipsRef.current.find(c => c.id === id);
            if (!clip) return;
            updateAnimations(id, toggleTransformKeyframe(clip, path, localFrame, value));
          }}
          onSetKeyframeEasing={(id, localFrame, easing: LayerEase) => {
            const clip = clipsRef.current.find(c => c.id === id);
            if (!clip) return;
            const next = setKeyframeEasingAt(clip, localFrame, easing);
            if (next !== clip.animations) updateAnimations(id, next);
          }}
          onDelete={deleteClip}
          onAskAi={askAiAboutClip}
          videoFile={videoFile}
          serverVideoUrl={serverVideoUrl}
          onUploadVideo={uploadVideo}
          onSaveAsCustom={
            selectedClip && !selectedClip.locked && SAVEABLE_AS_ELEMENT.includes(selectedClip.type)
              ? saveSelectedAsCustom
              : undefined
          }
          onAnimateWithAI={animateWithAI}
          onOpenDesign={
            selectedClip && !selectedClip.locked && CLIP_META[selectedClip.type]?.fields.length
              ? () => setDesignClip({ ...selectedClip, props: { ...selectedClip.props } })
              : undefined
          }
          onApplyDesignCode={applyDesignCode}
          transcription={transcription}
          captionStyle={captionStyle}
          onCaptionStyleChange={setCaptionStyle}
          pendingCaptionCount={pendingCaptions?.length ?? 0}
          transcribeBusy={transcribeBusy}
          onTranscribeVideo={() => void transcribeVideo()}
          onGenerateCaptions={generateCaptions}
          onAcceptCaptions={acceptCaptions}
          onDiscardCaptions={discardCaptions}
          hasVideoClip={hasVideoClip}
          onFocusVideoAudio={focusSubtitlesPanel}
          onFocusAudioPanel={focusAudioPanel}
        />
      </aside>
      )}

      {/* ── BOTTOM: TRANSPORT + TIMELINE ── */}
      <div className={`bottom-area ${layout.bottomMinimized ? "bottom-area--minimized" : ""}`}>
        <LayoutResizeZone
          axis="bottom"
          getStartValue={() => layout.bottomHeight}
          onCommit={setBottomHeight}
          onReset={resetBottomHeight}
          onToggleCollapse={toggleBottomMinimized}
          collapsed={layout.bottomMinimized}
          collapseTitle={layout.bottomMinimized ? "Mostrar timeline" : "Minimizar timeline"}
          title="Arrastra para cambiar altura · doble clic restablece · botón para minimizar"
        />
        <Transport
          playerRef={playerRef}
          currentFrame={currentFrame} totalFrames={totalFrames}
          isPlaying={isPlaying}
          onSeek={seekTo} onTogglePlay={togglePlay}
          speed={speed} onSpeed={setSpeed}
          onUndo={undo} onRedo={redo}
          canUndo={canUndo} canRedo={canRedo}
          onShowShortcuts={() => setShowShortcuts(true)}
          onSplit={splitAtPlayhead}
          onDuplicate={duplicateSelected}
          onDeleteSelected={deleteSelected}
          canSplit={canSplit}
          hasSelection={hasSelection}
          canDelete={canDeleteSelected}
          rippleEditing={rippleEditing}
          onToggleRipple={toggleRippleEditing}
          timelineHidden={layout.bottomMinimized}
          onShowTimeline={toggleBottomMinimized}
        />
        {!layout.bottomMinimized && (
        <>
        <OnboardingTip
          visible={timelineTip.visible}
          onDismiss={timelineTip.dismiss}
          className="onboarding-tip--timeline"
          title="Timeline"
        >
          Arrastra clips para mover · <strong>arriba/abajo</strong> cambia pista · bordes para recortar · clic en la regla para ir a un segundo.
        </OnboardingTip>
        <Timeline
          clips={clips} totalFrames={Math.max(totalFrames, proposalOverlay?.endFrame ?? 0)} currentFrame={currentFrame}
          proposalOverlay={proposalOverlay}
          onProposalGhostClick={focusProposalChange}
          isPlaying={isPlaying}
          onSeek={seekTo}
          selectedIds={selectedIds}
          onSelectSingle={selectSingle}
          onSelectToggle={selectToggle}
          onClearSelection={clearSelection}
          onUpdateClip={updateClip}
          onApplyDragPatches={applyDragPatches}
          rippleEditing={rippleEditing}
          onAddClip={addClip}
          onAddStickerPreset={addStickerFromPreset} onAddAssetClip={addAssetClip}
          onAddCustomElement={addCustomElementToTimeline}
          customElements={allElementLibrary}
          onCommitDrag={commitDrag}
          onDragStart={onTimelineDragStart}
          onContextMenu={handleContextMenu}
          onUploadVideo={uploadVideo}
          fps={FPS}
          trackNames={trackNames}
          onRenameTrack={(track, name) => setTrackNames(prev => ({ ...prev, [track]: name }))}
          trackState={trackState}
          onToggleTrackMute={toggleTrackMute}
          onToggleTrackHidden={toggleTrackHidden}
          bookmarks={bookmarks}
          onBookmarkSeek={seekTo}
          onBookmarkRemove={removeBookmark}
          onBookmarkEdit={editBookmark}
          scenes={scenes}
          activeSceneId={activeSceneId}
          onSceneSwitch={switchScene}
          onSceneAdd={addScene}
          onSceneRename={renameScene}
          onSceneDelete={deleteScene}
          onSceneDuplicate={duplicateSceneAction}
          waveformCache={waveformCache}
        />
        </>
        )}
      </div>

      {contextMenu && contextClip && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          items={[
            { label: "✨ Pedir a la IA…", onClick: () => askAiAboutClip(contextClip.id) },
            { label: "Duplicar", shortcut: "Ctrl+D", onClick: () => duplicateClip(contextClip.id) },
            {
              label: "Separar aquí",
              shortcut: "S",
              onClick: () => splitClip(contextClip.id, currentFrame, "both"),
              disabled: currentFrame <= contextClip.startFrame || currentFrame >= contextClip.startFrame + contextClip.durationFrames,
            },
            {
              label: "Quedarse con la izquierda",
              shortcut: "Q",
              onClick: () => splitClip(contextClip.id, currentFrame, "left"),
              disabled: currentFrame <= contextClip.startFrame || currentFrame >= contextClip.startFrame + contextClip.durationFrames,
            },
            {
              label: "Quedarse con la derecha",
              shortcut: "W",
              onClick: () => splitClip(contextClip.id, currentFrame, "right"),
              disabled: currentFrame <= contextClip.startFrame || currentFrame >= contextClip.startFrame + contextClip.durationFrames,
            },
            {
              label: "Separar audio del vídeo",
              onClick: () => separateVideoAudio(contextClip.id),
              disabled: contextClip.type !== "video"
                || (!contextClip.props.src && !contextClip.props.serverSrc)
                || !!contextClip.props._linkedAudioId,
            },
            {
              label: "Añadir transición",
              disabled: !canInsertTransitionAfter(clips, contextClip.id),
              children: TRANS.map(t => ({
                label: t.label,
                disabled: !canInsertTransitionAfter(clips, contextClip.id),
                onClick: () => {
                  const next = insertTransitionAtCut(
                    clipsRef.current,
                    contextClip.id,
                    t.value as TransitionSubtipo,
                    "after",
                  );
                  if (next) {
                    applyClips(next, true);
                    setToast(`Transición ${t.label} añadida`);
                  } else {
                    setToast("No hay corte adyacente para la transición");
                  }
                },
              })),
            },
            {
              label: "Usar como música de fondo",
              onClick: () => updateProps(contextClip.id, {
                rolAudio: "musica",
                volume: contextClip.props.volume ?? 0.35,
                duckLevel: contextClip.props.duckLevel ?? 0.3,
                fadeIn: contextClip.props.fadeIn ?? 30,
                fadeOut: contextClip.props.fadeOut ?? 30,
              }),
              disabled: contextClip.type !== "audio" || contextClip.props.rolAudio === "musica",
            },
            { label: "—", onClick: () => {} },
            { label: "Copiar estilo", onClick: () => copyStyle(contextClip.id) },
            { label: "Pegar estilo", onClick: () => pasteStyle(contextClip.id), disabled: !styleClipboardRef.current },
            ...(!contextClip.locked && CLIP_META[contextClip.type]?.fields.length
              ? [{ label: "✎ Diseñar (visual + código)", onClick: () => setDesignClip({ ...contextClip, props: { ...contextClip.props } }) }]
              : []),
            ...(SAVEABLE_AS_ELEMENT.includes(contextClip.type) && !contextClip.locked
              ? [{ label: "★ Guardar en Mis elementos", onClick: () => saveClipAsCustom(contextClip) }]
              : []),
            ...(!contextClip.locked && customElements.some(e => e.clipType === contextClip.type)
              ? [{
                  label: "Aplicar preset",
                  children: customElements
                    .filter(e => e.clipType === contextClip.type)
                    .map(el => ({
                      label: `${el.icon} ${el.name}`,
                      onClick: () => applyPresetToClip(contextClip.id, el),
                    })),
                }]
              : []),
            { label: "—", onClick: () => {} },
            { label: contextClip.locked ? "Desbloquear" : "Bloquear", onClick: () => toggleLock(contextClip.id) },
            { label: "—", onClick: () => {} },
            { label: "Eliminar", shortcut: "Del", onClick: () => deleteSelected(), danger: true, disabled: contextClip.locked },
          ]}
        />
      )}

      {/* ── F2 — Shortcuts overlay ── */}
      {showShortcuts && (
        <ShortcutsOverlay onClose={() => setShowShortcuts(false)} />
      )}

      {/* ── Ajustes ── */}
      {showSettings && (
        <SettingsPanel
          onClose={() => setShowSettings(false)}
          onToast={setToast}
          onPreferencesSaved={prefs => {
            setAutoSaveEnabled(prefs.autoSave);
            setAutoSaveIntervalMs(prefs.autoSaveIntervalMs);
            defaultResolutionRef.current = prefs.defaultResolution;
            if (prefs.keybindings) keybindingsRef.current = prefs.keybindings;
          }}
          onWorkspaceChanged={dir => setWorkspaceDir(dir)}
          onResetLayout={resetLayout}
          onUpdateClick={() => setShowUpdateModal(true)}
          onRestartOnboarding={() => { setShowSettings(false); setWizardDone(false); setShowWizard(true); }}
        />
      )}

      {showBatchExport && (
        <BatchExportModal
          projects={projects.map(p => ({ id: p.id, name: p.nombre }))}
          currentProjectId={activeProjectId}
          onClose={() => setShowBatchExport(false)}
          onToast={setToast}
        />
      )}

      <UpdateModal
        open={showUpdateModal}
        updateInfo={updateCheck.info}
        onClose={() => setShowUpdateModal(false)}
        onComplete={() => {
          updateCheck.recheck();
          updateCheck.dismiss();
        }}
      />

      {saveElementModal && (
        <SaveElementModal
          clip={saveElementModal}
          defaultName={blockSummary(saveElementModal.type, saveElementModal.props)}
          defaultIcon={CLIP_META[saveElementModal.type]?.icon ?? "✦"}
          existingElements={customElements}
          onSave={confirmSaveElement}
          onClose={() => setSaveElementModal(null)}
        />
      )}

      {editingElement && (
        <ElementEditorModal
          element={editingElement}
          onSave={saveEditedElement}
          onClose={() => setEditingElement(null)}
        />
      )}

      {designClip && CLIP_META[designClip.type] && (
        <ClipDesignModal
          clip={designClip}
          meta={CLIP_META[designClip.type]}
          fps={FPS}
          hasTransform={TRANSFORM_TYPES.includes(designClip.type)}
          defaultTransform={DEFAULT_TRANSFORMS[designClip.type] ?? DEFAULT_TRANSFORM}
          getTransform={getClipTransform}
          withDefaultTransform={withDefaultTransform}
          onApply={applyClipDesign}
          onClose={() => setDesignClip(null)}
        />
      )}

      {showElementPasteModal && (
        <ElementPackPasteModal
          onClose={() => setShowElementPasteModal(false)}
          onImport={importElementJsonFromLlm}
        />
      )}

      {toast && <div className="editor-toast">{toast}</div>}

      {externalChange && (
        <div className="external-change-banner" role="alert">
          <span>
            <strong>El proyecto ha cambiado fuera del editor.</strong> Tienes cambios sin guardar aquí.
          </span>
          <button
            type="button"
            className="btn-primary"
            title="Carga la versión externa. Tus cambios quedan en Deshacer."
            onClick={() => void loadExternalProject(true)}
          >
            Cargar cambios externos
          </button>
          <button
            type="button"
            className="home-btn-ghost"
            title="Sigue con tu versión; al guardar sustituirá a la externa."
            onClick={keepLocalVersion}
          >
            Mantener los míos
          </button>
        </div>
      )}

      {/* ── C6 — First-run wizard ── */}
      {showWizard && !wizardDone && (
        <FirstRunWizard
          onSubmit={submitWizard}
          onSkip={() => void completeFirstRun()}
        />
      )}

    </div>
  );
};
