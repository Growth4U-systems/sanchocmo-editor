export type IaEngineOption = { id: string; label: string; keyReady: boolean };

type Props = {
  /** Texto del tooltip del icono/etiqueta "IA". */
  title: string;
  /** Si la IA efectiva (elegida o predeterminada) tiene credenciales listas. */
  keyReady: boolean;
  /** Selección actual: "" solo tiene sentido junto a `defaultOption`. */
  value: string;
  options: IaEngineOption[];
  /** Opción "usar la IA principal" al inicio del select — se omite si no aplica (p.ej. media, que no tiene predeterminada global). */
  defaultOption?: { label: string };
  /** Etiqueta corta del modelo activo, a la derecha del select. */
  modelLabel?: string;
  onChange: (id: string) => void;
  disabled?: boolean;
};

/**
 * Pill compacto "qué IA ejecuta esto, un clic para cambiarla" — patrón visual
 * compartido por tareas de texto (IaTaskBanner) y por media (IaMediaEngineBanner).
 * Puramente presentacional: no sabe nada de tareas ni de proveedores de media.
 */
export function IaEngineBadge({ title, keyReady, value, options, defaultOption, modelLabel, onChange, disabled }: Props) {
  return (
    <div className={`ia-model-row${keyReady ? "" : " ia-model-row--warn"}`}>
      <span className="ia-model-row-label" title={title}>
        {keyReady ? "🤖" : "⚠️"} IA
      </span>
      <select
        className="ia-model-row-select"
        value={value}
        disabled={disabled}
        onChange={e => onChange(e.target.value)}
      >
        {defaultOption && <option value="">{defaultOption.label}</option>}
        {options.map(o => (
          <option key={o.id} value={o.id} disabled={!o.keyReady}>
            {o.label}{o.keyReady ? "" : " (sin conectar)"}
          </option>
        ))}
      </select>
      {modelLabel && <span className="ia-model-row-model" title={modelLabel}>{modelLabel}</span>}
      {!keyReady && (
        <span className="ia-model-row-hint">Sin conexión — elige otra IA o ve a ⚙ Ajustes → IA.</span>
      )}
    </div>
  );
}
