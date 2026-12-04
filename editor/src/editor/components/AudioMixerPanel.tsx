import { useCallback, useMemo } from "react";

type Props = {
  title: string;
  subtitle?: string;
  volume: number;
  muted: boolean;
  onVolumeChange: (volume: number) => void;
  onMutedChange: (muted: boolean) => void;
  fadeIn?: number;
  fadeOut?: number;
  onFadeInChange?: (frames: number) => void;
  onFadeOutChange?: (frames: number) => void;
  showFades?: boolean;
  disabled?: boolean;
  compact?: boolean;
  /** Mide LUFS con ffmpeg en el servidor y aplica la ganancia necesaria (T09). Sin esta prop, no se muestra el botón. */
  onNormalize?: () => void;
  normalizing?: boolean;
};

const PRESETS = [
  { label: "100%", value: 1 },
  { label: "75%", value: 0.75 },
  { label: "50%", value: 0.5 },
  { label: "25%", value: 0.25 },
] as const;

function clampVolume(v: number): number {
  return Math.min(1, Math.max(0, v));
}

export function AudioMixerPanel({
  title,
  subtitle,
  volume,
  muted,
  onVolumeChange,
  onMutedChange,
  fadeIn = 0,
  fadeOut = 0,
  onFadeInChange,
  onFadeOutChange,
  showFades = false,
  disabled = false,
  compact = false,
  onNormalize,
  normalizing = false,
}: Props) {
  const effectiveVolume = muted ? 0 : clampVolume(volume);
  const pct = Math.round(effectiveVolume * 100);
  const dbLabel = useMemo(() => {
    if (effectiveVolume <= 0) return "−∞ dB";
    const db = 20 * Math.log10(effectiveVolume);
    return `${db >= 0 ? "+" : ""}${db.toFixed(1)} dB`;
  }, [effectiveVolume]);

  const toggleMute = useCallback(() => {
    onMutedChange(!muted);
  }, [muted, onMutedChange]);

  return (
    <div className={`audio-mixer ${compact ? "audio-mixer--compact" : ""} ${disabled ? "audio-mixer--disabled" : ""}`}>
      <div className="audio-mixer-head">
        <div className="audio-mixer-head-text">
          <div className="audio-mixer-title">{title}</div>
          {subtitle && <div className="audio-mixer-sub">{subtitle}</div>}
        </div>
        <div className="audio-mixer-meter" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => {
            const threshold = (i + 1) / 12;
            const active = effectiveVolume >= threshold * 0.85;
            return (
              <span
                key={i}
                className={`audio-mixer-meter-bar ${active ? "active" : ""} ${i >= 9 ? "hot" : ""}`}
              />
            );
          })}
        </div>
      </div>

      <div className="audio-mixer-controls">
        <button
          type="button"
          className={`audio-mixer-mute ${muted ? "is-muted" : ""}`}
          onClick={toggleMute}
          disabled={disabled}
          title={muted ? "Activar sonido" : "Silenciar"}
          aria-pressed={muted}
        >
          {muted ? "🔇" : "🔊"}
        </button>

        <div className="audio-mixer-slider-wrap">
          <input
            type="range"
            className="audio-mixer-slider"
            min={0}
            max={100}
            step={1}
            value={pct}
            disabled={disabled || muted}
            onChange={e => onVolumeChange(clampVolume(+e.target.value / 100))}
            aria-label="Volumen"
          />
          <div className="audio-mixer-slider-track" aria-hidden>
            <div className="audio-mixer-slider-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="audio-mixer-readout">
          <span className="audio-mixer-pct">{pct}%</span>
          <span className="audio-mixer-db">{dbLabel}</span>
        </div>
      </div>

      <div className="audio-mixer-presets">
        {PRESETS.map(p => (
          <button
            key={p.label}
            type="button"
            className={`audio-mixer-preset ${!muted && Math.abs(volume - p.value) < 0.02 ? "active" : ""}`}
            disabled={disabled}
            onClick={() => {
              onMutedChange(false);
              onVolumeChange(p.value);
            }}
          >
            {p.label}
          </button>
        ))}
        <button
          type="button"
          className={`audio-mixer-preset ${muted ? "active" : ""}`}
          disabled={disabled}
          onClick={() => onMutedChange(true)}
        >
          Silencio
        </button>
        {onNormalize && (
          <button
            type="button"
            className="audio-mixer-preset"
            disabled={disabled || normalizing}
            onClick={onNormalize}
            title="Mide el volumen real (LUFS) con ffmpeg y ajusta la ganancia al estándar de vídeo online (-16 LUFS)"
          >
            {normalizing ? "Midiendo…" : "🎚 Normalizar"}
          </button>
        )}
      </div>

      {showFades && onFadeInChange && onFadeOutChange && (
        <details className="audio-mixer-fades">
          <summary>Fundidos de entrada y salida</summary>
          <div className="audio-mixer-fade-grid">
            <label className="field">
              <span>Entrada (frames)</span>
              <input
                type="number"
                min={0}
                step={1}
                value={fadeIn}
                disabled={disabled}
                onChange={e => onFadeInChange(Math.max(0, +e.target.value))}
              />
            </label>
            <label className="field">
              <span>Salida (frames)</span>
              <input
                type="number"
                min={0}
                step={1}
                value={fadeOut}
                disabled={disabled}
                onChange={e => onFadeOutChange(Math.max(0, +e.target.value))}
              />
            </label>
          </div>
        </details>
      )}
    </div>
  );
}
