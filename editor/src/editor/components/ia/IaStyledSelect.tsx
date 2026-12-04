type Option = { id: string; label: string; hint?: string };

type Props = {
  label: string;
  hint?: string;
  value: string;
  options: Option[];
  onChange: (v: string) => void;
  disabled?: boolean;
  emptyLabel?: string;
  id?: string;
};

export function IaStyledSelect({
  label, hint, value, options, onChange, disabled, emptyLabel = "Sin opciones", id,
}: Props) {
  return (
    <div className="ia-select-field">
      <label className="ia-select-label" htmlFor={id}>
        <span>{label}</span>
        {hint && <span className="ia-select-hint">{hint}</span>}
      </label>
      <div className="ia-select-wrap">
        <select
          id={id}
          className="ia-select"
          value={value}
          onChange={e => onChange(e.target.value)}
          disabled={disabled || options.length === 0}
        >
          {options.length === 0 ? (
            <option value="">{emptyLabel}</option>
          ) : (
            options.map(o => (
              <option key={o.id} value={o.id}>
                {o.label}{o.hint ? ` — ${o.hint}` : ""}
              </option>
            ))
          )}
        </select>
      </div>
    </div>
  );
}
