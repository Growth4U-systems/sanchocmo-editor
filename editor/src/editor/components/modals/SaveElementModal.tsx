import { useEffect, useState } from "react";
import type { Clip } from "../../../compositions/DynamicSequence";
import type { CustomElement } from "../../customElements";
import { CLIP_META } from "../../../registry/clipMeta";
import { FPS } from "../../utils/constants";

const ELEMENT_ICONS = [
  "✦", "✍️", "💬", "👤", "📊", "⌨️", "🖼", "🎨", "✨", "©",
  "🎯", "🟣", "★", "💡", "🔥", "📌", "❝", "☑️", "🔢", "🏷️",
  "⏱", "📈", "⚖️", "💳",
];

type Props = {
  clip: Clip;
  defaultName: string;
  defaultIcon: string;
  existingElements: CustomElement[];
  onSave: (name: string, icon: string, updateId?: string) => void;
  onClose: () => void;
};

export function SaveElementModal({
  clip, defaultName, defaultIcon, existingElements, onSave, onClose,
}: Props) {
  const compatible = existingElements.filter(e => e.clipType === clip.type);
  const [mode, setMode] = useState<"new" | "update">(compatible.length ? "new" : "new");
  const [updateId, setUpdateId] = useState(compatible[0]?.id ?? "");
  const [name, setName] = useState(defaultName);
  const [icon, setIcon] = useState(defaultIcon);
  const meta = CLIP_META[clip.type];

  useEffect(() => {
    if (mode === "update" && updateId) {
      const el = compatible.find(e => e.id === updateId);
      if (el) {
        setName(el.name);
        setIcon(el.icon);
      }
    } else if (mode === "new") {
      setName(defaultName);
      setIcon(defaultIcon);
    }
  }, [mode, updateId, compatible, defaultName, defaultIcon]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Enter" && name.trim()) {
        onSave(name.trim(), icon, mode === "update" ? updateId : undefined);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [name, icon, mode, updateId, onSave, onClose]);

  if (!meta) return null;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel save-element-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>★ Guardar en Mis elementos</h3>
          <button type="button" className="tpl-btn" onClick={onClose}>✕</button>
        </div>
        <p className="save-element-preview">
          <span className="save-element-preview-icon">{icon}</span>
          <span>
            <strong>{meta.label}</strong>
            <span className="save-element-preview-meta">
              {(clip.durationFrames / FPS).toFixed(1)}s · se guardará texto, estilo y posición
            </span>
          </span>
        </p>
        {compatible.length > 0 && (
          <div className="save-element-mode">
            <label className={`save-element-mode-opt ${mode === "new" ? "active" : ""}`}>
              <input type="radio" name="save-mode" checked={mode === "new"} onChange={() => setMode("new")} />
              Nuevo preset
            </label>
            <label className={`save-element-mode-opt ${mode === "update" ? "active" : ""}`}>
              <input type="radio" name="save-mode" checked={mode === "update"} onChange={() => setMode("update")} />
              Actualizar existente
            </label>
          </div>
        )}
        {mode === "update" && compatible.length > 0 && (
          <div className="field">
            <label>Preset a actualizar</label>
            <select value={updateId} onChange={e => setUpdateId(e.target.value)}>
              {compatible.map(el => (
                <option key={el.id} value={el.id}>{el.icon} {el.name}</option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label>Nombre</label>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Ej: Cita destacada lima"
          />
        </div>
        <div className="field">
          <label>Icono</label>
          <div className="icon-picker">
            {ELEMENT_ICONS.map(i => (
              <button
                key={i}
                type="button"
                className={`icon-picker-btn ${icon === i ? "active" : ""}`}
                onClick={() => setIcon(i)}
              >
                {i}
              </button>
            ))}
          </div>
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="btn-export"
            disabled={!name.trim() || (mode === "update" && !updateId)}
            onClick={() => onSave(name.trim(), icon, mode === "update" ? updateId : undefined)}
          >
            {mode === "update" ? "Actualizar preset" : "Guardar elemento"}
          </button>
          <button type="button" className="tpl-btn" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
