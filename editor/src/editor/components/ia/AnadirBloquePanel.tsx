import { useState } from "react";
import type { Skill } from "../../../registry/skills";
import { IaAdvancedOptions } from "./IaAdvancedOptions";
import { ManageSkillsModal } from "./ManageSkillsModal";
import { IaResultModal } from "./IaResultModal";
import { CLIP_META } from "../../../registry";
import { ClipLivePreview } from "../../DesignEditor";
import type { Clip } from "../../../compositions/DynamicSequence";
import { describeProject } from "../../actions/timelineTools";
import { FPS } from "../../utils/constants";
import {
  apiBloquesToProposed,
  proposedBlockAsPreviewClip,
} from "../../utils/proposedBlocks";
import type { ProposedBlock } from "../../utils/proposedBlocks";
import { useIaGeneration, uploadRefs } from "../../hooks/useIaGeneration";
import type { TimelineBookmark } from "../../utils/timelineExtras";
import { useIaHistory, formatHistoryAge } from "../../hooks/useIaHistory";
import { formatAiError } from "./formatAiError";
import { ReferenciasUpload, type RefItem } from "./ReferenciasUpload";
import { useIaTaskStatus } from "./useIaTextStatus";
import { formatElapsed, useElapsedSeconds } from "../../hooks/useElapsed";

// ─── Constantes ────────────────────────────────────────────────────────────────

const ESTILO_CHIPS = [
  "Neón",
  "Minimal oscuro",
  "Premium dorado",
  "Bold morado",
] as const;

// ─── Tipos ─────────────────────────────────────────────────────────────────────

type SelectedClipInfo = {
  startFrame: number;
  durationFrames: number;
};

type HistoryEntry = {
  blocks: ProposedBlock[];
};

type Props = {
  totalDurationSec: number;
  transcript?: string | null;
  onApplyBlocks: (blocks: ProposedBlock[]) => void;
  selectedVideoClip?: SelectedClipInfo | null;
  projectContextStr?: string;
  sceneContext?: { activeName: string; scenes: { name: string; durationSec: number; clipCount: number }[] };
  bookmarks?: TimelineBookmark[];
  projectSkills?: Skill[];
  onProjectSkillsChange?: (skills: Skill[]) => void;
  /** Resolución real del proyecto — la IA compone para este lienzo. */
  renderSize?: { width: number; height: number };
  /** Clips actuales de la timeline — la IA los recibe para no duplicar/solapar. */
  clips?: Clip[];
};

// ─── Helpers ───────────────────────────────────────────────────────────────────

function buildFullBrief(opts: {
  brief: string;
  estilo: string;
  projectContextStr?: string;
  hiddenInstructions?: string;
  tramo?: { startSec: number; endSec: number } | null;
}): string {
  const parts: string[] = [];
  if (opts.brief.trim()) parts.push(opts.brief.trim());
  if (opts.estilo) parts.push(`Estilo visual: ${opts.estilo}`);
  if (opts.projectContextStr) parts.push(`[Contexto del proyecto: ${opts.projectContextStr}]`);
  if (opts.hiddenInstructions?.trim()) parts.push(opts.hiddenInstructions.trim());
  if (opts.tramo) parts.push(`[Genera solo para el tramo ${opts.tramo.startSec.toFixed(1)}s–${opts.tramo.endSec.toFixed(1)}s]`);
  return parts.join(". ");
}

function parseBlocks(data: unknown): ProposedBlock[] {
  const d = data as { bloques?: unknown[]; estiloVisual?: string };
  const blocks = apiBloquesToProposed(d.bloques ?? []);
  if (!blocks.length) throw new Error("La IA no devolvió bloques válidos");
  return blocks;
}

// ─── Componente ────────────────────────────────────────────────────────────────

/**
 * "Añadir a la escena": genera un gráfico puntual (título, lista, stat…) y lo
 * coloca directamente en el tramo actual del timeline. La creación de elementos
 * reutilizables para la biblioteca vive en Añadir → Mis elementos
 * (ver ElementCreateWithIa.tsx), no aquí.
 */
