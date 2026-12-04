import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { SFX_CATALOG } from "../../registry/sfxCatalog";
import { CraftReview } from "./CraftReview";
import type { ClipType } from "../../compositions/DynamicSequence";
import type { CustomElement } from "../customElements";
import type { ProposedBlock } from "../utils/proposedBlocks";
import { CLIP_META, ADD_CLIP_CATEGORIES } from "../../registry";
import { FPS } from "../utils/constants";
import { elementPreviewText } from "../utils/proposedBlocks";
import type { Clip } from "../../compositions/DynamicSequence";
import { OnboardingTip, useOnboardingTip } from "../OnboardingTip";
import { clipsToSrt, clipsToVtt, type CaptionStyle } from "../utils/captions";
import type { Skill } from "../../registry/skills";
import type { TimelineBookmark } from "../utils/timelineExtras";
import type { ProjectChat } from "../utils/projectStorage";
import { IAPanel } from "./IAPanel";
import { ElementCreateWithIa } from "./ia/ElementCreateWithIa";
import { VideoInspectorTools } from "./VideoInspectorTools";
import { AudioMixerPanel } from "./AudioMixerPanel";
import { StickerLibrary } from "./StickerLibrary";
import {
  IconAdd, IconMedia, IconSpark, IconSubtitles, IconVolume,
} from "./EditorIcons";

type AssetItem = {
  name: string;
  url: string;
  size: number;
  updatedAt: string;
};

type Tab = "add" | "audio" | "subtitles" | "assets" | "ia";

type Props = {
  onAddClip: (type: ClipType, atFrame: number, trackIndex?: number) => void;
  onAddSticker?: (preset: import("../../elements/stickerCatalog").StickerPreset) => void;
  currentFrame: number;
  onAddAssetClip: (type: "video" | "image" | "audio", url: string, atFrame: number, trackIndex?: number, options?: { asBackgroundMusic?: boolean }) => void;
  videoFile: File | null;
  serverVideoUrl: string | null;
  onUploadVideo: (file: File) => void;
  onApplyBlocks: (blocks: ProposedBlock[]) => void;
  onApplyMontar?: (proposal: import("../utils/proposedBlocks").MontarProyectoProposal, replaceTimeline: boolean) => void;
  onTranscribeDone: (data: {
    texto: string;
    serverVideoUrl?: string;
    recorte?: { inicio: number; fin: number };
    duracion?: number;
    segmentos?: import("../utils/captions").TranscribeSegment[];
  }) => void;
  totalDurationSec: number;
  customElements: CustomElement[];
  systemElements: CustomElement[];
  onAddCustomElement: (element: CustomElement, atFrame: number, trackIndex?: number) => void;
  onDeleteCustomElement: (id: string) => void;
  onRenameCustomElement: (id: string, name: string) => void;
  onExportCustomElements: () => void;
  onImportCustomElements: (file: File) => void;
  onEditCustomElement: (element: CustomElement) => void;
  onDuplicateCustomElement: (id: string) => void;
  onApplyPresetToClip: (element: CustomElement) => void;
  onDuplicateToLibrary: (element: CustomElement) => void;
  onOpenPasteModal: () => void;
  mainVideoClip: Clip | null;
  audioClips: Clip[];
  selectedClipIds: Set<string>;
  onChangeClipProp: (id: string, key: string, value: unknown) => void;
  transcription: { texto: string; segmentos: import("../utils/captions").TranscribeSegment[] } | null;
  captionStyle: CaptionStyle;
  onCaptionStyleChange: (style: CaptionStyle) => void;
  pendingCaptionCount: number;
  transcribeBusy: boolean;
  onTranscribeVideo: () => void;
  onGenerateCaptions: () => void;
  onAcceptCaptions: () => void;
  onDiscardCaptions: () => void;
  onEditTranscriptSegment: (index: number, texto: string) => void;
  onReplaceInTranscript: (find: string, replace: string) => number;
  transcribeError?: string | null;
  onGenerarProyecto?: () => void;
  generarProyectoBusy?: boolean;
  onRemoveSilences?: () => void;
  removeSilencesBusy?: boolean;
  onNormalizeVolume?: (clipId: string) => void;
  normalizingClipId?: string | null;
  hasAiTextKey?: boolean;
  hasVideoClip: boolean;
  hasSelectedClip: boolean;
  onToast?: (msg: string) => void;
  subtitlesPanelOpenSignal: number;
  audioPanelOpenSignal: number;
  onSaveGeneratedElement: (element: CustomElement) => Promise<void> | void;
  bodyCollapsed: boolean;
  onRequestExpand: () => void;
  resizeHandle: React.ReactNode;
  selectedVideoClip?: Clip | null;
  selectedClipId?: string | null;
  sceneId?: string;
  projectContextStr?: string;
  sceneContext?: { activeName: string; scenes: { name: string; durationSec: number; clipCount: number }[] };
  bookmarks?: TimelineBookmark[];
  projectSkills?: Skill[];
  onProjectSkillsChange?: (skills: Skill[]) => void;
  projectId?: string | null;
  aiContext?: string;
  onAiContextChange?: (v: string) => void;
  initialChat?: ProjectChat;
  onChatChange?: (chat: ProjectChat) => void;
  /** Clips actuales para el agente de chat (Fase 2). */
  agentClips?: Clip[];
  /** Resolución del proyecto — para que la IA componga en el lienzo real. */
  renderSize?: { width: number; height: number };
  motionStyleId?: string;
  /** Añade un efecto de sonido con su golpe en el cursor. */
  onAddSfx?: (kind: string) => void;
  /** Pone marcadores en los golpes de un clip de música. */
  onMarkBeats?: (clipId: string) => void;
  /** Selecciona un clip y lleva el cursor a él (desde la revisión de oficio). */
  onFocusClip?: (clipId: string) => void;
  /** Propuesta pendiente del chat → el editor la pinta en timeline y lienzo. */
  onProposalChange?: (state: import("./ia/ChatAgentPanel").ChatProposalState | null) => void;
  onFocusProposalChange?: (clipId: string, frame: number) => void;
  proposalActionsRef?: import("react").MutableRefObject<import("./ia/ChatAgentPanel").ChatProposalActions | null>;
  /** Cambia cuando el editor pide abrir IA → Chat. */
  iaChatOpenSignal?: number;
  /** Avisa de si la pestaña visible es la de IA (necesita más ancho que el resto). */
  onIaTabActiveChange?: (active: boolean) => void;
  onApplyAgentResult?: (clips: Clip[]) => void;
};

