import { useMemo } from "react";
import type { Clip } from "../../compositions/DynamicSequence";
import { inspectCraft } from "../../registry/craftRubric";
import { inspectTimeline } from "../../registry/qualityChecks";

/**
 * Revisión de oficio de la escena, sin IA ni tokens: se recalcula sola al editar.
 * Cada aviso lleva al clip que lo provoca.
 */
export function CraftReview({ clips, size, onFocusClip }: {
  clips: Clip[];
  size: { width: number; height: number };
  onFocusClip?: (clipId: string) => void;
}) {
  const issues = useMemo(() => {
    const ids = new Set(clips.map(c => c.id));
    return [...inspectTimeline(clips), ...inspectCraft(clips, size)].map(i => ({ ...i, clickable: ids.has(i.clipId) }));
  }, [clips, size]);
  const errors = issues.filter(i => i.level === "error").length;

  return (
    <section className="craft-review" aria-label="Revisión de oficio">
      <p className="craft-review-summary">
        {issues.length === 0
          ? "Sin avisos: ritmo, entradas, salidas, curvas y textos pasan la revisión."
          : `${issues.length} aviso${issues.length === 1 ? "" : "s"}${errors ? ` · ${errors} impide${errors === 1 ? "" : "n"} exportar` : ""}. Orientan, no obligan.`}
      </p>
      {issues.length > 0 && (
        <ul className="craft-review-list">
          {issues.map((issue, i) => (
            <li key={i} className={issue.level === "error" ? "is-error" : undefined}>
              {issue.clickable && onFocusClip
                ? <button type="button" onClick={() => onFocusClip(issue.clipId)} title="Ir al clip">{issue.message}</button>
                : <span>{issue.message}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
