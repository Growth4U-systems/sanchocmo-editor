import { useId, useRef } from "react";
import { segmentProgress, type LayerEase } from "../../compositions/motionLayers";

const SIZE = 132;
const PAD = 12;
/** El eje vertical muestra de −0,5 a 1,5 para que quepan la anticipación y el rebote. */
const Y_MIN = -0.5;
const Y_MAX = 1.5;
const toX = (x: number) => PAD + x * (SIZE - PAD * 2);
const toY = (y: number) => PAD + ((Y_MAX - y) / (Y_MAX - Y_MIN)) * (SIZE - PAD * 2);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round = (v: number) => Math.round(v * 100) / 100;

const DEFAULT_BEZIER: [number, number, number, number] = [0.16, 1, 0.3, 1];
const DEFAULT_SPRING = { damping: 20, stiffness: 200 };

/**
 * Editor de la curva de un tramo entre dos keyframes: bezier libre (dos
 * tiradores) o muelle (amortiguación y rigidez), con la curva dibujada.
 */
export function EaseEditor({ ease, onChange, disabled }: {
  ease: LayerEase | undefined;
  onChange: (ease: LayerEase) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const isSpring = typeof ease === "object" && "spring" in ease;
  const bezier = typeof ease === "object" && "bezier" in ease ? ease.bezier : null;
  const spring = isSpring ? ease.spring : null;

  // La curva real, muestreada con el mismo cálculo que usa el render.
  const points = Array.from({ length: 61 }, (_, f) => `${toX(f / 60).toFixed(1)},${toY(clamp(segmentProgress(ease, f, 0, 60, 30), Y_MIN, Y_MAX)).toFixed(1)}`).join(" ");

  const dragHandle = (index: 0 | 1) => (e: React.PointerEvent<SVGCircleElement>) => {
    if (disabled || !bezier) return;
    e.preventDefault();
    const start = bezier;
    const move = (me: PointerEvent) => {
      const box = svg.current?.getBoundingClientRect();
      if (!box) return;
      const x = clamp(((me.clientX - box.left) / box.width * SIZE - PAD) / (SIZE - PAD * 2), 0, 1);
      const y = clamp(Y_MAX - ((me.clientY - box.top) / box.height * SIZE - PAD) / (SIZE - PAD * 2) * (Y_MAX - Y_MIN), Y_MIN, Y_MAX);
      const next = [...start] as [number, number, number, number];
      next[index * 2] = round(x);
      next[index * 2 + 1] = round(y);
      onChange({ bezier: next });
    };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  return (
    <div className="ease-editor">
      <div className="ease-editor-tabs" role="group" aria-label="Tipo de curva">
        <button type="button" className={`tpl-btn${bezier ? " primary" : ""}`} aria-pressed={!!bezier} disabled={disabled} onClick={() => onChange({ bezier: bezier ?? DEFAULT_BEZIER })}>Curva</button>
        <button type="button" className={`tpl-btn${spring ? " primary" : ""}`} aria-pressed={!!spring} disabled={disabled} onClick={() => onChange({ spring: spring ?? DEFAULT_SPRING })}>Muelle</button>
      </div>
      <svg ref={svg} viewBox={`0 0 ${SIZE} ${SIZE}`} className="ease-editor-plot" role="img" aria-label="Forma de la curva: tiempo en horizontal, avance en vertical">
        <line x1={toX(0)} y1={toY(0)} x2={toX(1)} y2={toY(0)} className="ease-editor-axis" />
        <line x1={toX(0)} y1={toY(1)} x2={toX(1)} y2={toY(1)} className="ease-editor-axis" />
        {bezier && (
          <>
            <line x1={toX(0)} y1={toY(0)} x2={toX(bezier[0])} y2={toY(bezier[1])} className="ease-editor-arm" />
            <line x1={toX(1)} y1={toY(1)} x2={toX(bezier[2])} y2={toY(bezier[3])} className="ease-editor-arm" />
          </>
        )}
        <polyline points={points} className="ease-editor-curve" />
        {bezier && (
          <>
            <circle cx={toX(bezier[0])} cy={toY(bezier[1])} r={5} className="ease-editor-handle" onPointerDown={dragHandle(0)} />
            <circle cx={toX(bezier[2])} cy={toY(bezier[3])} r={5} className="ease-editor-handle" onPointerDown={dragHandle(1)} />
          </>
        )}
      </svg>
      {bezier && (
        <div className="ease-editor-fields">
          {(["x1", "y1", "x2", "y2"] as const).map((name, i) => (
            <label key={name} htmlFor={`${id}-${name}`}>
              {name}
              <input id={`${id}-${name}`} type="number" step={0.05} min={i % 2 ? Y_MIN : 0} max={i % 2 ? Y_MAX : 1} disabled={disabled} value={bezier[i]}
                onChange={e => {
                  const next = [...bezier] as [number, number, number, number];
                  next[i] = clamp(+e.target.value || 0, i % 2 ? Y_MIN : 0, i % 2 ? Y_MAX : 1);
                  onChange({ bezier: next });
                }} />
            </label>
          ))}
        </div>
      )}
      {spring && (
        <div className="ease-editor-fields ease-editor-fields--spring">
          <label htmlFor={`${id}-damping`}>
            Amortiguación <output>{spring.damping}</output>
            <input id={`${id}-damping`} type="range" min={4} max={60} step={1} disabled={disabled} value={Math.min(60, spring.damping)}
              onChange={e => onChange({ spring: { ...spring, damping: +e.target.value } })} />
          </label>
          <label htmlFor={`${id}-stiffness`}>
            Rigidez <output>{spring.stiffness ?? 100}</output>
            <input id={`${id}-stiffness`} type="range" min={40} max={400} step={10} disabled={disabled} value={spring.stiffness ?? 100}
              onChange={e => onChange({ spring: { ...spring, stiffness: +e.target.value } })} />
          </label>
          <span className="field-hint">Menos amortiguación = más rebote. El muelle se asienta en el siguiente keyframe.</span>
        </div>
      )}
    </div>
  );
}