export function AnadirBloquePanel({
  totalDurationSec,
  transcript,
  onApplyBlocks,
  selectedVideoClip,
  projectContextStr,
  sceneContext,
  bookmarks = [],
  projectSkills = [],
  onProjectSkillsChange,
  renderSize,
  clips,
}: Props) {
  const [brief, setBrief] = useState("");
  const [hiddenInstructions, setHiddenInstructions] = useState("");
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [showSkillsModal, setShowSkillsModal] = useState(false);
  const [estilo, setEstilo] = useState("");

  const applySkill = (skill: Skill) => {
    setBrief(skill.brief);
    setHiddenInstructions(skill.hiddenInstructions ?? "");
    setActiveSkillId(skill.id);
  };
  const [refs, setRefs] = useState<RefItem[]>([]);
  const [ajuste, setAjuste] = useState("");
  const [ajusteBusy, setAjusteBusy] = useState(false);
  const [ajusteError, setAjusteError] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);

  const iaStatus = useIaTaskStatus("graficos");

  const blocksGen = useIaGeneration<ProposedBlock[]>("/api/generar-bloques");
  const { history, push: pushHistory } = useIaHistory<HistoryEntry>(5);

  // Tramo del clip seleccionado
  const tramo = selectedVideoClip
    ? {
      startSec: selectedVideoClip.startFrame / FPS,
      endSec: (selectedVideoClip.startFrame + selectedVideoClip.durationFrames) / FPS,
    }
    : null;

  const busy = blocksGen.busy || ajusteBusy;
  const elapsed = useElapsedSeconds(busy);

  // ─── Generación principal ─────────────────────────────────────────────────

  const handleGenerate = async () => {
    const fullBrief = buildFullBrief({ brief, estilo, projectContextStr, hiddenInstructions, tramo });
    if (!fullBrief.replace(/\[.*?\]/g, "").trim() && !transcript?.trim()) {
      blocksGen.reset();
      return;
    }

    const referencias = await uploadRefs(refs, 3);

    const duracionSeg = tramo ? tramo.endSec - tramo.startSec : totalDurationSec;
    const refBody = referencias.length ? referencias : undefined;
    const bookmarkPayload = bookmarks.length
      ? bookmarks.map(b => ({ frame: b.frame, label: b.label }))
      : undefined;
    const scenePayload = sceneContext?.scenes.length
      ? { activeName: sceneContext.activeName, scenes: sceneContext.scenes }
      : undefined;
    const timelineResumen = clips?.length ? JSON.stringify(describeProject(clips)) : undefined;
    const body = transcript?.trim()
      ? { transcripcion: transcript, brief: fullBrief || undefined, duracionSeg, referencias: refBody, bookmarks: bookmarkPayload, sceneContext: scenePayload, formato: renderSize, timelineResumen }
      : { brief: fullBrief, duracionSeg, referencias: refBody, bookmarks: bookmarkPayload, sceneContext: scenePayload, formato: renderSize, timelineResumen };

    const newBlocks = await blocksGen.generate(body, (data) => {
      const blocks = parseBlocks(data);
      return tramo
        ? blocks.map(b => ({ ...b, startSec: b.startSec + tramo.startSec }))
        : blocks;
    });

    if (newBlocks) {
      pushHistory({ blocks: newBlocks }, brief || estilo || "Gráficos");
    }

    setAjuste("");
    setAjusteError("");
  };

  // ─── Ajustar / Refinar ────────────────────────────────────────────────────

  const handleAjustar = async () => {
    if (!ajuste.trim() || !blocksGen.result) return;
    setAjusteBusy(true);
    setAjusteError("");

    try {
      const blockCtx = blocksGen.result
        .slice(0, 8)
        .map(b => `[${b.startSec.toFixed(1)}s ${b.type}]`)
        .join(", ");
      const fullBrief = buildFullBrief({ brief: ajuste, estilo, projectContextStr, hiddenInstructions, tramo });
      const duracionSeg = tramo ? tramo.endSec - tramo.startSec : totalDurationSec;
      await blocksGen.generate(
        { brief: `${fullBrief}. Bloques actuales para referencia: ${blockCtx}`, duracionSeg },
        (data) => {
          const blocks = parseBlocks(data);
          return tramo
            ? blocks.map(b => ({ ...b, startSec: b.startSec + tramo.startSec }))
            : blocks;
        },
      );
      setAjuste("");
    } catch (e) {
      setAjusteError(formatAiError(e instanceof Error ? e.message : "Error"));
    } finally {
      setAjusteBusy(false);
    }
  };

  // ─── Aplicar resultado ────────────────────────────────────────────────────

  const handleApplyBlocks = () => {
    if (blocksGen.result) {
      onApplyBlocks(blocksGen.result);
      blocksGen.reset();
    }
  };

  const canGenerate = !busy && (iaStatus?.keyReady ?? true);

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="ia-crear-elemento-panel">
      {showSkillsModal && (
        <ManageSkillsModal
          userSkills={projectSkills}
          onSave={skills => onProjectSkillsChange?.(skills)}
          onClose={() => setShowSkillsModal(false)}
        />
      )}

      <IaAdvancedOptions
        task="graficos"
        userSkills={projectSkills}
        activeSkillId={activeSkillId}
        onSelectSkill={applySkill}
        onManageSkills={() => setShowSkillsModal(true)}
      />

      {/* ── Clip seleccionado ── */}
      {tramo && (
        <div className="ia-tramo-badge">
          📎 Tramo seleccionado: <strong>{tramo.startSec.toFixed(1)}s – {tramo.endSec.toFixed(1)}s</strong>
          <span className="ia-tramo-hint">Los gráficos se generarán para este segmento</span>
        </div>
      )}

      {/* ── Transcripción disponible ── */}
      {transcript && (
        <p className="ia-hint" style={{ color: "var(--accent)" }}>
          ✓ Transcripción disponible ({transcript.length} car.) — se usará como contexto
        </p>
      )}


      {/* ── Brief ── */}
      <div className="ia-field-block">
        <label className="ia-field-label">Describe los gráficos</label>
        <textarea
          className="ia-textarea"
          value={brief}
          onChange={e => { setBrief(e.target.value); setActiveSkillId(null); }}
          placeholder="Ej: 3 puntos clave con badges y CTA al final"
          rows={3}
          disabled={busy}
        />
      </div>

      {/* ── Estilo ── */}
      <div className="ia-field-block">
        <label className="ia-field-label">Estilo visual</label>
        <div className="ia-quick-presets">
          {ESTILO_CHIPS.map(s => (
            <button
              key={s}
              type="button"
              className={`ia-quick-preset${estilo === s ? " active" : ""}`}
              disabled={busy}
              onClick={() => setEstilo(prev => prev === s ? "" : s)}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {/* ── Referencias visuales ── */}
      <ReferenciasUpload
        refs={refs}
        onChange={setRefs}
        max={3}
        accept="image/*,video/*"
        label="Referencia de estilo"
        hint="opcional — la IA analiza colores y tipografía"
        disabled={busy}
      />

      {/* ── Botón generar ── */}
      <button
        type="button"
        className="btn-ia"
        onClick={() => void handleGenerate()}
        disabled={!canGenerate}
        title={!iaStatus?.keyReady ? "Configura la API key en Ajustes → IA" : undefined}
      >
        {blocksGen.busy
          ? <><span className="spin">⟳</span> Generando…{formatElapsed(elapsed)}</>
          : "✨ Generar gráficos"}
      </button>

      {(blocksGen.error || ajusteError) && (
        <div className="ia-error">{blocksGen.error || ajusteError}</div>
      )}

      {/* ══ Resultado ══ */}
      {(blocksGen.result || blocksGen.busy) && (
        <IaResultModal
          title={blocksGen.busy ? `Generando gráficos…${formatElapsed(elapsed)}` : `✨ ${blocksGen.result?.length ?? 0} gráficos generados`}
          subtitle={blocksGen.result ? `${blocksGen.result.length} bloques para el timeline` : undefined}
          busy={blocksGen.busy}
          onClose={() => { blocksGen.reset(); setAjuste(""); setAjusteError(""); }}
          onApply={handleApplyBlocks}
          onRegenerate={() => void handleGenerate()}
          applyLabel="✓ Aplicar al timeline"
          refine={blocksGen.result ? {
            value: ajuste,
            onChange: setAjuste,
            onSubmit: () => void handleAjustar(),
            busy: ajusteBusy,
            error: ajusteError || undefined,
            placeholder: "Ej: Quita el badge, más dramático, añade countdown…",
          } : undefined}
        >
          {blocksGen.result?.map(b => (
            <div key={b.id} className="ia-result-block-card">
              <span className="ia-result-block-icon">{CLIP_META[b.type]?.icon}</span>
              <div className="ia-result-block-info">
                <span className="ia-result-block-name">{b.type}</span>
                <span className="ia-result-block-meta">{b.summary} · {b.startSec.toFixed(1)}s · {b.durationSec.toFixed(1)}s</span>
              </div>
              <div className="ia-result-block-preview">
                <ClipLivePreview clip={proposedBlockAsPreviewClip(b)} fps={FPS} variant="ia-panel" />
              </div>
            </div>
          ))}
        </IaResultModal>
      )}

      {/* ── Historial de sesión ── */}
      {history.length > 0 && (
        <details className="ia-history-section" open={historyOpen} onToggle={e => setHistoryOpen((e.target as HTMLDetailsElement).open)}>
          <summary className="ia-history-summary">
            🕑 Historial de sesión ({history.length})
          </summary>
          <div className="ia-history-list">
            {history.map(entry => (
              <div key={entry.id} className="ia-history-entry">
                <span className="ia-history-label">✨ {entry.briefLabel}</span>
                <span className="ia-history-age">{formatHistoryAge(entry.timestamp)}</span>
                <button
                  type="button"
                  className="btn-ia-compact toolbar-btn"
                  onClick={() => blocksGen.setResult(entry.data.blocks)}
                >
                  Recuperar
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
