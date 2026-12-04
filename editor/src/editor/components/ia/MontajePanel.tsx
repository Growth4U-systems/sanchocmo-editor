import { useRef, useState } from "react";
import { CLIP_META } from "../../../registry";
import type { MontarClipProposal, MontarProyectoProposal } from "../../utils/proposedBlocks";
import { uid } from "../../utils/constants";
import { detectAssetType, uploadAssetFile } from "./uploadAsset";
import { useIaTaskStatus } from "./useIaTextStatus";
import { formatAiError } from "./formatAiError";
import { formatElapsed, useElapsedSeconds } from "../../hooks/useElapsed";
import type { Skill } from "../../../registry/skills";
import { IaAdvancedOptions } from "./IaAdvancedOptions";
import { ManageSkillsModal } from "./ManageSkillsModal";
import { IaResultModal } from "./IaResultModal";
import { readSseStream } from "./readSse";

export type MontarAssetItem = {
  id: string;
  file?: File;
  url?: string;
  type: "video" | "image" | "audio";
  name: string;
  prompt: string;
  role: "timeline" | "referencia";
  uploading?: boolean;
};

export type MontarPlan = {
  analisis: string;
  duracionEstimadaSec: number;
  estructura: {
    nombre: string;
    inicioSec: number;
    duracionSec: number;
    descripcion: string;
    elementos?: string[];
  }[];
  preguntas: {
    id: string;
    pregunta: string;
    opciones?: string[];
    requerida?: boolean;
  }[];
  recomendaciones: string[];
  listoParaMontar: boolean;
};

type ChatMsg = { role: "user" | "assistant"; content: string };

type Props = {
  onApplyMontar: (proposal: MontarProyectoProposal, replaceTimeline: boolean) => void;
  projectSkills?: Skill[];
  onProjectSkillsChange?: (skills: Skill[]) => void;
  bookmarks?: { frame: number; label?: string }[];
  /** Memoria/contexto del proyecto — se añade al brief. */
  aiContext?: string;
  /** Resolución real del proyecto — la IA compone para este lienzo. */
  renderSize?: { width: number; height: number };
};

function clipsFromApi(data: {
  resumen?: string;
  cambios?: string[];
  clips?: unknown[];
  duracionTotalSec?: number;
}): MontarProyectoProposal {
  const clips: MontarClipProposal[] = (data.clips ?? []).map((c) => {
    const row = c as MontarClipProposal & { type: string; animations?: unknown };
    return {
      id: uid(),
      type: row.type as MontarClipProposal["type"],
      track: Number(row.track) || 0,
      startSec: Number(row.startSec) || 0,
      durationSec: Math.max(1, Number(row.durationSec) || 3),
      props: row.props ?? {},
      transform: row.transform,
      aiAnimations: row.animations,
      summary: row.summary ?? row.type,
      assetName: row.assetName,
    };
  });
  return {
    resumen: data.resumen ?? "",
    cambios: data.cambios ?? [],
    clips: [...clips].sort((a, b) => a.track - b.track || a.startSec - b.startSec),
    duracionTotalSec: data.duracionTotalSec ?? 0,
  };
}

function trackLabel(track: number): string {
  if (track === 0) return "Vídeo";
  if (track === 1) return "Marca";
  if (track === 3) return "Subs";
  if (track >= 5) return "Audio";
  return `Gráfico`;
}

