import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import type { Clip } from "../../compositions/DynamicSequence";
import type { TranscribeSegment } from "../utils/captions";
import type { MontarProyectoProposal, ProposedBlock } from "../utils/proposedBlocks";
import type { Skill } from "../../registry/skills";
import { MontajePanel } from "./ia/MontajePanel";
import { AnadirBloquePanel } from "./ia/AnadirBloquePanel";
import { GenerarMediaPanel } from "./ia/GenerarMediaPanel";
import { AvatarPanel } from "./ia/AvatarPanel";
import { ChatAgentPanel, type ChatProposalActions, type ChatProposalState } from "./ia/ChatAgentPanel";
import { clipSubject } from "../actions/proposalView";
import { formatAiError } from "./ia/formatAiError";
import { parseAiContext, serializeAiContext, TONE_PRESETS } from "../../registry/creativeProfile";

type IaTab = "chat" | "crear" | "elemento" | "media";

type Props = {
  currentFrame: number;
  onAddAssetClip: (type: "video" | "image" | "audio", url: string, atFrame: number) => void;
  onApplyBlocks: (blocks: ProposedBlock[]) => void;
  onApplyMontar?: (proposal: MontarProyectoProposal, replaceTimeline: boolean) => void;
  totalDurationSec: number;
  transcription?: { texto: string; segmentos: TranscribeSegment[] } | null;
  selectedVideoClip?: Clip | null;
  selectedClipId?: string | null;
  selectedClipIds?: string[];
  sceneId?: string;
  projectContextStr?: string;
  sceneContext?: { activeName: string; scenes: { name: string; durationSec: number; clipCount: number }[] };
  bookmarks?: import("../utils/timelineExtras").TimelineBookmark[];
  projectSkills: Skill[];
  onProjectSkillsChange: (skills: Skill[]) => void;
  clips?: Clip[];
  onApplyAgentResult?: (clips: Clip[]) => void;
  hasAiTextKey?: boolean;
  renderSize?: { width: number; height: number };
  motionStyleId?: string;
  projectId?: string | null;
  aiContext?: string;
  onAiContextChange?: (v: string) => void;
  initialChat?: import("../utils/projectStorage").ProjectChat;
  onChatChange?: (chat: import("../utils/projectStorage").ProjectChat) => void;
  /** Propuesta pendiente del chat, para pintarla en timeline y lienzo. */
  onProposalChange?: (state: ChatProposalState | null) => void;
  onFocusProposalChange?: (clipId: string, frame: number) => void;
  proposalActionsRef?: MutableRefObject<ChatProposalActions | null>;
  /** Cambia cuando el editor pide abrir el chat (p. ej. «Pedir a la IA» sobre un clip). */
  chatOpenSignal?: number;
};

const TABS: { id: IaTab; label: string; hint: string }[] = [
  { id: "chat", label: "💬 Chat", hint: "Pide cambios en lenguaje natural — el agente edita el timeline por ti; incluye el Director IA (sugerencias proactivas)" },
  { id: "crear", label: "🎬 Montar proyecto", hint: "Sube tus archivos + un brief y la IA monta el vídeo completo" },
  { id: "elemento", label: "✨ Añadir a la escena", hint: "Genera un gráfico (título, lista, stat…) y lo coloca ya en el tramo actual del timeline" },
  { id: "media", label: "🖼️ Media IA", hint: "Genera imágenes, vídeos y avatares que hablan con IA y añádelos en el playhead" },
];

