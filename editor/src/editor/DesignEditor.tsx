import { useCallback, useEffect, useRef, useState } from "react";
import { ClipTransform, ClipType } from "../compositions/DynamicSequence";

export { ClipLivePreview } from "./ClipPreview";

export type FieldHint = { key: string; label: string; type?: string; hint?: string };

function formatJson(obj: unknown): string {
  return JSON.stringify(obj, null, 2);
}

export function PropsCodeEditor({
  props,
  transform,
  showTransform,
  fieldHints,
  onApply,
}: {
  props: Record<string, unknown>;
  transform?: ClipTransform | null;
  showTransform?: boolean;
  fieldHints?: FieldHint[];
  onApply: (next: { props: Record<string, unknown>; transform?: ClipTransform }) => void;
}) {
  const initialRef = useRef<string | null>(null);
  if (initialRef.current === null) {
    const o: Record<string, unknown> = { props };
    if (showTransform && transform) o.transform = transform;
    initialRef.current = formatJson(o);
  }
  const [code, setCode] = useState(initialRef.current);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const synced = showTransform && transform
      ? formatJson({ props, transform })
      : formatJson({ props });
    if (!dirty) setCode(synced);
  }, [props, transform, showTransform, dirty]);

  const tryParse = useCallback((text: string): boolean => {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setError("El JSON debe ser un objeto { props: {...} }");
        return false;
      }
      const nextProps = parsed.props;
      if (!nextProps || typeof nextProps !== "object" || Array.isArray(nextProps)) {
        setError('Falta la clave "props" con un objeto');
        return false;
      }
      let nextTransform: ClipTransform | undefined;
      if (showTransform && parsed.transform !== undefined) {
        const t = parsed.transform as ClipTransform;
        if (typeof t !== "object" || t === null) {
          setError('"transform" debe ser un objeto');
          return false;
        }
        nextTransform = t;
      }
      setError(null);
      onApply({ props: nextProps as Record<string, unknown>, transform: nextTransform });
      setDirty(false);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "JSON inválido");
      return false;
    }
  }, [onApply, showTransform]);

  const handleChange = (text: string) => {
    setCode(text);
    setDirty(true);
    setError(null);
  };

  return (
    <div className="props-code-editor">
      <p className="props-code-hint">
        Edición avanzada en JSON: <code>props</code> (textos, colores, tamaños…)
        {showTransform && <> y <code>transform</code> (posición %)</>}.
        Para diseño visual usa las pestañas <strong>Contenido</strong> y <strong>Estilos (HTML/CSS)</strong>.
        Pulsa <strong>Aplicar</strong> o Ctrl+Enter.
      </p>

      {fieldHints && fieldHints.length > 0 && (
        <details className="props-code-schema">
          <summary>Referencia de propiedades ({fieldHints.length})</summary>
          <ul className="props-code-schema-list">
            {fieldHints.map(h => (
              <li key={h.key}>
                <code>{h.key}</code>
                <span>{h.label}</span>
                {h.hint && <em>{h.hint}</em>}
              </li>
            ))}
          </ul>
        </details>
      )}

      <textarea
        className={`props-code-textarea ${error ? "has-error" : ""}`}
        value={code}
        spellCheck={false}
        onChange={e => handleChange(e.target.value)}
        onKeyDown={e => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            tryParse(code);
          }
          if (e.key === "Tab") {
            e.preventDefault();
            const ta = e.currentTarget;
            const start = ta.selectionStart;
            const end = ta.selectionEnd;
            const next = `${code.slice(0, start)}  ${code.slice(end)}`;
            setCode(next);
            setDirty(true);
            requestAnimationFrame(() => {
              ta.selectionStart = ta.selectionEnd = start + 2;
            });
          }
        }}
      />

      {error && <div className="props-code-error">{error}</div>}

      <div className="props-code-actions">
        <button type="button" className="btn-export" onClick={() => tryParse(code)}>
          Aplicar
        </button>
        <button
          type="button"
          className="tpl-btn"
          onClick={() => {
            try {
              setCode(formatJson(JSON.parse(code)));
              setError(null);
            } catch {
              setError("No se puede formatear: JSON inválido");
            }
          }}
        >
          Formatear
        </button>
        <button
          type="button"
          className="tpl-btn"
          onClick={() => {
            setCode(initialRef.current ?? "");
            setDirty(false);
            setError(null);
          }}
        >
          Deshacer
        </button>
      </div>
    </div>
  );
}

export function TransformEditor({
  transform,
  clipType,
  onChange,
  onReset,
}: {
  transform: ClipTransform;
  clipType: ClipType;
  onChange: (patch: Partial<ClipTransform>) => void;
  onReset: () => void;
}) {
  return (
    <details className="r-section inspector-details" open>
      <summary>Posición y tamaño (%)</summary>
      <div className="field-row">
        <div className="field">
          <label>Opacidad</label>
          <input
            type="range" min={0} max={100}
            value={Math.round(transform.opacity * 100)}
            onChange={e => onChange({ opacity: +e.target.value / 100 })}
          />
        </div>
        <div className="field">
          <label>Rotación °</label>
          <input
            type="number" min={-180} max={180}
            value={Math.round(transform.rotation)}
            onChange={e => onChange({ rotation: +e.target.value })}
          />
        </div>
      </div>
      <div className="inspector-transform-btns">
        <button type="button" className="tpl-btn" onClick={() => onChange({ x: 50, y: 50 })}>Centrar</button>
        <button type="button" className="tpl-btn" onClick={onReset}>Reset</button>
      </div>
      <div className="field-row">
        <div className="field"><label>X</label><input type="number" min={0} max={100} value={Math.round(transform.x)} onChange={e => onChange({ x: +e.target.value })} /></div>
        <div className="field"><label>Y</label><input type="number" min={0} max={100} value={Math.round(transform.y)} onChange={e => onChange({ y: +e.target.value })} /></div>
      </div>
      <div className="field-row">
        <div className="field"><label>Ancho</label><input type="number" min={5} max={100} value={Math.round(transform.w)} onChange={e => onChange({ w: +e.target.value })} /></div>
        <div className="field"><label>Alto</label><input type="number" min={5} max={100} value={Math.round(transform.h)} onChange={e => onChange({ h: +e.target.value })} /></div>
      </div>
      <p className="field-hint">Tipo: {clipType} · Arrastra en el preview para mover</p>
    </details>
  );
}
