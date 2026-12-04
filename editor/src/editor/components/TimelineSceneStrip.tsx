import { useCallback, useState } from "react";
import type { ProjectScene } from "../utils/scenes";
import { calcTotal, FPS } from "../utils/constants";

type Props = {
  scenes: ProjectScene[];
  activeSceneId: string;
  onSwitch: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onDuplicate: (id: string) => void;
};

export function TimelineSceneStrip({
  scenes, activeSceneId, onSwitch, onAdd, onRename, onDelete, onDuplicate,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const beginEdit = useCallback((scene: ProjectScene) => {
    setEditingId(scene.id);
    setEditValue(scene.name);
  }, []);

  const commitEdit = useCallback(() => {
    if (!editingId) return;
    const trimmed = editValue.trim();
    if (trimmed) onRename(editingId, trimmed);
    setEditingId(null);
  }, [editingId, editValue, onRename]);

  if (scenes.length === 0) return null;

  return (
    <div className="tl-scenes-row">
      <div className="tl-scenes-corner" title="Escenas del proyecto" />
      <div className="tl-scenes-bar">
        {scenes.map(scene => {
          const active = scene.id === activeSceneId;
          const durSec = Math.round(calcTotal(scene.clips) / FPS * 10) / 10;
          const title = `${scene.name}${durSec > 0 ? ` · ${durSec}s` : ""}${scenes.length > 1 ? " · Doble clic renombrar" : ""}`;

          if (editingId === scene.id) {
            return (
              <input
                key={scene.id}
                className="tl-scene-edit"
                value={editValue}
                autoFocus
                onChange={e => setEditValue(e.target.value)}
                onBlur={commitEdit}
                onKeyDown={e => {
                  if (e.key === "Enter") commitEdit();
                  if (e.key === "Escape") setEditingId(null);
                }}
                onClick={e => e.stopPropagation()}
              />
            );
          }

          return (
            <button
              key={scene.id}
              type="button"
              className={`tl-scene-pill${active ? " active" : ""}`}
              title={title}
              onClick={() => onSwitch(scene.id)}
              onDoubleClick={e => { e.preventDefault(); beginEdit(scene); }}
              onContextMenu={e => {
                if (scenes.length <= 1) return;
                e.preventDefault();
                if (window.confirm(`¿Eliminar escena «${scene.name}»?`)) onDelete(scene.id);
              }}
            >
              <span className="tl-scene-pill-label">{scene.name}</span>
              {active && (
                <span
                  className="tl-scene-pill-duplicate"
                  title="Duplicar escena"
                  onClick={e => { e.stopPropagation(); onDuplicate(scene.id); }}
                >
                  ⧉
                </span>
              )}
              {active && scenes.length > 1 && (
                <span
                  className="tl-scene-pill-close"
                  title="Eliminar escena"
                  onClick={e => {
                    e.stopPropagation();
                    if (window.confirm(`¿Eliminar escena «${scene.name}»?`)) onDelete(scene.id);
                  }}
                >
                  ×
                </span>
              )}
            </button>
          );
        })}
        <button type="button" className="tl-scene-add" title="Nueva escena" onClick={onAdd}>+</button>
      </div>
    </div>
  );
}
