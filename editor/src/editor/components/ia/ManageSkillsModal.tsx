import { useRef, useState } from "react";
import type { Skill } from "../../../registry/skills";
import { SYSTEM_SKILLS, newSkillId, exportSkillsPayload, parseSkillsImport, mergeSkills } from "../../../registry/skills";

type Props = {
  userSkills: Skill[];
  onSave: (skills: Skill[]) => void;
  onClose: () => void;
};

export function ManageSkillsModal({ userSkills, onSave, onClose }: Props) {
  const [skills, setSkills] = useState<Skill[]>(userSkills);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [icon, setIcon] = useState("⚡");
  const [name, setName] = useState("");
  const [brief, setBrief] = useState("");
  const [hidden, setHidden] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setEditingId(null);
    setIcon("⚡"); setName(""); setBrief(""); setHidden("");
  };

  const startEdit = (skill: Skill) => {
    setEditingId(skill.id);
    setIcon(skill.icon);
    setName(skill.name);
    setBrief(skill.brief);
    setHidden(skill.hiddenInstructions ?? "");
  };

  const exportSkills = () => {
    const blob = new Blob([exportSkillsPayload(skills)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `aieditor-recetas-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importSkills = async (file: File) => {
    setImportError(null);
    try {
      const imported = parseSkillsImport(await file.text());
      const next = mergeSkills(skills, imported);
      setSkills(next);
      onSave(next);
    } catch (e) {
      setImportError(e instanceof Error ? e.message : "Error al importar");
    }
  };

  const submit = () => {
    if (!name.trim() || !brief.trim()) return;
    const patch = {
      icon: icon.trim() || "⚡",
      name: name.trim(),
      brief: brief.trim(),
      hiddenInstructions: hidden.trim() || undefined,
    };
    const next = editingId
      ? skills.map(s => (s.id === editingId ? { ...s, ...patch } : s))
      : [...skills, { id: newSkillId(), source: "user" as const, ...patch }];
    setSkills(next);
    resetForm();
    onSave(next);
  };

  const remove = (id: string) => {
    const next = skills.filter(s => s.id !== id);
    setSkills(next);
    if (editingId === id) resetForm();
    onSave(next);
  };

  return (
    <div className="skills-modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="skills-modal">
        <div className="skills-modal-header">
          <h3>Gestionar recetas</h3>
          <button type="button" className="skills-modal-close" onClick={onClose}>✕</button>
        </div>

        <div className="skills-modal-body">

          {/* Skills de sistema */}
          <div>
            <p className="skills-modal-section-title">Recetas del sistema</p>
            <div className="skills-modal-system-grid">
              {SYSTEM_SKILLS.map(s => (
                <div key={s.id} className="skills-modal-skill-row">
                  <span className="skills-modal-skill-icon">{s.icon}</span>
                  <div className="skills-modal-skill-info">
                    <div className="skills-modal-skill-name">{s.name}</div>
                    <div className="skills-modal-skill-desc">{s.description}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <hr className="skills-modal-divider" />

          {/* Skills de usuario */}
          <div>
            <div className="skills-modal-section-head">
              <p className="skills-modal-section-title">Tus recetas ({skills.length})</p>
              <div className="skills-modal-io">
                <button type="button" className="toolbar-btn" disabled={skills.length === 0} onClick={exportSkills}>
                  ↓ Exportar
                </button>
                <button type="button" className="toolbar-btn" onClick={() => importInputRef.current?.click()}>
                  ↑ Importar
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".json,application/json"
                  hidden
                  onChange={e => { const f = e.target.files?.[0]; if (f) void importSkills(f); e.target.value = ""; }}
                />
              </div>
            </div>
            {importError && <p className="ia-error">{importError}</p>}
            {skills.length === 0 && (
              <p className="skills-modal-empty">Aún no tienes recetas propias — crea una abajo o importa un archivo.</p>
            )}
            {skills.length > 0 && (
              <div className="skills-modal-user-list">
                {skills.map(s => (
                  <div key={s.id} className={`skills-modal-skill-row${editingId === s.id ? " editing" : ""}`}>
                    <span className="skills-modal-skill-icon">{s.icon}</span>
                    <div className="skills-modal-skill-info">
                      <div className="skills-modal-skill-name">{s.name}</div>
                      <div className="skills-modal-skill-desc">{s.brief}</div>
                    </div>
                    <div className="skills-modal-skill-actions">
                      <button type="button" className="skills-modal-skill-edit" title="Editar" onClick={() => startEdit(s)}>✎</button>
                      <button type="button" className="skills-modal-skill-del" title="Eliminar" onClick={() => remove(s.id)}>🗑</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Crear/editar skill */}
          <div>
            <div className="skills-modal-section-head">
              <p className="skills-modal-section-title">
                {editingId ? `Editando «${skills.find(s => s.id === editingId)?.name ?? ""}»` : "Nueva receta"}
              </p>
              {editingId && (
                <button type="button" className="skills-modal-cancel-edit" onClick={resetForm}>Cancelar edición</button>
              )}
            </div>
            <div className="skills-modal-form">
              <div className="skills-modal-form-row">
                <input
                  type="text"
                  className="ia-block-input skills-modal-icon-input"
                  value={icon}
                  onChange={e => setIcon(e.target.value)}
                  placeholder="⚡"
                  maxLength={4}
                />
                <input
                  type="text"
                  className="ia-block-input"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Nombre de la receta"
                  maxLength={40}
                />
              </div>
              <textarea
                className="ia-textarea"
                value={brief}
                onChange={e => setBrief(e.target.value)}
                placeholder="Instrucción que se precargará al activar esta receta…"
                rows={3}
              />
              <textarea
                className="ia-textarea"
                value={hidden}
                onChange={e => setHidden(e.target.value)}
                placeholder="Instrucciones adicionales para la IA (opcionales) — no se muestran en el resultado pero se envían con cada petición"
                rows={2}
              />
            </div>
          </div>
        </div>

        <div className="skills-modal-footer">
          <button
            type="button"
            className="skills-modal-submit"
            onClick={submit}
            disabled={!name.trim() || !brief.trim()}
          >
            {editingId ? "✓ Guardar cambios" : "+ Añadir receta"}
          </button>
        </div>
      </div>
    </div>
  );
}