function PanelAccordion({
  title, open, onToggle, children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className={`panel-accordion ${open ? "is-open" : ""}`}>
      <button type="button" className="panel-accordion-header" onClick={onToggle} aria-expanded={open}>
        <span className="panel-accordion-chevron" aria-hidden>{open ? "▾" : "▸"}</span>
        {title}
      </button>
      {open && <div className="panel-accordion-body">{children}</div>}
    </div>
  );
}

export function LeftPanel({
  onAddClip, onAddSticker, currentFrame,
  onAddAssetClip, videoFile, onUploadVideo,
  onApplyBlocks, onApplyMontar, totalDurationSec,
  customElements, systemElements, onAddCustomElement,
  onDeleteCustomElement, onRenameCustomElement,
  onExportCustomElements, onImportCustomElements, onEditCustomElement,
  onDuplicateCustomElement, onApplyPresetToClip, onDuplicateToLibrary,
  onOpenPasteModal, hasSelectedClip, onToast,
  mainVideoClip, audioClips, selectedClipIds, onChangeClipProp,
  transcription, captionStyle, onCaptionStyleChange,
  pendingCaptionCount, transcribeBusy,
  onTranscribeVideo, onGenerateCaptions, onAcceptCaptions, onDiscardCaptions,
  onEditTranscriptSegment, onReplaceInTranscript,
  transcribeError, onGenerarProyecto, generarProyectoBusy, hasAiTextKey,
  onRemoveSilences, removeSilencesBusy,
  onNormalizeVolume, normalizingClipId,
  hasVideoClip,
  subtitlesPanelOpenSignal, audioPanelOpenSignal, onSaveGeneratedElement,
  bodyCollapsed, onRequestExpand, resizeHandle, selectedVideoClip, selectedClipId, sceneId, projectContextStr, sceneContext,
  bookmarks = [], projectSkills, onProjectSkillsChange,
  projectId, aiContext, onAiContextChange, initialChat, onChatChange,
  agentClips, onApplyAgentResult, renderSize, onFocusClip, motionStyleId, onAddSfx, onMarkBeats,
  onProposalChange, onFocusProposalChange, proposalActionsRef, iaChatOpenSignal, onIaTabActiveChange,
}: Props) {
  const [tab, setTab] = useState<Tab>("add");
  const [craftOpen, setCraftOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = { video: true };
    ADD_CLIP_CATEGORIES.forEach(c => { init[c.id] = !!c.defaultOpen; });
    return init;
  });
  const exportSubtitlesFile = useCallback((format: "srt" | "vtt") => {
    const source = agentClips ?? [];
    const text = format === "srt" ? clipsToSrt(source) : clipsToVtt(source);
    const blob = new Blob([text], { type: format === "srt" ? "application/x-subrip" : "text/vtt" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `subtitulos-${new Date().toISOString().slice(0, 10)}.${format}`;
    a.click();
    URL.revokeObjectURL(a.href);
  }, [agentClips]);
  const hasExportableCaptions = useMemo(
    () => clipsToSrt(agentClips ?? []).length > 0,
    [agentClips],
  );

  const [assetTab, setAssetTab] = useState<"video" | "image" | "audio">("video");
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [assetSearch, setAssetSearch] = useState("");
  const [elementSearch, setElementSearch] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [uploadingAsset, setUploadingAsset] = useState(false);
  const [dragOverUpload, setDragOverUpload] = useState(false);
  const [iaAvailable, setIaAvailable] = useState(false);
  const [iaCreatorOpen, setIaCreatorOpen] = useState(false);

  const videoInputRef = useRef<HTMLInputElement>(null);
  const importElementsRef = useRef<HTMLInputElement>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);

  const iaTip = useOnboardingTip("ia-panel", tab === "ia" && !bodyCollapsed);

  useEffect(() => {
    fetch("/api/config")
      .then(r => r.json())
      .then((c: { textProviderReady?: boolean; hasAnthropic?: boolean; hasOpenAI?: boolean; hasMinimax?: boolean; hasCustom?: boolean; hasHiggsfield?: boolean; hasHeygen?: boolean }) => {
        setIaAvailable(!!(c.textProviderReady || c.hasAnthropic || c.hasOpenAI || c.hasMinimax || c.hasCustom || c.hasHiggsfield || c.hasHeygen));
      })
      .catch(() => setIaAvailable(false));
  }, []);

  // Bug real confirmado: `onRequestExpand` llega como función inline desde
  // EditorApp (nueva referencia en CADA render), así que si estaba en las deps de
  // este efecto, cualquier render del editor — incluido cambiar a OTRA pestaña —
  // volvía a disparar el efecto con la misma señal (que nunca vuelve a 0) y
  // forzaba de vuelta a "Subtítulos"/"Audio" sin que el usuario lo pidiera. Fix:
  // solo reaccionar cuando la señal CAMBIA de verdad (se compara contra la última
  // vista en un ref), leyendo `bodyCollapsed`/`onRequestExpand` por closure sin
  // que formen parte del disparador.
  const lastSubtitlesSignal = useRef(subtitlesPanelOpenSignal);
  useEffect(() => {
    if (subtitlesPanelOpenSignal === lastSubtitlesSignal.current) return;
    lastSubtitlesSignal.current = subtitlesPanelOpenSignal;
    if (!subtitlesPanelOpenSignal) return;
    if (bodyCollapsed) onRequestExpand();
    setTab("subtitles");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberado: bodyCollapsed/onRequestExpand se leen por closure (valor actual), no deben disparar el efecto
  }, [subtitlesPanelOpenSignal]);

  const lastIaChatSignal = useRef(iaChatOpenSignal);
  useEffect(() => {
    if (iaChatOpenSignal === lastIaChatSignal.current) return;
    lastIaChatSignal.current = iaChatOpenSignal;
    if (!iaChatOpenSignal) return;
    if (bodyCollapsed) onRequestExpand();
    setTab("ia");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberado: bodyCollapsed/onRequestExpand se leen por closure (valor actual), no deben disparar el efecto
  }, [iaChatOpenSignal]);

  const iaTabActiveRef = useRef(onIaTabActiveChange);
  iaTabActiveRef.current = onIaTabActiveChange;
  useEffect(() => { iaTabActiveRef.current?.(tab === "ia"); }, [tab]);

  const lastAudioSignal = useRef(audioPanelOpenSignal);
  useEffect(() => {
    if (audioPanelOpenSignal === lastAudioSignal.current) return;
    lastAudioSignal.current = audioPanelOpenSignal;
    if (!audioPanelOpenSignal) return;
    if (bodyCollapsed) onRequestExpand();
    setTab("audio");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberado: bodyCollapsed/onRequestExpand se leen por closure (valor actual), no deben disparar el efecto
  }, [audioPanelOpenSignal]);

  const loadAssets = useCallback(async () => {
    try {
      const res = await fetch(`/api/assets?type=${assetTab}`);
      if (res.ok) setAssets(await res.json());
      else setAssets([]);
    } catch {
      setAssets([]);
    }
  }, [assetTab]);

  useEffect(() => {
    if (tab === "assets") void loadAssets();
  }, [tab, assetTab, loadAssets]);

  const uploadAsset = async (file: File) => {
    setUploadingAsset(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`/api/assets/upload?type=${assetTab}`, { method: "POST", body: fd });
      if (res.ok) await loadAssets();
      else onToast?.("Error al subir el archivo");
    } finally {
      setUploadingAsset(false);
    }
  };

  const deleteAsset = async (name: string) => {
    await fetch(`/api/assets/${assetTab}/${encodeURIComponent(name)}`, { method: "DELETE" }).catch(() => {});
    setAssets(prev => prev.filter(a => a.name !== name));
  };

  const filteredAssets = useMemo(
    () => assets.filter(a => a.name.toLowerCase().includes(assetSearch.toLowerCase())),
    [assets, assetSearch],
  );

  const filteredCustom = useMemo(() => {
    const q = elementSearch.toLowerCase();
    return q ? customElements.filter(e => e.name.toLowerCase().includes(q)) : customElements;
  }, [customElements, elementSearch]);

  const filteredSystem = useMemo(() => {
    const q = elementSearch.toLowerCase();
    return q ? systemElements.filter(e => e.name.toLowerCase().includes(q)) : systemElements;
  }, [systemElements, elementSearch]);

  const toggleSection = (id: string) =>
    setOpenSections(prev => ({ ...prev, [id]: !prev[id] }));

  const selectTab = (id: Tab) => {
    setTab(id);
    if (bodyCollapsed) onRequestExpand();
  };

  const renderClipCards = (types: ClipType[]) => types.map(type => {
    const m = CLIP_META[type];
    if (!m) return null;
    return (
      <div
        key={type}
        className="template-card"
        draggable
        onDragStart={e => {
          e.dataTransfer.setData("clipType", type);
          e.dataTransfer.effectAllowed = "copy";
        }}
        onClick={() => onAddClip(type, currentFrame)}
      >
        <div style={{ fontSize: 22, width: 36, textAlign: "center" }}>{m.icon}</div>
        <div className="template-info">
          <div className="template-name">{m.label}</div>
          <div className="template-desc">{(m.defaultDuration / FPS).toFixed(0)}s · arrastra o clic</div>
        </div>
      </div>
    );
  });

  const renderElementCard = (
    el: CustomElement,
    opts: { deletable?: boolean; duplicatable?: boolean; editable?: boolean; showApply?: boolean; duplicateInLibrary?: boolean },
  ) => (
    <div key={el.id} className="custom-element-card">
      <div
        className="template-card"
        draggable
        onDragStart={e => {
          e.dataTransfer.setData("customElementId", el.id);
          e.dataTransfer.effectAllowed = "copy";
        }}
        onClick={() => onAddCustomElement(el, currentFrame)}
      >
        <div style={{ fontSize: 22, width: 36, textAlign: "center" }}>{el.icon}</div>
        <div className="template-info">
          {renamingId === el.id ? (
            <input
              className="custom-element-rename"
              autoFocus
              value={renameValue}
              onClick={e => e.stopPropagation()}
              onChange={e => setRenameValue(e.target.value)}
              onBlur={() => {
                const v = renameValue.trim();
                if (v && v !== el.name) onRenameCustomElement(el.id, v);
                setRenamingId(null);
              }}
              onKeyDown={e => {
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                if (e.key === "Escape") setRenamingId(null);
              }}
            />
          ) : (
            <div
              className="template-name"
              onDoubleClick={e => { e.stopPropagation(); setRenamingId(el.id); setRenameValue(el.name); }}
              title="Doble clic para renombrar"
            >
              {el.name}
            </div>
          )}
          <div className="template-desc">
            {CLIP_META[el.clipType]?.label ?? el.clipType} · {el.durationSec.toFixed(0)}s
            <span className="custom-element-snippet"> · {elementPreviewText(el)}</span>
          </div>
        </div>
      </div>
      {opts.showApply && (
        <button
          type="button"
          className="custom-element-apply"
          disabled={!hasSelectedClip}
          title={hasSelectedClip ? "Aplicar al clip seleccionado" : "Selecciona un clip"}
          onClick={() => onApplyPresetToClip(el)}
        >✓</button>
      )}
      {opts.editable && (
        <button type="button" className="custom-element-edit" title="Editar"
          onClick={e => { e.stopPropagation(); onEditCustomElement(el); }}>✎</button>
      )}
      {opts.duplicatable && (
        <button type="button" className="custom-element-dup" title="Duplicar en biblioteca"
          onClick={e => {
            e.stopPropagation();
            if (opts.duplicateInLibrary) onDuplicateCustomElement(el.id);
            else onDuplicateToLibrary(el);
          }}>⎘</button>
      )}
      {opts.deletable && (
        <button type="button" className="custom-element-delete" title="Eliminar"
          onClick={e => { e.stopPropagation(); onDeleteCustomElement(el.id); }}>✕</button>
      )}
    </div>
  );

  const NAV = useMemo(() => {
    const items: {
      id: Tab;
      label: string;
      hint: string;
      Icon: ComponentType<{ className?: string }>;
    }[] = [
      { id: "add", label: "Añadir", hint: "Vídeo, clips y elementos", Icon: IconAdd },
      { id: "audio", label: "Audio", hint: "Volumen del vídeo y pistas", Icon: IconVolume },
      { id: "subtitles", label: "Subtítulos", hint: "Transcribir y estilizar", Icon: IconSubtitles },
      { id: "assets", label: "Media", hint: "Vídeos, imágenes y audio", Icon: IconMedia },
    ];
    if (iaAvailable) {
      items.push({ id: "ia", label: "IA", hint: "Generar con IA", Icon: IconSpark });
    }
    return items;
  }, [iaAvailable]);

  const panelMeta: Record<Tab, { title: string; hint: string }> = {
    add: { title: "Añadir al vídeo", hint: "Sube tu vídeo principal y arrastra clips a la timeline." },
    audio: { title: "Mezcla de audio", hint: "Volumen del vídeo y pistas de audio independientes." },
    subtitles: { title: "Subtítulos", hint: "Transcripción local con Whisper — no requiere API key." },
    assets: { title: "Biblioteca de media", hint: "Archivos reutilizables para tu proyecto." },
    ia: { title: "Asistente IA", hint: "Monta, genera y edita con la IA que elijas." },
  };

  return (
    <aside className={`left-panel ${bodyCollapsed ? "left-panel--nav-only" : ""}`}>
      <nav className="panel-nav" aria-label="Panel lateral">
        {NAV.map(n => (
          <button
            key={n.id}
            type="button"
            className={`panel-nav-btn ${tab === n.id ? "active" : ""}`}
            onClick={() => selectTab(n.id)}
            title={n.hint}
            aria-current={tab === n.id ? "page" : undefined}
          >
            <span className="nav-icon"><n.Icon /></span>
            {!bodyCollapsed && <span className="nav-label">{n.label}</span>}
            {n.id === "subtitles" && (pendingCaptionCount > 0 || transcribeBusy) && (
              <span className="panel-nav-badge" aria-label={transcribeBusy ? "Transcribiendo" : `${pendingCaptionCount} subtítulos pendientes`}>
                {transcribeBusy ? "⟳" : pendingCaptionCount}
              </span>
            )}
          </button>
        ))}
      </nav>

      {!bodyCollapsed && (
        <div className="panel-body">
          <div className="panel-body-header">
            <div className="panel-body-title">{panelMeta[tab].title}</div>
            <div className="panel-body-subtitle">{panelMeta[tab].hint}</div>
          </div>
          <div className="tab-content">
            {tab === "add" && (
              <div className="add-panel-sections">
                {/*
                  Acciones rápidas: antes cada una de estas vivía suelta en su
                  propia pestaña sin ningún punto central que las agrupara —
                  el usuario tenía que ya saber que "transcribir" está en
                  Subtítulos, que "analizar" está detrás de Director IA en
                  Chat, etc. (pedido directo: "no termino de entender nada de
                  eso"). Este bloque no añade funciones nuevas (salvo el aviso
                  de "Unir vídeos", que documenta un flujo manual que ya
                  existe pero nadie descubría) — solo agrupa y hace visibles
                  las que ya existían, cada una a un clic de su pestaña real.
                */}
                <div className="quick-actions">
                  <div className="quick-actions-title">Acciones rápidas</div>
                  <div className="quick-actions-grid">
                    <button type="button" className="quick-action-card" onClick={() => selectTab("subtitles")}>
                      <span className="quick-action-icon">🎙</span>
                      <span className="quick-action-label">Transcribir vídeo</span>
                      <span className="quick-action-caption">Convierte el audio en texto y genera subtítulos</span>
                    </button>
                    <button type="button" className="quick-action-card" onClick={() => selectTab("subtitles")}>
                      <span className="quick-action-icon">🔇</span>
                      <span className="quick-action-label">Quitar silencios</span>
                      <span className="quick-action-caption">Recorta las pausas mudas automáticamente</span>
                    </button>
                    <button type="button" className="quick-action-card" onClick={() => selectTab("ia")}>
                      <span className="quick-action-icon">🔍</span>
                      <span className="quick-action-label">Analizar mi proyecto</span>
                      <span className="quick-action-caption">La IA revisa el timeline y sugiere mejoras</span>
                    </button>
                    <button type="button" className="quick-action-card" onClick={() => selectTab("ia")}>
                      <span className="quick-action-icon">✂️</span>
                      <span className="quick-action-label">Cortar con IA</span>
                      <span className="quick-action-caption">Pide en el chat, p.ej. "corta el vídeo en el segundo 8"</span>
                    </button>
                    <button type="button" className="quick-action-card" aria-expanded={craftOpen} onClick={() => setCraftOpen(o => !o)}>
                      <span className="quick-action-icon">🎯</span>
                      <span className="quick-action-label">Revisar oficio</span>
                      <span className="quick-action-caption">Ritmo, entradas, curvas y textos. Sin IA ni tokens</span>
                    </button>
                    <button type="button" className="quick-action-card" onClick={() => selectTab("assets")}>
                      <span className="quick-action-icon">🎬</span>
                      <span className="quick-action-label">Unir varios vídeos</span>
                      <span className="quick-action-caption">Súbelos en Media y arrástralos a la timeline uno tras otro — se reproducen en orden</span>
                    </button>
                  </div>
                  {craftOpen && (
                    <CraftReview clips={agentClips ?? []} size={renderSize ?? { width: 1920, height: 1080 }} onFocusClip={onFocusClip} />
                  )}
                </div>

                <PanelAccordion title="Vídeo" open={openSections.video} onToggle={() => toggleSection("video")}>
                  <div
                    className="upload-zone"
                    onClick={() => videoInputRef.current?.click()}
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => {
                      e.preventDefault();
                      const f = e.dataTransfer.files[0];
                      if (f?.type.startsWith("video/")) void onUploadVideo(f);
                    }}
                  >
                    <span className="upload-icon">🎬</span>
                    <p className="upload-text">
                      {videoFile
                        ? <strong style={{ color: "var(--accent)" }}>{videoFile.name}</strong>
                        : <><strong>Subir vídeo</strong><br />o arrastra aquí</>}
                    </p>
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/*"
                      hidden
                      onChange={e => { const f = e.target.files?.[0]; if (f) void onUploadVideo(f); }}
                    />
                  </div>
                  {(videoFile || hasVideoClip) && (
                    <div className="video-quick-actions">
                      <button
                        type="button"
                        className="btn-ia"
                        style={{ flex: 1 }}
                        onClick={() => setTab("audio")}
                      >
                        🔊 Audio
                      </button>
                      <button
                        type="button"
                        className="btn-ia"
                        style={{ flex: 1 }}
                        onClick={() => setTab("subtitles")}
                      >
                        💬 Subtítulos
                      </button>
                    </div>
                  )}
                </PanelAccordion>

                <PanelAccordion title="Mis elementos" open={openSections.elements !== false} onToggle={() => toggleSection("elements")}>
                  <input
                    className="panel-search custom-elements-search"
                    placeholder="Buscar elementos…"
                    value={elementSearch}
                    onChange={e => setElementSearch(e.target.value)}
                  />
                  <div className="custom-elements-toolbar">
                    <button type="button" className="tpl-btn" onClick={onExportCustomElements} disabled={customElements.length === 0}>↓ Exportar</button>
                    <button type="button" className="tpl-btn" onClick={() => importElementsRef.current?.click()}>↑ Importar</button>
                    <button type="button" className="tpl-btn" onClick={onOpenPasteModal}>{"{ }"} Pegar</button>
                    {iaAvailable && (
                      <button type="button" className={`tpl-btn${iaCreatorOpen ? " active" : ""}`} onClick={() => setIaCreatorOpen(o => !o)}>✨ Crear con IA</button>
                    )}
                  </div>
                  <input
                    ref={importElementsRef}
                    type="file"
                    accept=".json,application/json,.aieditor"
                    hidden
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) void onImportCustomElements(f);
                      e.target.value = "";
                    }}
                  />
                  {iaCreatorOpen && iaAvailable && (
                    <ElementCreateWithIa
                      onSave={el => { void onSaveGeneratedElement(el); setIaCreatorOpen(false); }}
                      onAddToTimeline={(el, atFrame) => { onAddCustomElement(el, atFrame); setIaCreatorOpen(false); }}
                      currentFrame={currentFrame}
                      projectContextStr={projectContextStr}
                      renderSize={renderSize}
                      projectSkills={projectSkills}
                      onProjectSkillsChange={onProjectSkillsChange}
                    />
                  )}
                  {filteredCustom.length === 0 ? (
                    <p className="custom-elements-empty">
                      Crea un bloque y usa <strong>★ Guardar</strong> en Propiedades{iaAvailable && <>, o pulsa <strong>✨ Crear con IA</strong></>}.
                    </p>
                  ) : (
                    filteredCustom.map(el => renderElementCard(el, {
                      deletable: true, duplicatable: true, editable: true, showApply: true, duplicateInLibrary: true,
                    }))
                  )}
                </PanelAccordion>

                {filteredSystem.length > 0 && (
                  <PanelAccordion title="Elementos del sistema" open={openSections.system !== false} onToggle={() => toggleSection("system")}>
                    {filteredSystem.map(el => renderElementCard(el, {
                      deletable: false, duplicatable: true, editable: false, showApply: true,
                    }))}
                  </PanelAccordion>
                )}

                {onAddSticker && (
                  <PanelAccordion title="Stickers" open={openSections.stickers !== false} onToggle={() => toggleSection("stickers")}>
                    <StickerLibrary onAddSticker={onAddSticker} />
                  </PanelAccordion>
                )}

                {ADD_CLIP_CATEGORIES.map(cat => (
                  <PanelAccordion
                    key={cat.id}
                    title={cat.label}
                    open={!!openSections[cat.id]}
                    onToggle={() => toggleSection(cat.id)}
                  >
                    {renderClipCards(cat.types)}
                  </PanelAccordion>
                ))}
              </div>
            )}

            {tab === "audio" && (
              <div className="audio-tab-panel">
                {!mainVideoClip && audioClips.length === 0 ? (
                  <div className="panel-empty-state">
                    <span className="panel-empty-icon">🔊</span>
                    <p><strong>Sin audio en el proyecto</strong></p>
                    <p className="field-hint">
                      Sube un vídeo en <strong>➕ Añadir</strong> o añade una pista de audio desde <strong>Media</strong>.
                    </p>
                    <button type="button" className="btn-ia" onClick={() => setTab("add")}>
                      Ir a Añadir vídeo
                    </button>
                  </div>
                ) : (
                  <div className="audio-tab-stack">
                    {mainVideoClip && (
                      <AudioMixerPanel
                        title="Audio del vídeo principal"
                        subtitle="Enlazado a la pista «Audio · vídeo» en la timeline"
                        volume={Number(mainVideoClip.props.volume ?? 1)}
                        muted={!!mainVideoClip.props.muted}
                        onVolumeChange={v => onChangeClipProp(mainVideoClip.id, "volume", v)}
                        onMutedChange={m => onChangeClipProp(mainVideoClip.id, "muted", m)}
                        onNormalize={onNormalizeVolume ? () => onNormalizeVolume(mainVideoClip.id) : undefined}
                        normalizing={normalizingClipId === mainVideoClip.id}
                      />
                    )}
                    {audioClips.length > 0 && (
                      <div className="audio-tab-tracks">
                        <div className="audio-tab-tracks-title">Pistas de audio</div>
                        {audioClips.map(clip => {
                          const name = String(clip.props.src ?? "").split("/").pop() || "Audio";
                          const selected = selectedClipIds.has(clip.id);
                          return (
                            <div key={clip.id} className={`audio-tab-track ${selected ? "selected" : ""}`}>
                              <AudioMixerPanel
                                compact
                                title={name}
                                subtitle={`${(clip.durationFrames / FPS).toFixed(1)}s · pista ${clip.track}`}
                                volume={Number(clip.props.volume ?? 1)}
                                muted={!!clip.props.muted}
                                onVolumeChange={v => onChangeClipProp(clip.id, "volume", v)}
                                onMutedChange={m => onChangeClipProp(clip.id, "muted", m)}
                                fadeIn={Number(clip.props.fadeIn ?? 0)}
                                fadeOut={Number(clip.props.fadeOut ?? 0)}
                                onFadeInChange={v => onChangeClipProp(clip.id, "fadeIn", v)}
                                onFadeOutChange={v => onChangeClipProp(clip.id, "fadeOut", v)}
                                showFades
                                onNormalize={onNormalizeVolume ? () => onNormalizeVolume(clip.id) : undefined}
                                normalizing={normalizingClipId === clip.id}
                              />
                              {onMarkBeats && clip.props.rolAudio === "musica" && (
                                <button type="button" className="tpl-btn" style={{ marginTop: 6 }}
                                  title="Analiza el ritmo de esta música y pone un marcador en cada golpe; los clips se imantan a ellos"
                                  onClick={() => onMarkBeats(clip.id)}>
                                  ♪ Marcar golpes en la línea de tiempo
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                {onAddSfx && (
                  <div className="audio-tab-tracks">
                    <div className="audio-tab-tracks-title">Efectos de sonido</div>
                    <p className="field-hint">Se colocan con su golpe justo en el cursor. Úsalos como acento, no en cada elemento.</p>
                    <div className="inspector-transform-btns">
                      {SFX_CATALOG.map(sfx => (
                        <button key={sfx.id} type="button" className="tpl-btn" title={sfx.description} onClick={() => onAddSfx(sfx.id)}>+ {sfx.label}</button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === "subtitles" && (
              <div className="audio-tab-panel">
                {!mainVideoClip ? (
                  <div className="panel-empty-state">
                    <span className="panel-empty-icon">🎬</span>
                    <p><strong>Sin vídeo en la timeline</strong></p>
                    <p className="field-hint">
                      Sube tu vídeo en la pestaña <strong>Añadir</strong> y genera subtítulos aquí. No necesitas API key.
                    </p>
                    <button type="button" className="btn-ia" onClick={() => setTab("add")}>
                      Ir a Añadir vídeo
                    </button>
                  </div>
                ) : (
                  <VideoInspectorTools
                    clip={mainVideoClip}
                    videoFile={videoFile}
                    transcription={transcription}
                    captionStyle={captionStyle}
                    onCaptionStyleChange={onCaptionStyleChange}
                    pendingCaptionCount={pendingCaptionCount}
                      transcribeBusy={transcribeBusy}
                      lastError={transcribeError}
                      onTranscribe={onTranscribeVideo}
                    onGenerateCaptions={onGenerateCaptions}
                    onAcceptCaptions={onAcceptCaptions}
                    onDiscardCaptions={onDiscardCaptions}
                    onEditTranscriptSegment={onEditTranscriptSegment}
                    onReplaceInTranscript={onReplaceInTranscript}
                    onGenerarProyecto={onGenerarProyecto}
                    generarProyectoBusy={generarProyectoBusy}
                    onRemoveSilences={onRemoveSilences}
                    removeSilencesBusy={removeSilencesBusy}
                    hasAiTextKey={hasAiTextKey}
                  />
                )}
                <div style={{ padding: "0 14px" }}>
                  <div className="video-tools-section-label">Exportar</div>
                  <div className="ia-block-row" style={{ gap: 6 }}>
                    <button type="button" className="toolbar-btn" style={{ flex: 1, fontSize: 11 }}
                      disabled={!hasExportableCaptions} onClick={() => exportSubtitlesFile("srt")}
                      title="Descarga los subtítulos de la escena en formato .srt (YouTube, VLC…)">
                      ⬇ Exportar .srt
                    </button>
                    <button type="button" className="toolbar-btn" style={{ flex: 1, fontSize: 11 }}
                      disabled={!hasExportableCaptions} onClick={() => exportSubtitlesFile("vtt")}
                      title="Descarga los subtítulos de la escena en formato .vtt (web, HTML5 <track>)">
                      ⬇ Exportar .vtt
                    </button>
                  </div>
                  {!hasExportableCaptions && (
                    <p className="field-hint">Genera subtítulos primero (arriba) para poder exportarlos.</p>
                  )}
                </div>
              </div>
            )}

            {tab === "assets" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div className="media-type-row">
                  {(["video", "image", "audio"] as const).map(t => (
                    <button
                      key={t}
                      type="button"
                      className={`media-type-tab ${assetTab === t ? "active" : ""}`}
                      onClick={() => setAssetTab(t)}
                    >
                      {t === "video" ? "🎬 Vídeos" : t === "image" ? "🖼 Imágenes" : "🎵 Audio"}
                    </button>
                  ))}
                </div>
                <input
                  className="panel-search"
                  placeholder="Buscar…"
                  value={assetSearch}
                  onChange={e => setAssetSearch(e.target.value)}
                />
                <div
                  className={`upload-zone ${dragOverUpload ? "drag-over" : ""}`}
                  style={{
                    padding: 12,
                    opacity: uploadingAsset ? 0.6 : 1,
                    border: dragOverUpload ? "2px dashed var(--accent)" : undefined,
                    background: dragOverUpload ? "rgba(0,224,198,0.07)" : undefined,
                  }}
                  onClick={() => !uploadingAsset && assetInputRef.current?.click()}
                  onDragOver={e => { e.preventDefault(); setDragOverUpload(true); }}
                  onDragLeave={() => setDragOverUpload(false)}
                  onDrop={e => {
                    e.preventDefault();
                    setDragOverUpload(false);
                    const f = e.dataTransfer.files[0];
                    if (f) void uploadAsset(f);
                  }}
                >
                  <span className="upload-icon">{uploadingAsset ? "⟳" : "📁"}</span>
                  <p className="upload-text" style={{ fontSize: 11 }}>
                    <strong>
                      {uploadingAsset
                        ? "Subiendo…"
                        : `Subir ${assetTab === "video" ? "vídeo" : assetTab === "image" ? "imagen" : "audio"}`}
                    </strong>
                  </p>
                  <input
                    ref={assetInputRef}
                    type="file"
                    hidden
                    accept={assetTab === "video" ? "video/*" : assetTab === "image" ? "image/*" : "audio/*"}
                    onChange={e => { const f = e.target.files?.[0]; if (f) void uploadAsset(f); e.target.value = ""; }}
                  />
                </div>
                {filteredAssets.length === 0 && !uploadingAsset && (
                  <div className="panel-empty-state">Sin archivos. Sube uno arriba.</div>
                )}
                {filteredAssets.map(a => (
                  <div
                    key={a.name}
                    className="template-card"
                    draggable
                    style={{ gap: 8, position: "relative" }}
                    onDragStart={e => {
                      e.dataTransfer.setData("assetType", assetTab);
                      e.dataTransfer.setData("assetUrl", a.url);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onDoubleClick={() => onAddAssetClip(assetTab, a.url, currentFrame)}
                  >
                    {assetTab === "video" ? (
                      <img
                        src={`/api/assets/thumbnail/video/${encodeURIComponent(a.name)}`}
                        alt=""
                        style={{ width: 48, height: 32, objectFit: "cover", borderRadius: 4, flexShrink: 0, background: "var(--surface)" }}
                        onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                    ) : assetTab === "image" ? (
                      <img
                        src={`/api/assets/thumbnail/image/${encodeURIComponent(a.name)}`}
                        alt=""
                        style={{ width: 48, height: 32, objectFit: "cover", borderRadius: 4, flexShrink: 0, background: "var(--surface)" }}
                        onError={e => { (e.target as HTMLImageElement).style.display = "none"; }}
                      />
                    ) : (
                      <div style={{
                        width: 48, height: 32, borderRadius: 4, flexShrink: 0,
                        background: "var(--surface)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18,
                      }}>🎵</div>
                    )}
                    <div className="template-info" style={{ flex: 1, minWidth: 0 }}>
                      <div className="template-name" style={{ fontSize: 11 }} title={a.name}>{a.name}</div>
                      <div className="template-desc" style={{ fontSize: 10 }}>
                        {(a.size / 1024 / 1024).toFixed(1)} MB · arrastra o doble clic
                      </div>
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 3, flexShrink: 0 }}>
                      <button type="button" className="tpl-btn primary" style={{ fontSize: 9, padding: "2px 6px" }}
                        onClick={() => onAddAssetClip(assetTab, a.url, currentFrame)}>+ Add</button>
                      {assetTab === "audio" && (
                        <button type="button" className="tpl-btn" style={{ fontSize: 9, padding: "2px 6px" }}
                          title="Añade como música de fondo con ducking automático"
                          onClick={() => onAddAssetClip("audio", a.url, currentFrame, undefined, { asBackgroundMusic: true })}>
                          🎵 Fondo
                        </button>
                      )}
                      <button type="button" className="tpl-btn danger" style={{ fontSize: 9, padding: "2px 6px" }}
                        onClick={() => { if (confirm(`¿Eliminar "${a.name}"?`)) void deleteAsset(a.name); }}>🗑</button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tab === "ia" && (
              <>
                <OnboardingTip visible={iaTip.visible} onDismiss={iaTip.dismiss} title="Asistente IA">
                  Sube archivos con un prompt cada uno, o genera gráficos y elementos con IA.
                </OnboardingTip>
                <IAPanel
                  currentFrame={currentFrame}
                  onAddAssetClip={onAddAssetClip}
                  onApplyBlocks={onApplyBlocks}
                  onApplyMontar={onApplyMontar}
                  totalDurationSec={totalDurationSec}
                  transcription={transcription}
                  selectedVideoClip={selectedVideoClip}
                  selectedClipId={selectedClipId}
                  selectedClipIds={[...selectedClipIds]}
                  sceneId={sceneId}
                  projectContextStr={projectContextStr}
                  sceneContext={sceneContext}
                  bookmarks={bookmarks}
                  projectSkills={projectSkills ?? []}
                  onProjectSkillsChange={onProjectSkillsChange ?? (() => {})}
                  projectId={projectId}
                  aiContext={aiContext ?? ""}
                  onAiContextChange={onAiContextChange ?? (() => {})}
                  initialChat={initialChat}
                  onChatChange={onChatChange}
                  onProposalChange={onProposalChange}
                  onFocusProposalChange={onFocusProposalChange}
                  proposalActionsRef={proposalActionsRef}
                  chatOpenSignal={iaChatOpenSignal}
                  clips={agentClips}
                  onApplyAgentResult={onApplyAgentResult}
                  hasAiTextKey={hasAiTextKey}
                  renderSize={renderSize}
                  motionStyleId={motionStyleId}
                />
              </>
            )}

          </div>
        </div>
      )}

      {resizeHandle}
    </aside>
  );
}