export function IAPanel({
  currentFrame,
  onAddAssetClip,
  onApplyBlocks,
  onApplyMontar,
  totalDurationSec,
  transcription,
  selectedVideoClip,
  selectedClipId, selectedClipIds,
  sceneId,
  projectContextStr,
  sceneContext,
  bookmarks = [],
  projectSkills,
  onProjectSkillsChange,
  clips = [],
  onApplyAgentResult,
  hasAiTextKey,
  renderSize,
  motionStyleId,
  projectId,
  aiContext = "",
  onAiContextChange,
  initialChat,
  onChatChange,
  onProposalChange,
  onFocusProposalChange,
  proposalActionsRef,
  chatOpenSignal,
}: Props) {
  const [tab, setTab] = useState<IaTab>("chat");
  const lastChatSignal = useRef(chatOpenSignal);
  useEffect(() => {
    if (chatOpenSignal === lastChatSignal.current) return;
    lastChatSignal.current = chatOpenSignal;
    if (chatOpenSignal) setTab("chat");
  }, [chatOpenSignal]);
  const selectedKey = (selectedClipIds ?? []).join(",");
  const selectedClips = useMemo(
    () => clips.filter(c => (selectedClipIds ?? []).includes(c.id)).map(c => ({ id: c.id, label: clipSubject(c) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- selectedClipIds llega como array nuevo en cada render; su contenido va en selectedKey
    [clips, selectedKey],
  );
  const [mediaKind, setMediaKind] = useState<"media" | "avatar">("media");

  const [ctxOpen, setCtxOpen] = useState(false);
  const [ctxBusy, setCtxBusy] = useState(false);
  const [ctxError, setCtxError] = useState<string | null>(null);

  const deduceContext = async () => {
    if (ctxBusy) return;
    setCtxBusy(true);
    setCtxError(null);
    try {
      const res = await fetch("/api/project-context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript: transcription?.texto ?? "",
          projectSummary: projectContextStr ?? "",
          current: aiContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo deducir el contexto");
      if (typeof data.context === "string") onAiContextChange?.(data.context);
      setCtxOpen(true);
    } catch (e) {
      setCtxError(formatAiError(e instanceof Error ? e.message : "Error"));
    } finally {
      setCtxBusy(false);
    }
  };

  // Perfil creativo mínimo (T02): audiencia/tono como campos estructurados que
  // se serializan dentro del mismo `aiContext` que ya se persiste y ya llega a
  // todas las funciones de IA — ver registry/creativeProfile.ts.
  const { profile, notes } = parseAiContext(aiContext);
  const updateProfile = (patch: { audiencia?: string; tono?: string }) => {
    onAiContextChange?.(serializeAiContext({ ...profile, ...patch }, notes));
  };
  const updateNotes = (text: string) => {
    onAiContextChange?.(serializeAiContext(profile, text));
  };

  const selectedClipInfo = selectedVideoClip?.type === "video"
    ? { startFrame: selectedVideoClip.startFrame, durationFrames: selectedVideoClip.durationFrames }
    : null;

  return (
    <div className="ia-panel">
      {/* Memoria / contexto del proyecto — la IA lo usa en todas las acciones */}
      <div className="ia-context">
        <button type="button" className="ia-context-head" onClick={() => setCtxOpen(o => !o)}
          title="Contexto que la IA tiene en cuenta en este proyecto (audiencia, tono, marca…)">
          <span>🧠 Contexto del proyecto{aiContext.trim() ? " ·" : ""}</span>
          <span className="ia-context-caret">{ctxOpen ? "▲" : "▼"}</span>
        </button>
        {ctxOpen && (
          <div className="ia-context-body">
            <input
              className="ia-textarea"
              style={{ minHeight: "auto" }}
              placeholder="Audiencia (p.ej. emprendedores B2B, madres primerizas…)"
              value={profile.audiencia ?? ""}
              onChange={e => updateProfile({ audiencia: e.target.value })}
            />
            <div className="ia-btn-row" style={{ flexWrap: "wrap" }}>
              {TONE_PRESETS.map(t => (
                <button
                  key={t}
                  type="button"
                  className={`ia-style-chip${profile.tono === t ? " active" : ""}`}
                  onClick={() => updateProfile({ tono: profile.tono === t ? undefined : t })}
                >
                  {t}
                </button>
              ))}
            </div>
            <textarea
              className="ia-textarea"
              style={{ minHeight: 66 }}
              placeholder="Marca, instrucciones recurrentes, notas adicionales… La IA lo usa en cada acción de este proyecto."
              value={notes}
              onChange={e => updateNotes(e.target.value)}
            />
            <div className="ia-btn-row">
              <button type="button" className="btn-ia-compact toolbar-btn" disabled={ctxBusy || !hasAiTextKey}
                onClick={() => void deduceContext()}>
                {ctxBusy ? <><span className="spin">⟳</span> Deduciendo…</> : "✨ Deducir del proyecto"}
              </button>
            </div>
            {ctxError && <div className="ia-error">{ctxError}</div>}
          </div>
        )}
      </div>

      <div className="ia-mode-tabs">
        {TABS.map(t => (
          <button key={t.id} type="button"
            className={`ia-mode-tab${tab === t.id ? " active" : ""}`}
            onClick={() => setTab(t.id)}
            title={t.hint}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "chat" && onApplyAgentResult && (
        <ChatAgentPanel
          key={`${projectId ?? "no-project"}/${sceneId ?? "scene"}`}
          scope={`${projectId ?? "no-project"}/${sceneId ?? "scene"}`}
          renderSize={renderSize}
          motionStyleId={motionStyleId}
          clips={clips}
          onApplyAgentResult={onApplyAgentResult}
          hasClaudeKey={hasAiTextKey}
          transcript={transcription?.texto}
          aiContext={[aiContext, `Formato: ${renderSize?.width ?? 1920}x${renderSize?.height ?? 1080}; escena: ${sceneContext?.activeName ?? sceneId ?? "actual"}`].join("\n")}
          selectedClips={selectedClips}
          playheadSec={currentFrame / 30}
          onProposalChange={onProposalChange}
          onFocusChange={onFocusProposalChange}
          proposalActionsRef={proposalActionsRef}
          focusSignal={chatOpenSignal}
          projectSkills={projectSkills}
          onProjectSkillsChange={onProjectSkillsChange}
          initialChat={initialChat}
          onChatChange={onChatChange}
          selectedClipId={selectedClipId ?? null}
        />
      )}

      {tab === "crear" && onApplyMontar && (
        <MontajePanel
          onApplyMontar={onApplyMontar}
          projectSkills={projectSkills}
          onProjectSkillsChange={onProjectSkillsChange}
          bookmarks={bookmarks}
          aiContext={aiContext}
          renderSize={renderSize}
        />
      )}

      {tab === "elemento" && (
        <AnadirBloquePanel
          totalDurationSec={totalDurationSec}
          transcript={transcription?.texto ?? null}
          onApplyBlocks={onApplyBlocks}
          selectedVideoClip={selectedClipInfo}
          projectContextStr={[aiContext.trim(), projectContextStr].filter(Boolean).join(" — ") || undefined}
          sceneContext={sceneContext}
          bookmarks={bookmarks}
          projectSkills={projectSkills}
          onProjectSkillsChange={onProjectSkillsChange}
          renderSize={renderSize}
          clips={clips}
        />
      )}

      {tab === "media" && (
        <>
          <div className="ia-media-kind" role="radiogroup" aria-label="Qué generar">
            <button type="button" role="radio" aria-checked={mediaKind === "media"}
              className={`ia-quick-preset${mediaKind === "media" ? " active" : ""}`}
              onClick={() => setMediaKind("media")}>
              🎬 Imagen y vídeo
            </button>
            <button type="button" role="radio" aria-checked={mediaKind === "avatar"}
              className={`ia-quick-preset${mediaKind === "avatar" ? " active" : ""}`}
              onClick={() => setMediaKind("avatar")}>
              🧑‍💼 Avatar que habla
            </button>
          </div>
          {mediaKind === "media" ? (
            <GenerarMediaPanel
              currentFrame={currentFrame}
              onAddAsset={(type, url, frame) => onAddAssetClip(type, url, frame)}
              projectId={projectId}
            />
          ) : (
            <AvatarPanel
              currentFrame={currentFrame}
              onAddAsset={(type, url, frame) => onAddAssetClip(type, url, frame)}
              projectId={projectId}
              renderSize={renderSize}
            />
          )}
        </>
      )}
    </div>
  );
}
