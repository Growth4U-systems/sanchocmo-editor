import type { Skill } from "../../../registry/skills";
import { getAllSkills } from "../../../registry/skills";

type Props = {
  userSkills: Skill[];
  activeSkillId?: string | null;
  onSelect: (skill: Skill) => void;
  onManage: () => void;
};

export function SkillsBar({ userSkills, activeSkillId, onSelect, onManage }: Props) {
  const all = getAllSkills(userSkills);
  if (all.length === 0) return null;

  return (
    <div className="skills-bar">
      <span className="skills-bar-label">Recetas</span>
      {all.map(s => (
        <button
          key={s.id}
          type="button"
          className={`skill-chip ${s.source}${activeSkillId === s.id ? " active" : ""}`}
          title={s.description ?? s.brief}
          onClick={() => onSelect(s)}
        >
          {s.icon} {s.name}
        </button>
      ))}
      <button type="button" className="skill-chip-add" title="Gestionar recetas" onClick={onManage}>
        +
      </button>
    </div>
  );
}
