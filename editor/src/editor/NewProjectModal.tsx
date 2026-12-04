import { useEffect, useState } from "react";
import { NewProjectTemplate } from "./ProjectHome";

const TEMPLATE_LABELS: Record<NewProjectTemplate, string> = {
  promo: "Promo de producto",
  leccion: "Lección de curso",
  pildora: "Píldora formativa",
  testimonio: "Testimonio",
  blank: "Proyecto en blanco",
};

export function NewProjectModal({
  template,
  workspaceDir,
  onConfirm,
  onCancel,
}: {
  template: NewProjectTemplate;
  workspaceDir: string;
  onConfirm: (name: string, folderPath?: string) => void;
  onCancel: () => void;
}) {
  const defaultName = template === "blank" ? "Proyecto sin título" : TEMPLATE_LABELS[template];
  const [name, setName] = useState(defaultName);
  const [folderPath, setFolderPath] = useState<string | undefined>();
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    setName(defaultName);
    setFolderPath(undefined);
  }, [defaultName, template]);

  const pickProjectFolder = async () => {
    setPicking(true);
    try {
      const res = await fetch("/api/workspace/pick-project", { method: "POST" });
      const data = await res.json() as { path?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "No se seleccionó carpeta");
      if (data.path) setFolderPath(data.path);
    } catch {
      /* usuario canceló */
    } finally {
      setPicking(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div className="modal-card new-project-modal" onClick={e => e.stopPropagation()}>
        <h2>Nuevo proyecto</h2>
        <p className="modal-desc">
          Plantilla: <strong>{TEMPLATE_LABELS[template]}</strong>
        </p>

        <label className="modal-field">
          <span>Nombre del proyecto</span>
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            autoFocus
          />
        </label>

        <div className="workspace-path-box">
          <span className="workspace-path-label">
            {folderPath ? "Carpeta seleccionada" : "Se creará en"}
          </span>
          <code className="workspace-path-value">
            {folderPath ?? `${workspaceDir}/projects/{nombre}`}
          </code>
        </div>

        <div className="workspace-actions">
          <button type="button" className="home-btn-ghost" disabled={picking} onClick={() => void pickProjectFolder()}>
            {picking ? "Abriendo…" : "Elegir otra carpeta…"}
          </button>
          {folderPath && (
            <button type="button" className="home-btn-ghost" onClick={() => setFolderPath(undefined)}>
              Usar carpeta por defecto
            </button>
          )}
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="btn-primary"
            disabled={!name.trim()}
            onClick={() => onConfirm(name.trim(), folderPath)}
          >
            Crear y abrir
          </button>
          <button type="button" className="tpl-btn" onClick={onCancel}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
