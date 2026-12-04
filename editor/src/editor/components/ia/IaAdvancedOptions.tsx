import { useState } from "react";
import type { Skill } from "../../../registry/skills";
import { getAllSkills } from "../../../registry/skills";
import type { AiTaskId } from "./iaTasks";
import { IaTaskBanner } from "./IaTaskBanner";
import { SkillsBar } from "./SkillsBar";

type Props = {
  task: AiTaskId;
  userSkills: Skill[];
  activeSkillId?: string | null;
  onSelectSkill: (skill: Skill) => void;
  onManageSkills: () => void;
};

/**
 * Agrupa el selector de modelo por función (`IaTaskBanner`) y las recetas
 * (`SkillsBar`) — antes siempre visibles encima del chat/formulario en las 3
 * pestañas de IA (Chat/Montar proyecto/Añadir a la escena), la mayor parte de
 * lo que el usuario veía antes de poder escribir su petición (reportado
 * directamente: "el apartado de IA es bastante lioso"). Colapsado por
 * defecto — sigue el mismo patrón ya usado en "Contexto del proyecto" y
 * "Director IA" — salvo que ya haya una receta activa, igual que "Director
 * IA" se abre solo si ya hay sugerencias pendientes.
 */
export function IaAdvancedOptions({ task, userSkills, activeSkillId, onSelectSkill, onManageSkills }: Props) {
  const [open, setOpen] = useState(!!activeSkillId);
  const activeSkill = activeSkillId ? getAllSkills(userSkills).find(s => s.id === activeSkillId) : null;

  return (
    <div className="ia-advanced">
      <button
        type="button" className="ia-advanced-head"
        onClick={() => setOpen(o => !o)}
        title="Modelo de IA para esta función y recetas (instrucciones reutilizables)"
      >
        <span>⚙ Más opciones{activeSkill ? ` · ${activeSkill.icon} ${activeSkill.name}` : ""}</span>
        <span className="ia-context-caret">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="ia-advanced-body">
          <IaTaskBanner task={task} />
          <SkillsBar userSkills={userSkills} activeSkillId={activeSkillId} onSelect={onSelectSkill} onManage={onManageSkills} />
        </div>
      )}
    </div>
  );
}
