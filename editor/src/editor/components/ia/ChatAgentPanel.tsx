import { inspectTimeline } from "../../../registry/qualityChecks";
import { resolveMotionStyle } from "../../../registry/motionStyle";
import { QualityReview } from "./QualityReview";
import { useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import type { Clip } from "../../../compositions/DynamicSequence";
import {
  runAgentLoop,
  type ConversationMsg,
  type AgentChange,
} from "../../actions/agentLoop";
import { runTimelineTool } from "../../actions/timelineTools";
import { fetchSuggestions, type DirectorSuggestion } from "../../actions/director";
import { createEditProposal, applyEditProposal, type EditProposal } from "../../actions/editProposal";
import { describeProposal, filterProposal, type ProposalChange } from "../../actions/proposalView";
import type { PendingEdit, ChatEntry, ProjectChat } from "../../utils/projectStorage";
import { formatAiError } from "./formatAiError";
import { formatElapsed, useElapsedSeconds } from "../../hooks/useElapsed";
import type { Skill } from "../../../registry/skills";
import { skillContextBlock, getAllSkills } from "../../../registry/skills";
import { IaAdvancedOptions } from "./IaAdvancedOptions";
import { ManageSkillsModal } from "./ManageSkillsModal";

type Props = {
  scope: string;
  renderSize?: { width: number; height: number };
  /** Dirección de arte del proyecto (id de MOTION_STYLES). */
  motionStyleId?: string;
  /** Clips actuales del timeline (fuente de verdad viva). */
  clips: Clip[];
  /** Aplica los clips resultantes del agente al timeline (con undo). */
  onApplyAgentResult: (clips: Clip[]) => void;
  hasClaudeKey?: boolean;
  /** Transcripción del vídeo, si existe (mejora las sugerencias del Director). */
  transcript?: string;
  /** Memoria/contexto del proyecto — se pasa a agente y director. */
  aiContext?: string;
  /** Recetas del proyecto (mismas que Montaje/Añadir) — activable también desde el chat. */
  projectSkills?: Skill[];
  onProjectSkillsChange?: (skills: Skill[]) => void;
  /** Historial persistido (se restaura al abrir el proyecto). */
  initialChat?: ProjectChat;
  /** Persiste el historial al cambiar (el componente se remonta por proyecto). */
  onChatChange?: (chat: ProjectChat) => void;
  /** Clip seleccionado en el timeline — el agente lo usa para resolver "este clip". */
  selectedClipId?: string | null;
  /** Clips seleccionados con su nombre legible: se muestran como contexto que el usuario puede quitar. */
  selectedClips?: { id: string; label: string }[];
  /** Posición del cursor del timeline, en segundos. */
  playheadSec?: number;
  /** La propuesta pendiente (ya sin los cambios desmarcados) o null: el editor la pinta en timeline y lienzo. */
  onProposalChange?: (state: ChatProposalState | null) => void;
  /** Ir al clip de un cambio (o a su instante, si el clip aún no existe). */
  onFocusChange?: (clipId: string, frame: number) => void;
  /** Aplicar / descartar desde fuera del panel (aviso del lienzo). */
  proposalActionsRef?: MutableRefObject<ChatProposalActions | null>;
  /** Cambia cuando otra parte del editor pide escribir en el chat: enfoca el campo. */
  focusSignal?: number;
};

export type ChatProposalState = { proposal: EditProposal; scope: string; count: number; total: number };
export type ChatProposalActions = { apply: () => void; discard: () => void };

const CHANGE_ICON: Record<ProposalChange["kind"], string> = { added: "＋", modified: "✎", removed: "－" };
const CHANGE_VERB: Record<ProposalChange["kind"], string> = { added: "Añade", modified: "Cambia", removed: "Quita" };

function fmtSec(sec: number): string {
  const m = Math.floor(sec / 60);
  return `${m}:${(sec - m * 60).toFixed(1).padStart(4, "0")}`;
}

const EXAMPLES = [
  "Corta el vídeo principal en el segundo 8",
  "Acorta la intro a 5s y añade un CTA de suscripción al final",
  "Pon un badge 'NUEVO' en el segundo 3 durante 4s",
  "Mueve el título a la pista 3 y hazlo durar 6s",
];

export function ChatAgentPanel({
  clips, onApplyAgentResult, hasClaudeKey = true, transcript,
  aiContext, projectSkills = [], onProjectSkillsChange,
  initialChat, onChatChange, selectedClipId, scope, renderSize, motionStyleId,
  selectedClips = [], playheadSec, onProposalChange, onFocusChange, proposalActionsRef, focusSignal,
}: Props) {
  const [input, setInput] = useState("");
  const [activeSkillId, setActiveSkillId] = useState<string | null>(initialChat?.activeSkills?.[scope] ?? null);
  const [showSkillsModal, setShowSkillsModal] = useState(false);
  // Busca en TODAS las skills (sistema + proyecto) — projectSkills solo trae las
  // del proyecto, y las de sistema (las que se ven por defecto en la barra) no
  // estaban ahí, así que una skill de sistema activa enviaba contexto vacío.
  const activeSkill = getAllSkills(projectSkills).find(s => s.id === activeSkillId) ?? null;
  // La receta activa se envía como parte del contexto en cada turno, no solo
  // al activarla — igual que Montaje/Añadir la mantienen durante el refinamiento.
  // Contexto visible: lo que la IA «ve» del editor se muestra como chips que se pueden quitar.
  const [useSelection, setUseSelection] = useState(true);
  const [usePlayhead, setUsePlayhead] = useState(true);
  const selectionKey = selectedClips.map(c => c.id).join(",");
  useEffect(() => { setUseSelection(true); }, [selectionKey]);
  const sentSelection = useSelection ? selectedClips : [];
  const resolvedAiContext = [
    aiContext,
    sentSelection.length ? `Clips seleccionados: ${JSON.stringify(sentSelection.map(c => c.id))}` : "",
    usePlayhead && playheadSec !== undefined ? `Posición del cursor: ${playheadSec.toFixed(1)}s` : "",
    skillContextBlock(activeSkill),
  ].filter(Boolean).join("\n");
  const sentSelectedClipId = useSelection ? selectedClipId : null;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusSignal) inputRef.current?.focus();
  }, [focusSignal]);
  const [entries, setEntries] = useState<ChatEntry[]>(initialChat?.entries ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingEdit | null>(initialChat?.drafts?.[scope] ?? null);
  // Cambios de la propuesta que el usuario ha desmarcado: no se aplican ni se previsualizan.
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const proposalId = pending?.proposal.id;
  useEffect(() => { setExcluded(new Set()); }, [proposalId]);
  const effective = useMemo(
    () => pending ? filterProposal(pending.proposal, excluded) : null,
    [pending, excluded],
  );
  const changes = useMemo(() => pending ? describeProposal(pending.proposal) : [], [pending]);
  // Resultado de aplicar lo marcado sobre el timeline actual; falla si el usuario tocó a mano un clip de la propuesta.
  const preview = useMemo(() => {
    if (!effective) return null;
    try { return { clips: applyEditProposal(effective, scope, clips), conflict: "" }; }
    catch (e) { return { clips: null, conflict: (e as Error).message }; }
  }, [effective, scope, clips]);

  // Una propuesta nueva se trae a la vista: es lo que el usuario tiene que decidir ahora.
  const calloutRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (proposalId) calloutRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [proposalId]);

  const notifyRef = useRef(onProposalChange);
  notifyRef.current = onProposalChange;
  useEffect(() => {
    notifyRef.current?.(effective && pending
      ? { proposal: effective, scope, count: effective.operations.length, total: pending.proposal.operations.length }
      : null);
  }, [effective, pending, scope]);
  const requestRef = useRef<AbortController | null>(null);
  useEffect(() => () => requestRef.current?.abort(), []);
  const historyRef = useRef<ConversationMsg[]>(initialChat?.conversation ?? []);
  // Actividad en vivo mientras el agente trabaja: texto en streaming + tools ejecutadas.
  const elapsed = useElapsedSeconds(busy);
  const [streamText, setStreamText] = useState("");
  const [liveChanges, setLiveChanges] = useState<AgentChange[]>([]);

  const draftsRef = useRef(initialChat?.drafts ?? {});
  const activeSkillsRef = useRef(initialChat?.activeSkills ?? {});
  const persistRef = useRef(onChatChange);
  persistRef.current = onChatChange;

  // Persiste el historial cuando cambia (sin disparar en el montaje inicial).
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    const drafts = { ...draftsRef.current };
    if (pending) drafts[scope] = pending; else delete drafts[scope];
    draftsRef.current = drafts;
    const activeSkills = { ...activeSkillsRef.current };
    if (activeSkillId) activeSkills[scope] = activeSkillId; else delete activeSkills[scope];
    activeSkillsRef.current = activeSkills;
    persistRef.current?.({ entries, conversation: historyRef.current, drafts, activeSkills });
  }, [entries, pending, scope, activeSkillId]);

  // Director IA (sugerencias proactivas) — colapsado por defecto, se abre solo
  // al analizar o si ya hay sugerencias pendientes de una sesión anterior.
  const [suggestions, setSuggestions] = useState<DirectorSuggestion[] | null>(null);
  const [directorOpen, setDirectorOpen] = useState(false);
  const [directorBusy, setDirectorBusy] = useState(false);
  const [directorError, setDirectorError] = useState<string | null>(null);
  const [cardError, setCardError] = useState<Record<string, string>>({});

  const analyze = async () => {
    if (directorBusy || !hasClaudeKey) return;
    setDirectorBusy(true);
    setDirectorError(null);
    setCardError({});
    setDirectorOpen(true);
    try {
      const list = await fetchSuggestions(clips, transcript, resolvedAiContext);
      setSuggestions(list);
    } catch (e) {
      setDirectorError(formatAiError(e instanceof Error ? e.message : "Error del Director IA"));
    } finally {
      setDirectorBusy(false);
    }
  };

  const applySuggestion = (s: DirectorSuggestion) => {
    try {
      const r = runTimelineTool(s.tool.name, clips, s.tool.args, { motionStyle: resolveMotionStyle(motionStyleId) });
      onApplyAgentResult(r.clips);
      setSuggestions(prev => prev?.filter(x => x.id !== s.id) ?? null);
      setCardError(prev => { const n = { ...prev }; delete n[s.id]; return n; });
    } catch (e) {
      setCardError(prev => ({ ...prev, [s.id]: e instanceof Error ? e.message : "No se pudo aplicar" }));
    }
  };

  const dismissSuggestion = (id: string) =>
    setSuggestions(prev => prev?.filter(x => x.id !== id) ?? null);

  // Presupuesto de reparaciones automáticas de QualityReview: se reinicia en
  // cada mensaje del usuario, se consume solo cuando el turno viene de
  // "Preparar corrección" (T05: dos fallos no deben producir llamadas ilimitadas).
  const [repairsUsed, setRepairsUsed] = useState(0);

  const submit = async (text?: string, isRepair = false) => {
    const msg = (text ?? input).trim();
    if (!msg || busy) return;
    setRepairsUsed(n => (isRepair ? n + 1 : 0));
    // La refinación itera sobre la copia pendiente si aún no se aplicó.
    const previousPending = pending;
    let baseClips = clips;
    try { if (pending) baseClips = applyEditProposal(filterProposal(pending.proposal, excluded), scope, clips); }
    catch (e) { setError((e as Error).message); return; }
    const controller = new AbortController();
    requestRef.current = controller;
    setInput("");
    setError(null);
    setEntries(e => [...e, { role: "user", text: msg }]);
    setBusy(true);
    setStreamText("");
    setLiveChanges([]);
    try {
      const result = await runAgentLoop({
        clips: baseClips,
        signal: controller.signal,
        userMessage: msg,
        transcript,
        history: historyRef.current,
        aiContext: resolvedAiContext,
        selectedClipId: sentSelectedClipId ?? undefined,
        size: renderSize,
        motionStyle: motionStyleId,
        onStepStart: () => setStreamText(""),
        onToken: t => setStreamText(prev => prev + t),
        onToolRun: c => setLiveChanges(prev => [...prev, c]),
        onReview: count => setLiveChanges(prev => [...prev, { tool: "revisión", summary: `Revisión automática: ${count} aviso${count === 1 ? "" : "s"} devuelto${count === 1 ? "" : "s"} a la IA para corregir`, ok: true }]),
      });
      controller.signal.throwIfAborted();
      historyRef.current = result.history.slice(-24);
      setEntries(e => [...e, {
        role: "assistant",
        text: result.reply || (result.changes.length ? "Propuesta preparada." : "No propongo cambios."),
        changes: result.changes,
      }]);
      if (result.changes.some(c => c.ok)) {
        setPending({ proposal: createEditProposal(scope, clips, result.clips), clips: result.clips, changes: result.changes });
      } else setPending(previousPending);
    } catch (e) {
      setPending(previousPending);
      if (controller.signal.aborted) {
        setPending(previousPending);
        setError("Solicitud cancelada. No se han aplicado cambios al timeline.");
      } else setError(formatAiError(e instanceof Error ? e.message : "Error del agente"));
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      setBusy(false);
      setStreamText("");
      setLiveChanges([]);
    }
  };

  const apply = () => {
    if (!pending || !effective) return;
    if (effective.operations.length === 0) { setError("No hay ningún cambio marcado. Marca alguno o descarta la propuesta."); return; }
    let next: Clip[];
    try { next = applyEditProposal(effective, scope, clips); }
    catch (e) { setError((e as Error).message); return; }
    const blocking = inspectTimeline(next).filter(i => i.level === "error");
    if (blocking.length) { setError(blocking.map(i => i.message).join(" ")); return; }
    onApplyAgentResult(next);
    const skipped = pending.proposal.operations.length - effective.operations.length;
    historyRef.current.push({
      role: "user",
      content: skipped
        ? `He aplicado ${effective.operations.length} cambios de la propuesta y he descartado ${skipped} (clips: ${[...excluded].join(", ")}).`
        : "He aplicado la propuesta al timeline.",
    });
    setEntries(e => [...e, {
      role: "assistant",
      text: skipped
        ? `✅ ${effective.operations.length} cambio${effective.operations.length === 1 ? "" : "s"} aplicado${effective.operations.length === 1 ? "" : "s"}; ${skipped} descartado${skipped === 1 ? "" : "s"}.`
        : "✅ Cambios aplicados al timeline.",
    }]);
    setError(null);
    setPending(null);
  };

  const discard = () => {
    if (!pending) return;
    historyRef.current.push({ role: "user", content: "He descartado la propuesta; sus cambios no se aplicaron." });
    setEntries(e => [...e, { role: "assistant", text: "Propuesta descartada. El timeline no ha cambiado." }]);
    setPending(null);
  };

  // El aviso del lienzo aplica o descarta la misma propuesta sin duplicar la lógica.
  const actionsLatest = useRef<ChatProposalActions>({ apply, discard });
  actionsLatest.current = { apply, discard };
  useEffect(() => {
    if (!proposalActionsRef) return;
    proposalActionsRef.current = { apply: () => actionsLatest.current.apply(), discard: () => actionsLatest.current.discard() };
    return () => { proposalActionsRef.current = null; };
  }, [proposalActionsRef]);

  const toggleChange = (id: string) => setExcluded(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const acceptedCount = effective?.operations.length ?? 0;

  return (
    <div className="ia-section">
      {showSkillsModal && (
        <ManageSkillsModal
          userSkills={projectSkills}
          onSave={skills => onProjectSkillsChange?.(skills)}
          onClose={() => setShowSkillsModal(false)}
        />
      )}
      <IaAdvancedOptions
        task="chat"
        userSkills={projectSkills}
        activeSkillId={activeSkillId}
        onSelectSkill={skill => setActiveSkillId(prev => prev === skill.id ? null : skill.id)}
        onManageSkills={() => setShowSkillsModal(true)}
      />
      {!hasClaudeKey && (
        <div className="ia-error">
          El chat del agente necesita un proveedor de IA de texto configurado (Claude, Codex, OpenAI, MiniMax o uno personalizado).
          Conecta tu proveedor en ⚙ Ajustes → IA.
        </div>
      )}

      {/*
        Director IA — sugerencias proactivas, separado del chat reactivo de abajo.
        Antes siempre llevaba el mismo color de acento que el tab "Chat" activo
        (misma familia de teal, borde+fondo coloreados) aunque no hubiera ninguna
        sugerencia pendiente — parecía una segunda acción principal compitiendo
        con el chat en vez de una sección secundaria colapsada (pedido del
        usuario: que la pestaña IA sea "muy entendible"). Ahora el color solo
        aparece cuando SÍ hay algo que revisar; vacío, se ve neutro como
        "Más opciones"/"Contexto del proyecto".
      */}
      <div className={`ia-director${suggestions && suggestions.length > 0 ? " has-suggestions" : ""}`}>
        <button
          type="button" className="ia-director-head"
          onClick={() => setDirectorOpen(o => !o)}
          title="Análisis proactivo del proyecto: la IA revisa el timeline y propone mejoras que puedes aceptar o descartar"
        >
          <span>🔎 Director IA — sugerencias del proyecto{suggestions && suggestions.length > 0 ? ` · ${suggestions.length}` : ""}</span>
          <span className="ia-context-caret">{directorOpen ? "▲" : "▼"}</span>
        </button>
        {directorOpen && (
          <div className="ia-director-body">
            <button
              type="button" className="btn-ia btn-ia--sm"
              disabled={directorBusy || !hasClaudeKey || clips.length === 0}
              onClick={() => void analyze()}
            >
              {directorBusy ? <><span className="spin">⟳</span> Analizando el proyecto…</> : "🔍 Analizar y sugerir mejoras"}
            </button>

            {directorError && <div className="ia-error">{directorError}</div>}

            {suggestions && suggestions.length === 0 && !directorBusy && (
              <div className="ia-hint">El proyecto está bien; no encontré mejoras claras. ✨</div>
            )}

            {suggestions && suggestions.map(s => (
              <div key={s.id} className={`ia-suggestion ia-suggestion--${s.severity}`}>
                <div className="ia-suggestion-title">{s.title}</div>
                <div className="ia-suggestion-reason">{s.reason}</div>
                <div className="ia-suggestion-meta">
                  <span className="ia-suggestion-sev">{s.severity}</span>
                  <code>{s.tool.name}</code>
                </div>
                {cardError[s.id] && <div className="ia-error">{cardError[s.id]}</div>}
                <div className="ia-suggestion-actions">
                  <button type="button" className="btn-ia btn-ia--sm" style={{ flex: 1 }}
                    onClick={() => applySuggestion(s)}>
                    ✓ Aplicar
                  </button>
                  <button type="button" className="btn-ia-compact toolbar-btn"
                    onClick={() => dismissSuggestion(s.id)}>
                    ✗ Descartar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Conversación */}
      <div className="ia-chat" style={{ maxHeight: 320 }}>
        {entries.length === 0 && (
          <div className="ia-empty">
            Dile al agente qué cambiar en el timeline. Prueba:
            <div className="ia-example-list">
              {EXAMPLES.map(ex => (
                <button
                  key={ex} type="button" className="btn-ia-compact toolbar-btn ia-example-btn"
                  disabled={busy || !hasClaudeKey}
                  onClick={() => submit(ex)}
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>
        )}

        {entries.map((e, i) => (
          <div key={i} className={`ia-chat-msg ia-chat-msg--${e.role}`}>
            <div className="ia-chat-role">{e.role === "user" ? "Tú" : "🤖 Agente"}</div>
            {e.text}
            {e.changes && e.changes.length > 0 && (() => {
              const failed = e.changes.filter(c => !c.ok).length;
              return (
                <details className="ia-change-details" open={failed > 0}>
                  <summary>
                    {e.changes.length} paso{e.changes.length === 1 ? "" : "s"} de la IA
                    {failed ? ` · ${failed} no se pudo${failed === 1 ? "" : "ieron"} hacer` : ""}
                  </summary>
                  <div className="ia-change-list">
                    {e.changes.map((c, j) => (
                      <div key={j} className={`ia-change-line${c.ok ? "" : " ia-change-line--fail"}`} title={c.ok ? undefined : c.error}>
                        {c.ok ? "✓" : "✗"} <span>{c.summary}</span>
                      </div>
                    ))}
                  </div>
                </details>
              );
            })()}
          </div>
        ))}

        {busy && (
          <div className="ia-chat-msg ia-chat-msg--assistant">
            <div className="ia-chat-role">🤖 Agente</div>
            {streamText || (
              <span className="ia-hint">
                <span className="spin">⏳</span> Pensando…{formatElapsed(elapsed)}
                {elapsed > 25 ? " (la solicitud sigue en curso; puedes cancelarla)" : ""}
              </span>
            )}
            {liveChanges.length > 0 && (
              <div className="ia-change-list">
                {liveChanges.map((c, j) => (
                  <div key={j} className={`ia-change-line${c.ok ? "" : " ia-change-line--fail"}`} title={c.ok ? undefined : c.error}>
                    {c.ok ? "✓" : "✗"} <span>{c.summary}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {busy && <button type="button" className="btn-ia-compact toolbar-btn" onClick={() => requestRef.current?.abort()}>Cancelar solicitud</button>}
      {error && <div className="ia-error">{error}</div>}

      {/* Propuesta pendiente: qué cambia, en lenguaje normal, con aceptación cambio a cambio */}
      {pending && !busy && (
        <div className="ia-callout" ref={calloutRef}>
          <div className="ia-callout-title">
            La IA propone {changes.length} cambio{changes.length === 1 ? "" : "s"}
            {acceptedCount !== changes.length ? ` · ${acceptedCount} marcado${acceptedCount === 1 ? "" : "s"}` : ""}
          </div>
          <ul className="ia-proposal-list">
            {changes.map(c => {
              const on = !excluded.has(c.id);
              return (
                <li key={c.id} className={`ia-proposal-item ia-proposal-item--${c.kind}${on ? "" : " off"}`}>
                  <input
                    type="checkbox" checked={on}
                    aria-label={`${CHANGE_VERB[c.kind]} ${c.subject}`}
                    onChange={() => toggleChange(c.id)}
                  />
                  <button
                    type="button" className="ia-proposal-item-body"
                    title="Ver este cambio en el timeline"
                    onClick={() => onFocusChange?.(c.id, c.frame)}
                  >
                    <span className="ia-proposal-item-kind" aria-hidden>{CHANGE_ICON[c.kind]}</span>
                    <span className="ia-proposal-item-text">
                      <strong>{CHANGE_VERB[c.kind]} {c.subject}</strong>
                      <span>{c.detail}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {preview?.conflict ? (
            <div className="ia-error">
              {preview.conflict} Desmarca ese cambio o pide a la IA que lo rehaga.
            </div>
          ) : (
            <div className="ia-hint" style={{ margin: 0 }}>
              Los cambios marcados se ven ya en el timeline y en el lienzo, sin aplicarse.
            </div>
          )}
          {preview?.clips && effective && (
            <QualityReview
              key={`${pending.proposal.id}/${acceptedCount}`}
              clips={preview.clips}
              focusClipIds={effective.operations.map(op => op.id)}
              operations={effective.operations}
              scope={scope}
              size={renderSize}
              repairsUsed={repairsUsed}
              onRepair={instruction => void submit(instruction, true)}
            />
          )}
          <div className="ia-callout-actions">
            <button type="button" className="btn-ia btn-ia--sm" style={{ flex: 1 }} onClick={apply} disabled={acceptedCount === 0}>
              {acceptedCount === changes.length ? "Aplicar al timeline" : `Aplicar ${acceptedCount} de ${changes.length}`}
            </button>
            <button type="button" className="btn-ia-compact toolbar-btn" onClick={discard}>
              Descartar
            </button>
          </div>
          <div className="ia-hint" style={{ margin: 0 }}>
            O escribe un ajuste abajo para refinar antes de aplicar.
          </div>
        </div>
      )}

      {/* Entrada: primero el input, debajo el botón de enviar */}
      <div className="ia-section">
        {(selectedClips.length > 0 || playheadSec !== undefined) && (
          <div className="ia-context-chips" aria-label="Contexto que verá la IA">
            <span className="ia-context-chips-label">La IA ve:</span>
            {selectedClips.length > 0 && (
              <button
                type="button" aria-pressed={useSelection}
                className={`ia-context-chip${useSelection ? " on" : ""}`}
                title={useSelection ? "La IA sabe qué clip tienes seleccionado. Pulsa para no enviarlo." : "Pulsa para volver a enviar la selección"}
                onClick={() => setUseSelection(v => !v)}
              >
                📎 {selectedClips.length === 1 ? selectedClips[0]!.label : `${selectedClips.length} clips seleccionados`}
              </button>
            )}
            {playheadSec !== undefined && (
              <button
                type="button" aria-pressed={usePlayhead}
                className={`ia-context-chip${usePlayhead ? " on" : ""}`}
                title={usePlayhead ? "La IA sabe dónde está el cursor del timeline. Pulsa para no enviarlo." : "Pulsa para volver a enviar la posición"}
                onClick={() => setUsePlayhead(v => !v)}
              >
                ⏱ {fmtSec(playheadSec)}
              </button>
            )}
          </div>
        )}
        <textarea
          ref={inputRef}
          className="ia-textarea"
          style={{ minHeight: 46 }}
          placeholder="Escribe una instrucción para el agente…"
          value={input}
          disabled={busy || !hasClaudeKey}
          onChange={ev => setInput(ev.target.value)}
          onKeyDown={ev => {
            if (ev.key === "Enter" && (ev.metaKey || ev.ctrlKey)) {
              ev.preventDefault();
              submit();
            }
          }}
        />
        <button
          type="button" className="btn-ia"
          disabled={busy || !hasClaudeKey || !input.trim()}
          onClick={() => submit()}
          title="Enviar (⌘/Ctrl + Enter)"
        >
          {busy ? "Enviando…" : "Enviar →"}
        </button>
      </div>
    </div>
  );
}
