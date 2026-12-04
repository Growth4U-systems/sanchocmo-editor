import { useEffect, useRef, useState } from "react";
import type { Clip } from "../../../compositions/DynamicSequence";
import { inspectTimeline, type QualityIssue } from "../../../registry/qualityChecks";
import { inspectCraft } from "../../../registry/craftRubric";
import { summarizeProposalOperations, type ProposalOperation } from "../../actions/editProposal";

/** Presupuesto de reparaciones automáticas por propuesta (T05: "dos fallos no producen llamadas ilimitadas"). */
export const MAX_QUALITY_REPAIRS = 2;

export function QualityReview({ clips, focusClipIds, operations, size = { width: 1920, height: 1080 }, repairsUsed = 0, onRepair, scope }: {
  clips: Clip[];
  /** Ids de los clips que la propuesta creó/tocó — prioriza esos frames sobre inicio/medio/final de toda la escena. */
  focusClipIds?: string[];
  /** Operaciones de la propuesta — si se pasa, se muestra un resumen "qué hizo la IA" (T05). */
  operations?: ProposalOperation[];
  size?: { width: number; height: number };
  /** Reparaciones ya consumidas para esta cadena de propuestas; el padre lleva la cuenta entre remontajes. */
  repairsUsed?: number;
  onRepair: (instruction: string) => void;
  /** proyecto/escena — el candado de "Ya se está comprobando otro render" se encola por scope, no global (T05). */
  scope?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [vision, setVision] = useState(false);
  const [result, setResult] = useState<{ frames: { frame: number; image: string }[]; assessment?: string; issues: QualityIssue[] } | null>(null);
  const [error, setError] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  // Oficio: solo lo que provoca la propuesta (sus clips) o afecta a la escena entera.
  const craft = inspectCraft(clips, size).filter(i => !focusClipIds?.length || i.clipId === "escena" || focusClipIds.includes(i.clipId));
  const structuralIssues = [...(result?.issues ?? inspectTimeline(clips)), ...craft];
  const blocking = structuralIssues.filter(i => i.level === "error");
  const warnings = structuralIssues.filter(i => i.level === "warning");
  const review = async () => {
    const controller = new AbortController(); request.current = controller;
    setBusy(true); setError(""); setResult(null);
    try {
      const res = await fetch("/api/ai/review-render", { method: "POST", signal: controller.signal,
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clips, focusClipIds, scope, ...size, vision }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "No se pudo revisar el render.");
      setResult(data);
    } catch (e) { setError(controller.signal.aborted ? "Revisión cancelada." : (e as Error).message); }
    finally { setBusy(false); }
  };
  const repairsLeft = Math.max(0, MAX_QUALITY_REPAIRS - repairsUsed);
  const hasFindings = blocking.length > 0 || warnings.length > 0 || !!result?.assessment;
  const canRepair = hasFindings && repairsLeft > 0;
  const summary = operations?.length ? summarizeProposalOperations(operations) : null;
  return <details className="inspector-details"><summary>Comprobar calidad</summary>
    {summary && (
      <p className="ia-hint">
        {summary.added > 0 && `${summary.added} añadido${summary.added === 1 ? "" : "s"}`}
        {summary.modified > 0 && `${summary.added > 0 ? " · " : ""}${summary.modified} modificado${summary.modified === 1 ? "" : "s"}`}
        {summary.removed > 0 && `${summary.added > 0 || summary.modified > 0 ? " · " : ""}${summary.removed} eliminado${summary.removed === 1 ? "" : "s"}`}
        {" — "}
        {Object.entries(summary.byType).map(([type, n]) => `${n} ${type}`).join(", ")}
      </p>
    )}
    {!result && !error && <p className="ia-hint">Comprobación estructural (sin verificación visual todavía) — renderiza muestras para revisar el resultado real.</p>}
    {blocking.length > 0 && <p className="ia-error">{blocking.map(i => `⛔ ${i.clipId}: ${i.message}`).join(" · ")}</p>}
    {warnings.map((issue, i) => <p className="ia-hint" key={i}>⚠ {issue.clipId}: {issue.message}</p>)}
    {!result && !error && structuralIssues.length === 0 && <p className="ia-hint">Sin problemas estructurales detectados.</p>}
    <label><input type="checkbox" checked={vision} onChange={e => setVision(e.target.checked)} disabled={busy} /> Añadir valoración visual con IA (requiere Visión y consume una solicitud)</label>
    <button type="button" className="toolbar-btn" disabled={busy} onClick={() => void review()}>
      Renderizar muestras{focusClipIds?.length ? " del cambio" : ""}
    </button>
    {busy && <button type="button" className="toolbar-btn" onClick={() => request.current?.abort()}>Cancelar revisión</button>}
    {error && <p className="ia-error">⚠ No se pudo comprobar visualmente ({error}). No se asume que el resultado esté bien — vuelve a intentarlo o aplica revisando manualmente.</p>}
    {result?.frames.map(f => <figure key={f.frame} style={{ margin: "8px 0" }}><img src={f.image} alt={`Muestra del resultado a ${(f.frame / 30).toFixed(1)} segundos`} style={{ width: "100%" }} /><figcaption>{(f.frame / 30).toFixed(1)} s</figcaption></figure>)}
    {result?.assessment && <p className="ia-hint">👁 Opinión visual de la IA — orientativa, no sustituye las comprobaciones estructurales de arriba: {result.assessment}</p>}
    {canRepair && (
      <button type="button" className="toolbar-btn" disabled={busy}
        onClick={() => onRepair(`Corrige solo los problemas de esta propuesta y conserva el resto del contenido. Hallazgos: ${JSON.stringify(structuralIssues)}. Valoración visual orientativa: ${result?.assessment ?? "no realizada"}.`)}>
        Preparar corrección ({repairsLeft} {repairsLeft === 1 ? "disponible" : "disponibles"})
      </button>
    )}
    {hasFindings && repairsLeft <= 0 && <p className="ia-hint">Se alcanzó el límite de correcciones automáticas para esta propuesta ({MAX_QUALITY_REPAIRS}). Ajusta manualmente o pide un cambio nuevo.</p>}
  </details>;
}
