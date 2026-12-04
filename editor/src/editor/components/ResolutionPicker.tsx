import React, { useEffect, useId, useRef, useState } from "react";
import {
  RENDER_PRESETS,
  encodeCustomPreset,
  isCustomPresetId,
  normalizeRenderDimension,
  parseCustomPreset,
  resolveRenderPreset,
  validateCustomDimensions,
  type RenderPreset,
} from "../utils/renderPresets";

type ResolutionPickerProps = {
  renderPresetId: string;
  onChange: (id: string) => void;
  disabled?: boolean;
};

function PresetPreview({ width, height }: { width: number; height: number }) {
  const aspect = width / height;
  const isLandscape = aspect >= 1;
  const boxStyle: React.CSSProperties = isLandscape
    ? { width: "100%", aspectRatio: `${width}/${height}` }
    : { height: "100%", aspectRatio: `${width}/${height}` };

  return (
    <div className="resolution-preview-frame">
      <div className="resolution-preview-box" style={boxStyle} />
    </div>
  );
}

function PresetCard({
  preset,
  selected,
  onSelect,
}: {
  preset: RenderPreset;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      className={`resolution-preset-card${selected ? " is-selected" : ""}`}
      onClick={onSelect}
      aria-pressed={selected}
    >
      <PresetPreview width={preset.width} height={preset.height} />
      <span className="resolution-preset-name">{preset.shortLabel}</span>
      <span className="resolution-preset-aspect">{preset.aspect}</span>
      <span className="resolution-preset-dims">
        {preset.width}×{preset.height}
      </span>
    </button>
  );
}

export function ResolutionPicker({ renderPresetId, onChange, disabled }: ResolutionPickerProps) {
  const [open, setOpen] = useState(false);
  const [customW, setCustomW] = useState("");
  const [customH, setCustomH] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const popupId = useId();

  const active = resolveRenderPreset(renderPresetId);

  useEffect(() => {
    if (!open) return;
    setCustomW(String(active.width));
    setCustomH(String(active.height));
    setCustomError(null);
  }, [open, active.width, active.height]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const selectPreset = (id: string) => {
    onChange(id);
    setOpen(false);
  };

  const applyCustom = () => {
    const width = normalizeRenderDimension(Number(customW));
    const height = normalizeRenderDimension(Number(customH));
    const error = validateCustomDimensions(width, height);
    if (error) {
      setCustomError(error);
      return;
    }
    onChange(encodeCustomPreset(width, height));
    setOpen(false);
  };

  const swapCustom = () => {
    setCustomW(customH);
    setCustomH(customW);
    setCustomError(null);
  };

  const isPresetSelected = (id: string) => renderPresetId === id;
  const isCustomSelected = isCustomPresetId(renderPresetId)
    && !RENDER_PRESETS.some(p => p.id === renderPresetId);

  return (
    <div className="resolution-picker" ref={wrapRef}>
      <button
        type="button"
        className={`resolution-trigger${open ? " is-active" : ""}`}
        onClick={() => !disabled && setOpen(v => !v)}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popupId}
        title="Resolución del vídeo exportado"
      >
        <span className="resolution-trigger-label">Resolución</span>
        <span className="resolution-trigger-value">
          {active.width}×{active.height}
        </span>
        <svg className="resolution-trigger-chevron" width="10" height="6" viewBox="0 0 10 6" aria-hidden>
          <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <>
          <div className="dropdown-backdrop" onClick={() => setOpen(false)} />
          <div
            id={popupId}
            className="resolution-popup"
            role="dialog"
            aria-label="Seleccionar resolución"
            onClick={e => e.stopPropagation()}
          >
            <div className="resolution-popup-header">
              <div>
                <h3 className="resolution-popup-title">Resolución</h3>
                <p className="resolution-popup-subtitle">Formato del canvas y del MP4 exportado</p>
              </div>
              <button type="button" className="resolution-popup-close" onClick={() => setOpen(false)} aria-label="Cerrar">
                ✕
              </button>
            </div>

            <div className="resolution-preset-grid">
              {RENDER_PRESETS.map(preset => (
                <PresetCard
                  key={preset.id}
                  preset={preset}
                  selected={isPresetSelected(preset.id)}
                  onSelect={() => selectPreset(preset.id)}
                />
              ))}
            </div>

            <div className="resolution-custom">
              <div className="resolution-custom-header">
                <span className="resolution-custom-title">Medida personalizada</span>
                {isCustomSelected && (
                  <span className="resolution-custom-active">Activa</span>
                )}
              </div>
              <div className="resolution-custom-row">
                <label className="resolution-custom-field">
                  <span>Ancho</span>
                  <input
                    type="number"
                    min={320}
                    max={7680}
                    step={2}
                    value={customW}
                    onChange={e => { setCustomW(e.target.value); setCustomError(null); }}
                    onKeyDown={e => { if (e.key === "Enter") applyCustom(); }}
                  />
                </label>
                <button
                  type="button"
                  className="resolution-swap-btn"
                  onClick={swapCustom}
                  title="Intercambiar ancho y alto"
                  aria-label="Intercambiar ancho y alto"
                >
                  ⇄
                </button>
                <label className="resolution-custom-field">
                  <span>Alto</span>
                  <input
                    type="number"
                    min={320}
                    max={7680}
                    step={2}
                    value={customH}
                    onChange={e => { setCustomH(e.target.value); setCustomError(null); }}
                    onKeyDown={e => { if (e.key === "Enter") applyCustom(); }}
                  />
                </label>
                <button type="button" className="resolution-apply-btn" onClick={applyCustom}>
                  Aplicar
                </button>
              </div>
              {customError && <p className="resolution-custom-error">{customError}</p>}
              <p className="resolution-custom-hint">
                {isCustomSelected && parseCustomPreset(renderPresetId)
                  ? `Actual: ${active.width}×${active.height} (${active.aspect})`
                  : "Valores pares entre 320 y 7680 px"}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
