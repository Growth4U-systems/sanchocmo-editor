type Props = {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
};

const RATIOS = [
  { id: "16:9", label: "16:9", sub: "Horizontal", shape: "landscape" as const },
  { id: "9:16", label: "9:16", sub: "Vertical", shape: "portrait" as const },
  { id: "1:1", label: "1:1", sub: "Cuadrado", shape: "square" as const },
];

export function MediaAspectPills({ value, onChange, disabled }: Props) {
  return (
    <div className="ia-media-aspect-row">
      <span className="ia-field-label">Formato</span>
      <div className="ia-media-aspect-pills" role="radiogroup" aria-label="Formato">
        {RATIOS.map(r => (
          <button
            key={r.id}
            type="button"
            role="radio"
            aria-checked={value === r.id}
            className={`ia-media-aspect-pill${value === r.id ? " active" : ""}`}
            disabled={disabled}
            onClick={() => onChange(r.id)}
          >
            <span className={`ia-media-aspect-shape ia-media-aspect-shape--${r.shape}`} aria-hidden />
            <span className="ia-media-aspect-label">{r.label}</span>
            <span className="ia-media-aspect-sub">{r.sub}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
