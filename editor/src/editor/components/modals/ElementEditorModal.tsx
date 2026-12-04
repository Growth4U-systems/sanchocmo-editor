import { useEffect, useMemo, useState } from "react";
import type { ClipTransform } from "../../../compositions/DynamicSequence";
import type { CustomElement } from "../../customElements";
import { CLIP_META } from "../../../registry/clipMeta";
import {
  TRANSFORM_TYPES,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSFORMS,
  getClipTransform,
} from "../../../registry";
import { FPS } from "../../utils/constants";
import { customElementToClip } from "../../utils/proposedBlocks";
import { ClipLivePreview } from "../../DesignEditor";
import { ElementRefineWithIa } from "../ia/ElementRefineWithIa";
import { UnifiedElementEditor } from "../UnifiedElementEditor";

const ELEMENT_ICONS = [
  "✦", "✍️", "💬", "👤", "📊", "⌨️", "🖼", "🎨", "✨", "©",
  "🎯", "🟣", "★", "💡", "🔥", "📌", "❝", "☑️", "🔢", "🏷️",
  "⏱", "📈", "⚖️", "💳",
];

type Props = {
  element: CustomElement;
  onSave: (el: CustomElement) => void;
  onClose: () => void;
};

export function ElementEditorModal({ element, onSave, onClose }: Props) {
  const [draft, setDraft] = useState<CustomElement>(() => ({
    ...element,
    props: { ...element.props },
  }));
  const previewClip = useMemo(() => customElementToClip(draft), [draft]);
  const meta = CLIP_META[draft.clipType];

  const transform = getClipTransform(previewClip);
  const hasTransform = TRANSFORM_TYPES.includes(draft.clipType);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        if (draft.name.trim()) onSave(draft);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [draft, onSave, onClose]);

  if (!meta) {
    return (
      <div className="modal-overlay" onClick={onClose}>
        <div className="modal-panel" onClick={e => e.stopPropagation()}>
          <p>Tipo de elemento no soportado: {draft.clipType}</p>
          <button type="button" className="tpl-btn" onClick={onClose}>Cerrar</button>
        </div>
      </div>
    );
  }

  const setProp = (k: string, v: unknown) => {
    setDraft(d => ({ ...d, props: { ...d.props, [k]: v } }));
  };

  const setProps = (patch: Record<string, unknown>) => {
    setDraft(d => ({ ...d, props: { ...d.props, ...patch } }));
  };

  const setTransform = (patch: Partial<ClipTransform>) => {
    const current = transform ?? DEFAULT_TRANSFORMS[draft.clipType] ?? DEFAULT_TRANSFORM;
    setDraft(d => ({ ...d, transform: { ...current, ...patch } }));
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel element-editor-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Editar · {draft.name || meta.label}</h3>
          <button type="button" className="tpl-btn" onClick={onClose}>✕</button>
        </div>

        <div className="element-editor-layout">
          <ClipLivePreview clip={previewClip} fps={FPS} variant="editor" />

          <div className="element-editor-fields">
            <div className="field-row">
              <div className="field" style={{ flex: 2 }}>
                <label>Nombre</label>
                <input type="text" value={draft.name}
                  onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} />
              </div>
              <div className="field" style={{ flex: 1 }}>
                <label>Duración (seg)</label>
                <input
                  type="number" min={0.5} step={0.5}
                  value={draft.durationSec}
                  onChange={e => setDraft(d => ({
                    ...d,
                    durationSec: Math.max(0.5, +e.target.value),
                  }))}
                />
              </div>
            </div>
            <div className="field">
              <label>Icono</label>
              <div className="icon-picker">
                {ELEMENT_ICONS.map(i => (
                  <button
                    key={i}
                    type="button"
                    className={`icon-picker-btn ${draft.icon === i ? "active" : ""}`}
                    onClick={() => setDraft(d => ({ ...d, icon: i }))}
                  >
                    {i}
                  </button>
                ))}
              </div>
            </div>

            <ElementRefineWithIa
              element={draft}
              onRefined={setDraft}
            />

            <UnifiedElementEditor
              clip={previewClip}
              meta={meta}
              transform={transform}
              hasTransform={hasTransform}
              defaultTransform={DEFAULT_TRANSFORMS[draft.clipType] ?? DEFAULT_TRANSFORM}
              onChangeProp={setProp}
              onChangeProps={setProps}
              onChangeTransform={setTransform}
              onResetTransform={() => setTransform(DEFAULT_TRANSFORMS[draft.clipType] ?? DEFAULT_TRANSFORM)}
              onApplyDesignCode={(p, t) => {
                setDraft(d => ({
                  ...d,
                  props: p,
                  ...(hasTransform && t ? { transform: t } : {}),
                }));
              }}
            />
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn-export" disabled={!draft.name.trim()}
            onClick={() => onSave(draft)}>
            Guardar cambios
          </button>
          <button type="button" className="tpl-btn" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
