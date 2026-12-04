import { useState } from "react";
import { elementPackToLegacy } from "../../../registry/elementPack";
import type { ElementPack } from "../../../registry/elementPack";
import type { Skill } from "../../../registry/skills";
import { SkillsBar } from "./SkillsBar";
import { ManageSkillsModal } from "./ManageSkillsModal";
import { IaResultModal } from "./IaResultModal";
import { ClipLivePreview } from "../../DesignEditor";
import type { CustomElement } from "../../customElements";
import { FPS } from "../../utils/constants";
import { customElementToClip } from "../../utils/proposedBlocks";
import { useIaGeneration, uploadRefs } from "../../hooks/useIaGeneration";
import { formatAiError } from "./formatAiError";
import { IaTaskBanner } from "./IaTaskBanner";
import { ReferenciasUpload, type RefItem } from "./ReferenciasUpload";
import { useIaTaskStatus } from "./useIaTextStatus";
import { formatElapsed, useElapsedSeconds } from "../../hooks/useElapsed";

const ESTILO_CHIPS = [
  "Neón",
  "Minimal oscuro",
  "Premium dorado",
  "Bold morado",
] as const;

const TIPO_PRESETS = [
  { icon: "🏷️", label: "Badge", tipo: "badge" },
  { icon: "📣", label: "CTA", tipo: "cta" },
  { icon: "💰", label: "Precio", tipo: "pricing" },
  { icon: "📋", label: "Lista", tipo: "bulletlist" },
  { icon: "📊", label: "Stat", tipo: "statbar" },
  { icon: "💬", label: "Cita", tipo: "quote" },
] as const;

function buildFullBrief(opts: {
  brief: string;
  tipo: string;
  estilo: string;
  projectContextStr?: string;
  hiddenInstructions?: string;
}): string {
  const parts: string[] = [];
  if (opts.brief.trim()) parts.push(opts.brief.trim());
  if (opts.tipo) parts.push(`Tipo: ${opts.tipo}`);
  if (opts.estilo) parts.push(`Estilo visual: ${opts.estilo}`);
  if (opts.projectContextStr) parts.push(`[Contexto del proyecto: ${opts.projectContextStr}]`);
  if (opts.hiddenInstructions?.trim()) parts.push(opts.hiddenInstructions.trim());
  return parts.join(". ");
}

function parseElements(data: unknown): CustomElement[] {
  const d = data as { elementos?: ElementPack[] };
  const els = (d.elementos ?? []).map(p => elementPackToLegacy({ ...p, source: "user" }));
  if (!els.length) throw new Error("La IA no devolvió elementos válidos");
  return els;
}

type Props = {
  /** Guarda el elemento generado en la biblioteca ("Mis elementos"). */
  onSave: (el: CustomElement) => void;
  /** Además de guardar, añádelo ya al timeline en el playhead. */
  onAddToTimeline?: (el: CustomElement, atFrame: number) => void;
  currentFrame: number;
  projectContextStr?: string;
  renderSize?: { width: number; height: number };
  projectSkills?: Skill[];
  onProjectSkillsChange?: (skills: Skill[]) => void;
};

/**
 * Formulario inline "Crear con IA" para la biblioteca de elementos reutilizables
 * (Añadir → Mis elementos). Hermano de ElementRefineWithIa.tsx (mismo estilo/copy),
 * pero genera un elemento nuevo en vez de refinar uno ya seleccionado.
 */
