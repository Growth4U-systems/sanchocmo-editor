type ProviderOption = {
  id: string;
  label: string;
  vendor?: string;
  desc: string;
  keyOk?: boolean;
};

type Props = {
  label: string;
  hint?: string;
  value: string;
  options: ProviderOption[];
  onChange: (id: string) => void;
};

export function IaProviderPicker({ label, hint, value, options, onChange }: Props) {
  return (
    <div className="ia-provider-picker">
      <div className="ia-provider-picker-label">
        <span>{label}</span>
        {hint && <span className="ia-select-hint">{hint}</span>}
      </div>
      <div className="ia-provider-cards" role="radiogroup" aria-label={label}>
        {options.map(o => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            className={`ia-provider-card${value === o.id ? " active" : ""}${o.keyOk === false ? " no-key" : ""}`}
            onClick={() => onChange(o.id)}
          >
            <div className="ia-provider-card-top">
              <span className="ia-provider-card-name">{o.label}</span>
              {o.vendor && <span className="ia-provider-card-vendor">{o.vendor}</span>}
            </div>
            <p className="ia-provider-card-desc">{o.desc}</p>
            <span className={`ia-provider-card-key${o.keyOk ? " ok" : ""}`}>
              {o.keyOk ? "● Key configurada" : "○ Falta API key"}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