export function MontajePanel({ onApplyMontar, projectSkills = [], onProjectSkillsChange, bookmarks = [], aiContext, renderSize }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const refFileRef = useRef<HTMLInputElement>(null);
  const [assets, setAssets] = useState<MontarAssetItem[]>([]);
  const [brief, setBrief] = useState("");
  const [hiddenInstructions, setHiddenInstructions] = useState("");
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [showSkillsModal, setShowSkillsModal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");
  const [plan, setPlan] = useState<MontarPlan | null>(null);
  const [conversation, setConversation] = useState<ChatMsg[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [proposal, setProposal] = useState<MontarProyectoProposal | null>(null);
  const [replaceTimeline, setReplaceTimeline] = useState(true);
  const [captions, setCaptions] = useState<"none" | "lowerthird" | "overlay">("lowerthird");
  const [refineText, setRefineText] = useState("");
  const [refineBusy, setRefineBusy] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const [autopilot, setAutopilot] = useState<{ label: string; pct: number } | null>(null);
  const [showMoreActions, setShowMoreActions] = useState(false);
  const elapsed = useElapsedSeconds(busy || planBusy);
  // Gating por credenciales: evita subir todo el material para fallar al final.
  const taskStatus = useIaTaskStatus("montaje");
  const keyReady = taskStatus?.keyReady ?? true;

  const applySkill = (skill: Skill) => {
    setBrief(skill.brief);
    setHiddenInstructions(skill.hiddenInstructions ?? "");
    setActiveSkillId(skill.id);
  };

  const addFiles = (files: FileList | File[], role: "timeline" | "referencia") => {
    const next = Array.from(files).map(file => ({
      id: uid(),
      file,
      type: detectAssetType(file),
      name: file.name,
      prompt: role === "referencia" ? "Referencia de estilo visual" : "",
      role,
    }));
    setAssets(prev => [...prev, ...next]);
  };

  const uploadItem = async (item: MontarAssetItem): Promise<MontarAssetItem> => {
    if (item.url || !item.file) return item;
    const url = await uploadAssetFile(item.file, item.type);
    return { ...item, url };
  };

  const fullBrief = () => {
    const ctx = aiContext?.trim() ? `Contexto del proyecto: ${aiContext.trim()}` : "";
    return [brief.trim(), hiddenInstructions.trim(), ctx].filter(Boolean).join("\n\n");
  };

  const uploadAssets = async (): Promise<MontarAssetItem[]> => {
    const pending = assets.filter(a => !a.url && a.file);
    if (pending.length) {
      setAssets(prev => prev.map(a => pending.some(p => p.id === a.id) ? { ...a, uploading: true } : a));
    }
    const uploaded = await Promise.all(assets.map(a => uploadItem(a)));
    setAssets(uploaded.map(a => ({ ...a, uploading: false })));
    return uploaded;
  };

  const apiBody = (uploaded: MontarAssetItem[]) => {
    const answerMsgs: ChatMsg[] = Object.entries(answers)
      .filter(([, v]) => v.trim())
      .map(([id, v]) => {
        const q = plan?.preguntas.find(p => p.id === id);
        return { role: "user" as const, content: q ? `${q.pregunta} → ${v}` : v };
      });
    const conv = [...conversation, ...answerMsgs.filter(
      am => !conversation.some(c => c.content === am.content),
    )];
    return {
      brief: fullBrief(),
      assets: uploaded.map(a => ({
        url: a.url!,
        type: a.type,
        name: a.name,
        prompt: a.prompt.trim(),
        role: a.role,
      })),
      opciones: {
        captions,
        transcribir: captions !== "none",
        incluirGraficos: true,
      },
      bookmarks: bookmarks.length
        ? bookmarks.map(b => ({ frame: b.frame, label: b.label }))
        : undefined,
      plan: plan ?? undefined,
      conversacion: conv.length ? conv : undefined,
      formato: renderSize,
    };
  };

  const validate = (): string | null => {
    if (!keyReady) {
      return `Falta configurar ${taskStatus?.providerName ?? "la IA de texto"} para montar. Añade tus credenciales en ⚙ Ajustes → IA.`;
    }
    if (!brief.trim()) return "Escribe qué vídeo quieres crear";
    if (!assets.length) return "Añade al menos un archivo";
    if (assets.some(a => !a.prompt.trim())) return "Describe cada archivo";
    if (!assets.some(a => a.role === "timeline")) {
      return "Necesitas al menos un archivo de timeline (no solo referencias)";
    }
    return null;
  };

  const planificar = async (userMsg?: string) => {
    const err = validate();
    if (err) { setError(err); return; }

    setPlanBusy(true);
    setError("");
    setStatusMsg("Analizando brief y assets…");
    try {
      const uploaded = await uploadAssets();
      const nextConv: ChatMsg[] = userMsg
        ? [...conversation, { role: "user", content: userMsg }]
        : conversation;

      const res = await fetch("/api/montar-planificar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...apiBody(uploaded),
          opciones: { transcribir: false },
          conversacion: nextConv.length ? nextConv : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Error al planificar");

      const p = data.plan as MontarPlan;
      setPlan(p);
      setShowPlan(true);
      setConversation([
        ...nextConv,
        { role: "assistant", content: p.analisis },
      ]);
      setStatusMsg("");
    } catch (e) {
      setError(formatAiError(e instanceof Error ? e.message : "Error"));
      setStatusMsg("");
    } finally {
      setPlanBusy(false);
    }
  };

  const montar = async (refinar?: string) => {
    const err = validate();
    if (err) { setError(err); return; }

    setBusy(true);
    if (refinar) setRefineBusy(true);
    setError("");
    setStatusMsg(refinar ? "Refinando montaje…" : "Montando vídeo (puede tardar 1-2 min)…");
    try {
      const uploaded = await uploadAssets();

      const refCount = uploaded.filter(a => a.role === "referencia").length;
      if (refCount > 0) setStatusMsg(`Analizando ${refCount} referencia(s)…`);

      const res = await fetch("/api/montar-proyecto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...apiBody(uploaded),
          refinar: refinar?.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Error al montar");
      setProposal(clipsFromApi(data.propuesta));
      setStatusMsg("");
      if (refinar) setRefineText("");
    } catch (e) {
      setError(formatAiError(e instanceof Error ? e.message : "Error"));
      setStatusMsg("");
    } finally {
      setBusy(false);
      setRefineBusy(false);
    }
  };

  const runAutopilot = async () => {
    const err = validate();
    if (err) { setError(err); return; }

    setBusy(true);
    setError("");
    setAutopilot({ label: "Preparando material…", pct: 5 });
    try {
      const uploaded = await uploadAssets();
      const res = await fetch("/api/autopilot-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief: fullBrief(),
          assets: uploaded.map(a => ({
            url: a.url!, type: a.type, name: a.name, prompt: a.prompt.trim(), role: a.role,
          })),
          opciones: { captions },
          bookmarks: bookmarks.length
            ? bookmarks.map(b => ({ frame: b.frame, label: b.label }))
            : undefined,
          formato: renderSize,
        }),
      });
      await readSseStream(res, (payload) => {
        if (typeof payload.pct === "number") {
          setAutopilot({ label: String(payload.label ?? ""), pct: Number(payload.pct) });
        }
        if (payload.done && payload.propuesta) {
          setProposal(clipsFromApi(payload.propuesta as Parameters<typeof clipsFromApi>[0]));
        }
      });
    } catch (e) {
      setError(formatAiError(e instanceof Error ? e.message : "Error en el autopilot"));
    } finally {
      setBusy(false);
      setAutopilot(null);
    }
  };

  /**
   * Autopilot LIGERO (T14): ordena los archivos y, si se pide, transcribe+subtitula
   * SIN llamar a ningún LLM de texto — no exige `keyReady` ni `brief`. Pensado como
   * corte rápido y gratis, o para cuando no hay proveedor de IA configurado.
   */
  const runAutopilotLite = async () => {
    if (!assets.length) { setError("Añade al menos un archivo"); return; }
    if (!assets.some(a => a.role === "timeline")) {
      setError("Necesitas al menos un archivo de timeline (no solo referencias)");
      return;
    }

    setBusy(true);
    setError("");
    setAutopilot({ label: "Preparando material…", pct: 5 });
    try {
      const uploaded = await uploadAssets();
      const res = await fetch("/api/autopilot-lite-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assets: uploaded.map(a => ({
            url: a.url!, type: a.type, name: a.name, prompt: a.prompt.trim(), role: a.role,
          })),
          opciones: { captions },
          formato: renderSize,
        }),
      });
      await readSseStream(res, (payload) => {
        if (typeof payload.pct === "number") {
          setAutopilot({ label: String(payload.label ?? ""), pct: Number(payload.pct) });
        }
        if (payload.done && payload.propuesta) {
          setProposal(clipsFromApi(payload.propuesta as Parameters<typeof clipsFromApi>[0]));
        }
      });
    } catch (e) {
      setError(formatAiError(e instanceof Error ? e.message : "Error en el corte rápido"));
    } finally {
      setBusy(false);
      setAutopilot(null);
    }
  };

  const sendChat = () => {
    const msg = chatInput.trim();
    if (!msg || planBusy) return;
    setChatInput("");
    void planificar(msg);
  };

  const answerQuestion = (qId: string, answer: string) => {
    setAnswers(prev => ({ ...prev, [qId]: answer }));
    const q = plan?.preguntas.find(p => p.id === qId);
    if (q) {
      setChatInput(`Re: ${q.pregunta} → ${answer}`);
    }
  };

  const icon = (t: MontarAssetItem["type"]) => t === "video" ? "🎬" : t === "audio" ? "🎵" : "🖼";

  const pendingQuestions = plan?.preguntas.filter(q => q.requerida && !answers[q.id]) ?? [];

  return (
    <>
      {showSkillsModal && (
        <ManageSkillsModal
          userSkills={projectSkills}
          onSave={skills => onProjectSkillsChange?.(skills)}
          onClose={() => setShowSkillsModal(false)}
        />
      )}
      <IaAdvancedOptions
        task="montaje"
        userSkills={projectSkills}
        activeSkillId={activeSkillId}
        onSelectSkill={applySkill}
        onManageSkills={() => setShowSkillsModal(true)}
      />
      <textarea className="ia-textarea" value={brief} onChange={e => { setBrief(e.target.value); setActiveSkillId(null); }}
        placeholder="Brief: Ej. Píldora de 90s sobre ventas B2B. Hook fuerte, 3 puntos clave con gráficos, CTA final."
        rows={3} disabled={busy || planBusy} />

      <div className="ia-block-row" style={{ gap: 6 }}>
        <div className="upload-zone" style={{ flex: 1, padding: "12px 8px" }}
          onClick={() => fileRef.current?.click()}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files, "timeline"); }}>
          <span className="upload-icon" style={{ fontSize: 20 }}>📦</span>
          <p className="upload-text" style={{ fontSize: 11 }}><strong>Timeline</strong> — vídeos, logos, audio</p>
          <input ref={fileRef} type="file" multiple accept="video/*,image/*,audio/*" hidden
            onChange={e => { if (e.target.files?.length) addFiles(e.target.files, "timeline"); e.target.value = ""; }} />
        </div>
        <div className="upload-zone montaje-ref-zone" style={{ flex: 1, padding: "12px 8px" }}
          onClick={() => refFileRef.current?.click()}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files, "referencia"); }}>
          <span className="upload-icon" style={{ fontSize: 20 }}>🎨</span>
          <p className="upload-text" style={{ fontSize: 11 }}><strong>Referencia</strong> — estilo (no va al vídeo)</p>
          <input ref={refFileRef} type="file" multiple accept="image/*,video/*" hidden
            onChange={e => { if (e.target.files?.length) addFiles(e.target.files, "referencia"); e.target.value = ""; }} />
        </div>
      </div>

      {assets.length > 0 && (
        <div className="montaje-asset-list">
          {assets.map(a => (
            <div key={a.id} className={`montaje-asset-card${a.role === "referencia" ? " montaje-asset-card--ref" : ""}`}>
              <div className="montaje-asset-head">
                <span>{icon(a.type)}</span>
                <span className="montaje-asset-name">{a.name}</span>
                {a.role === "referencia" && <span className="ia-block-badge">REF</span>}
                {a.uploading && <span className="ia-block-badge">…</span>}
                <select value={a.role} style={{ fontSize: 10 }}
                  onChange={e => setAssets(p => p.map(x => x.id === a.id ? { ...x, role: e.target.value as MontarAssetItem["role"] } : x))}
                  disabled={busy || planBusy}>
                  <option value="timeline">Timeline</option>
                  <option value="referencia">Referencia</option>
                </select>
                <button type="button" className="tpl-btn danger"
                  onClick={() => setAssets(p => p.filter(x => x.id !== a.id))}>✕</button>
              </div>
              <input type="text" className="ia-block-input"
                placeholder={a.role === "referencia"
                  ? 'Qué estilo copiar: "colores marca", "look premium"'
                  : 'Orden y rol: "intro 3s", "vídeo principal", "música fondo"'}
                value={a.prompt}
                onChange={e => setAssets(p => p.map(x => x.id === a.id ? { ...x, prompt: e.target.value } : x))}
                disabled={busy || planBusy} />
            </div>
          ))}
        </div>
      )}

      <div className="ia-block-row" style={{ gap: 8, alignItems: "center" }}>
        <label style={{ fontSize: 11 }}>Subtítulos</label>
        <select value={captions} onChange={e => setCaptions(e.target.value as typeof captions)} style={{ fontSize: 11, flex: 1 }}
          disabled={busy || planBusy}>
          <option value="none">No</option>
          <option value="lowerthird">Sí — lower third</option>
          <option value="overlay">Sí — centrados</option>
        </select>
      </div>

      {/* Plan editorial */}
      {showPlan && plan && (
        <div className="montaje-plan-panel">
          <div className="montaje-plan-header">
            <span className="montaje-plan-title">📋 Plan editorial</span>
            <span className="montaje-plan-duration">~{plan.duracionEstimadaSec}s</span>
            <button type="button" className="tpl-btn" style={{ marginLeft: "auto", fontSize: 10 }}
              onClick={() => setShowPlan(false)}>Ocultar</button>
          </div>
          <p className="montaje-plan-analisis">{plan.analisis}</p>

          {plan.estructura.length > 0 && (
            <div className="montaje-plan-fases">
              {plan.estructura.map((f, i) => (
                <div key={i} className="montaje-plan-fase">
                  <span className="montaje-plan-fase-time">{f.inicioSec}s</span>
                  <div>
                    <strong>{f.nombre}</strong>
                    <span className="montaje-plan-fase-desc">{f.descripcion}</span>
                    {f.elementos?.length ? (
                      <span className="montaje-plan-fase-els">{f.elementos.join(" · ")}</span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}

          {plan.preguntas.length > 0 && (
            <div className="montaje-plan-preguntas">
              <span className="montaje-plan-subtitle">Preguntas del asistente</span>
              {plan.preguntas.map(q => (
                <div key={q.id} className="montaje-plan-pregunta">
                  <p>{q.pregunta}{q.requerida ? " *" : ""}</p>
                  {q.opciones?.length ? (
                    <div className="montaje-plan-opciones">
                      {q.opciones.map(opt => (
                        <button key={opt} type="button"
                          className={`ia-style-chip${answers[q.id] === opt ? " active" : ""}`}
                          onClick={() => answerQuestion(q.id, opt)}>
                          {opt}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <input type="text" className="ia-block-input" style={{ fontSize: 11 }}
                      placeholder="Tu respuesta…"
                      value={answers[q.id] ?? ""}
                      onChange={e => setAnswers(prev => ({ ...prev, [q.id]: e.target.value }))} />
                  )}
                </div>
              ))}
            </div>
          )}

          {conversation.length > 1 && (
            <div className="ia-chat ia-chat--compact">
              {conversation.slice(-4).map((m, i) => (
                <div key={i} className={`ia-chat-msg ia-chat-msg--${m.role}`}>
                  {m.content}
                </div>
              ))}
            </div>
          )}

          <div className="montaje-chat-input-row">
            <input type="text" className="ia-block-input" style={{ flex: 1, fontSize: 11 }}
              placeholder="Responde o pide cambios al plan…"
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") sendChat(); }}
              disabled={planBusy} />
            <button type="button" className="toolbar-btn" onClick={sendChat} disabled={planBusy || !chatInput.trim()}>
              {planBusy ? "…" : "→"}
            </button>
          </div>
        </div>
      )}

      {statusMsg && !autopilot && <p className="ia-hint" style={{ color: "var(--accent)" }}>{statusMsg}{formatElapsed(elapsed)}</p>}

      {/* Progreso del autopilot por etapas */}
      {autopilot && (
        <div className="ia-callout">
          <div className="ia-progress-label"><span className="spin">⚡</span> {autopilot.label}</div>
          <div className="ia-progress-track">
            <div className="ia-progress-fill" style={{ width: `${autopilot.pct}%` }} />
          </div>
        </div>
      )}

      {/*
        Antes: 4 botones apretados, cada uno peleando por la misma atención
        visual — pedido directo del usuario ("eliminar cosas inservibles e
        innecesarias... unificar"). Investigado primero: ninguna de las 4
        acciones es redundante (Autopilot = Planificar + Montar encadenados
        sin revisión; Montar directo salta la planificación; Corte rápido no
        usa IA de texto y es la única que funciona sin proveedor configurado)
        — así que no se borró ninguna, se redujo cuál se ve por defecto.
        Autopilot (la opción recomendada de "un clic") queda como única
        acción visible; el resto vive tras "Más opciones", salvo Corte
        rápido, que se queda siempre visible si no hay IA de texto
        configurada — sería la ÚNICA acción utilizable en ese caso, ocultarla
        dejaría al usuario sin ningún botón habilitado.
      */}
      <div className="ia-montaje-actions">
        <button type="button" className="btn-ia btn-ia--stacked"
          onClick={() => void runAutopilot()}
          disabled={busy || planBusy || !keyReady || !assets.length || !brief.trim()}>
          {busy && autopilot
            ? <><span className="spin">⟳</span> {autopilot.label || "Montando…"}</>
            : (
              <>
                <span className="ia-option-title">⚡ Autopilot</span>
                <span className="ia-option-caption">Vídeo completo en 1 clic, con gráficos y subtítulos</span>
              </>
            )}
        </button>

        {!keyReady && (
          <button type="button" className="ia-montaje-option ia-montaje-option--wide"
            onClick={() => void runAutopilotLite()}
            disabled={busy || planBusy || !assets.length}>
            <span className="ia-option-title">{busy && autopilot ? <><span className="spin">⟳</span> {autopilot.label}</> : "🆓 Corte rápido"}</span>
            <span className="ia-option-caption">Ordena y subtitula sin IA de texto — gratis, sin brief</span>
          </button>
        )}

        <div className="ia-advanced">
          <button
            type="button" className="ia-advanced-head"
            onClick={() => setShowMoreActions(o => !o)}
            title="Más formas de montar: sin planificación previa, revisando la estructura antes, o sin usar IA de texto"
          >
            <span>⚙ Más formas de montar</span>
            <span className="ia-context-caret">{showMoreActions ? "▲" : "▼"}</span>
          </button>
          {showMoreActions && (
            <div className="ia-advanced-body">
              <div className="ia-montaje-option-row">
                <button type="button" className="ia-montaje-option"
                  onClick={() => void montar()}
                  disabled={busy || planBusy || !keyReady || !assets.length || !brief.trim()}>
                  <span className="ia-option-title">{busy && !autopilot ? <><span className="spin">⟳</span> Montando…</> : "🚀 Montar directo"}</span>
                  <span className="ia-option-caption">Sin planificación previa</span>
                </button>
                <button type="button" className="ia-montaje-option"
                  onClick={() => void planificar()}
                  disabled={busy || planBusy || !keyReady || !assets.length || !brief.trim()}>
                  <span className="ia-option-title">{planBusy ? <><span className="spin">⟳</span> Planificando…</> : "📋 Planificar primero"}</span>
                  <span className="ia-option-caption">Revisa la estructura antes de montar</span>
                </button>
              </div>
              {keyReady && (
                <button type="button" className="ia-montaje-option ia-montaje-option--wide"
                  onClick={() => void runAutopilotLite()}
                  disabled={busy || planBusy || !assets.length}>
                  <span className="ia-option-title">{busy && autopilot ? <><span className="spin">⟳</span> {autopilot.label}</> : "🆓 Corte rápido"}</span>
                  <span className="ia-option-caption">Ordena y subtitula sin IA de texto — gratis, sin brief</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {pendingQuestions.length > 0 && !planBusy && (
        <p className="ia-hint" style={{ fontSize: 10 }}>
          💡 Responde {pendingQuestions.length} pregunta(s) para un montaje más preciso (opcional).
        </p>
      )}

      {error && <div className="ia-error">{error}</div>}

      {(proposal || busy) && (
        <IaResultModal
          title={busy ? "Generando montaje profesional…" : `🎬 ${proposal?.clips.length ?? 0} clips · timeline ordenada`}
          subtitle={proposal ? `~${proposal.duracionTotalSec.toFixed(0)}s · ordenados por pista y tiempo` : undefined}
          busy={busy}
          onClose={() => { setProposal(null); setError(""); }}
          onApply={() => { if (proposal) { onApplyMontar(proposal, replaceTimeline); setProposal(null); } }}
          onRegenerate={() => void montar()}
          applyLabel="✓ Montar en timeline"
          refine={{
            value: refineText,
            onChange: setRefineText,
            onSubmit: () => void montar(refineText),
            busy: refineBusy,
            placeholder: "Ej: más gráficos en el minuto 1, CTA más corto, quitar solapamientos…",
          }}
          extraFooter={
            <label style={{ fontSize: 11, display: "flex", gap: 6, alignItems: "center", cursor: "pointer" }}>
              <input type="checkbox" checked={replaceTimeline} onChange={e => setReplaceTimeline(e.target.checked)} />
              Reemplazar timeline
            </label>
          }
        >
          {proposal && (
            <>
              {proposal.resumen && (
                <p className="ia-result-resumen">{proposal.resumen}</p>
              )}
              {proposal.cambios.length > 0 && (
                <ul className="ia-changes-list">{proposal.cambios.map((c, i) => <li key={i}>{c}</li>)}</ul>
              )}
              <div className="montaje-timeline-preview">
                {proposal.clips.map(c => (
                  <div key={c.id} className="ia-result-clip-card montaje-clip-row">
                    <span className="ia-result-clip-icon">{CLIP_META[c.type]?.icon ?? "📄"}</span>
                    <span className="ia-result-clip-name">{c.assetName ?? c.summary}</span>
                    <span className="ia-result-clip-time">
                      {c.startSec.toFixed(1)}s → {(c.startSec + c.durationSec).toFixed(1)}s
                    </span>
                    <span className="ia-result-clip-track">{trackLabel(c.track)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </IaResultModal>
      )}
    </>
  );
}