export function ElementCreateWithIa({
  onSave, onAddToTimeline, currentFrame, projectContextStr, renderSize,
  projectSkills = [], onProjectSkillsChange,
}: Props) {
  const [brief, setBrief] = useState("");
  const [hiddenInstructions, setHiddenInstructions] = useState("");
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [showSkillsModal, setShowSkillsModal] = useState(false);
  const [estilo, setEstilo] = useState("");
  const [tipo, setTipo] = useState("");
  const [refs, setRefs] = useState<RefItem[]>([]);
  const [ajuste, setAjuste] = useState("");
  const [ajusteBusy, setAjusteBusy] = useState(false);
  const [ajusteError, setAjusteError] = useState("");

  const iaStatus = useIaTaskStatus("elementos");
  const elementGen = useIaGeneration<CustomElement[]>("/api/generar-elemento");
  const elapsed = useElapsedSeconds(elementGen.busy || ajusteBusy);

  const applySkill = (skill: Skill) => {
    setBrief(skill.brief);
    setHiddenInstructions(skill.hiddenInstructions ?? "");
    setActiveSkillId(skill.id);
  };

  const canGenerate = !elementGen.busy && !ajusteBusy && (iaStatus?.keyReady ?? true);

  const handleGenerate = async () => {
    const fullBrief = buildFullBrief({ brief, tipo, estilo, projectContextStr, hiddenInstructions });
    if (!fullBrief.replace(/\[.*?\]/g, "").trim()) {
      elementGen.reset();
      return;
    }
    const referencias = await uploadRefs(refs, 1);
    const newElements = await elementGen.generate(
      { brief: fullBrief, count: 1, referencias: referencias.length ? referencias : undefined, formato: renderSize },
      parseElements,
    );
    if (newElements) { setAjuste(""); setAjusteError(""); }
  };

  const handleAjustar = async () => {
    if (!ajuste.trim() || !elementGen.result?.[0]) return;
    setAjusteBusy(true);
    setAjusteError("");
    try {
      const el = elementGen.result[0];
      const res = await fetch("/api/refinar-elemento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          brief: ajuste.trim(),
          elemento: {
            id: el.id, name: el.name, icon: el.icon, clipType: el.clipType,
            props: el.props, transform: el.transform, durationSec: el.durationSec,
            description: el.description,
          },
        }),
      });
      const data = await res.json() as { error?: string; elemento?: ElementPack };
      if (!res.ok) throw new Error(data.error ?? "Error");
      if (!data.elemento) throw new Error("Sin resultado");
      const refined = elementPackToLegacy({ ...data.elemento, source: "user" });
      elementGen.setResult([{ ...refined, id: el.id, createdAt: el.createdAt }]);
      setAjuste("");
    } catch (e) {
      setAjusteError(formatAiError(e instanceof Error ? e.message : "Error"));
    } finally {
      setAjusteBusy(false);
    }
  };

  const el = elementGen.result?.[0];

  return (
    <div className="ia-crear-elemento-panel">
      {showSkillsModal && (
        <ManageSkillsModal
          userSkills={projectSkills}
          onSave={skills => onProjectSkillsChange?.(skills)}
          onClose={() => setShowSkillsModal(false)}
        />
      )}

      <IaTaskBanner task="elementos" />

      <div className="ia-field-block">
        <label className="ia-field-label">Tipo de elemento</label>
        <div className="ia-quick-presets">
          {TIPO_PRESETS.map(p => (
            <button
              key={p.tipo}
              type="button"
              className={`ia-quick-preset${tipo === p.tipo ? " active" : ""}`}
              disabled={elementGen.busy}
              onClick={() => setTipo(prev => prev === p.tipo ? "" : p.tipo)}
            >
              {p.icon} {p.label}
            </button>
          ))}
        </div>
      </div>

      <SkillsBar
        userSkills={projectSkills}
        activeSkillId={activeSkillId}
        onSelect={applySkill}
        onManage={() => setShowSkillsModal(true)}
      />

      <div className="ia-field-block">
        <label className="ia-field-label">Describe el elemento</label>
        <textarea
          className="ia-textarea"
          value={brief}
          onChange={e => { setBrief(e.target.value); setActiveSkillId(null); }}
          placeholder="Ej: Badge premium dorado con texto «NUEVO», esquinas redondeadas"
          rows={3}
          disabled={elementGen.busy}
        />
      </div>

      <div className="ia-field-block">
        <label className="ia-field-label">Estilo visual</label>
        <div className="ia-quick-presets">
          {ESTILO_CHIPS.map(s => (
            <button
              key={s}
              type="button"
              className={`ia-quick-preset${estilo === s ? " active" : ""}`}
              disabled={elementGen.busy}
              onClick={() => setEstilo(prev => prev === s ? "" : s)}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <ReferenciasUpload
        refs={refs}
        onChange={setRefs}
        max={1}
        accept="image/*"
        label="Referencia de estilo"
        hint="opcional — la IA analiza colores y tipografía"
        disabled={elementGen.busy}
      />

      <button
        type="button"
        className="btn-ia"
        onClick={() => void handleGenerate()}
        disabled={!canGenerate}
        title={!iaStatus?.keyReady ? "Configura la API key en Ajustes → IA" : undefined}
      >
        {elementGen.busy
          ? <><span className="spin">⟳</span> Generando…{formatElapsed(elapsed)}</>
          : "✨ Generar elemento"}
      </button>

      {elementGen.error && <div className="ia-error">{elementGen.error}</div>}

      {(elementGen.result || elementGen.busy) && (
        <IaResultModal
          title={elementGen.busy ? `Generando elemento…${formatElapsed(elapsed)}` : `${el?.icon ?? "🧩"} ${el?.name ?? "Elemento generado"}`}
          subtitle={el ? `Tipo: ${el.clipType} · ${el.durationSec}s` : undefined}
          busy={elementGen.busy}
          onClose={() => { elementGen.reset(); setAjuste(""); setAjusteError(""); }}
          onApply={() => {
            if (!el) return;
            onSave(el);
            elementGen.reset();
          }}
          onRegenerate={() => void handleGenerate()}
          applyLabel="💾 Guardar en biblioteca"
          refine={el ? {
            value: ajuste,
            onChange: setAjuste,
            onSubmit: () => void handleAjustar(),
            busy: ajusteBusy,
            error: ajusteError || undefined,
            placeholder: "Ej: Texto más grande, color de acento de la marca, estilo neón…",
          } : undefined}
          extraFooter={el && onAddToTimeline ? (
            <button type="button" className="toolbar-btn"
              onClick={() => { onAddToTimeline(el, currentFrame); elementGen.reset(); }}>
              + Timeline
            </button>
          ) : undefined}
        >
          {el && (
            <div className="ia-result-element-preview">
              <ClipLivePreview clip={customElementToClip(el)} fps={FPS} variant="ia-panel" />
            </div>
          )}
        </IaResultModal>
      )}
    </div>
  );
}
