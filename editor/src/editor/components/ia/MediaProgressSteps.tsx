const STEPS = [
  { id: "prep", label: "Preparar", match: ["uploading"] },
  { id: "gen", label: "Generar", match: ["queued", "generating", "in_progress"] },
  { id: "save", label: "Guardar", match: ["downloading", "done"] },
] as const;

type Props = {
  status: string;
  pct: number;
  statusLabel: string;
};

function stepState(stepIndex: number, status: string, pct: number): "done" | "active" | "pending" {
  const step = STEPS[stepIndex]!;
  if (step.match.includes(status as never)) return "active";
  const activeIdx = STEPS.findIndex(s => s.match.includes(status as never));
  if (activeIdx < 0) return stepIndex === 0 && pct > 0 ? "active" : "pending";
  if (stepIndex < activeIdx) return "done";
  if (status === "done" && stepIndex <= STEPS.length - 1) return "done";
  return "pending";
}

export function MediaProgressSteps({ status, pct, statusLabel }: Props) {
  return (
    <div className="ia-media-progress-card">
      <div className="ia-media-progress-steps" aria-label="Progreso de generación">
        {STEPS.map((step, i) => {
          const state = stepState(i, status, pct);
          return (
            <div key={step.id} className={`ia-media-progress-step ia-media-progress-step--${state}`}>
              <div className="ia-media-progress-step-dot">
                {state === "done" ? "✓" : i + 1}
              </div>
              <span className="ia-media-progress-step-label">{step.label}</span>
              {i < STEPS.length - 1 && <div className="ia-media-progress-step-line" aria-hidden />}
            </div>
          );
        })}
      </div>
      <div className="ia-media-progress-top">
        <span className="ia-media-progress-label">{statusLabel}</span>
        <span className="ia-media-progress-pct">{pct}%</span>
      </div>
      <div className="ia-media-progress-bar">
        <div className="ia-media-progress-fill" style={{ width: `${Math.max(pct, 4)}%` }} />
      </div>
    </div>
  );
}
