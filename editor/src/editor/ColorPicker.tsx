import { useEffect, useId, useRef, useState } from "react";
import {
  BRAND_CHIPS,
  formatColor,
  formatColorLabel,
  isValidHex6,
  parseColor,
  swatchBackground,
} from "./colorUtils";

export interface ColorPickerProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  allowTransparent?: boolean;
  /** default: swatch + hex. swatch: solo cuadrado. inline: ancho completo en campos */
  variant?: "default" | "swatch" | "inline";
  className?: string;
}

export function ColorPicker({
  value,
  onChange,
  label,
  allowTransparent = true,
  variant = "default",
  className = "",
}: ColorPickerProps) {
  const [open, setOpen] = useState(false);
  const parsed = parseColor(value);
  const [inputHex, setInputHex] = useState(parsed.hex);
  const [opacity, setOpacity] = useState(parsed.opacity);
  const [transparent, setTransparent] = useState(parsed.transparent);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  useEffect(() => {
    const next = parseColor(value);
    setInputHex(next.hex);
    setOpacity(next.opacity);
    setTransparent(next.transparent);
  }, [value]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        popoverRef.current?.contains(target) ||
        triggerRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open]);

  const commit = (hex: string, nextOpacity: number, isTransparent: boolean) => {
    onChange(formatColor(hex, nextOpacity, isTransparent));
  };

  const handleHexInput = (raw: string) => {
    const next = raw.startsWith("#") ? raw : `#${raw}`;
    setInputHex(next);
    if (isValidHex6(next)) commit(next, opacity, transparent);
  };

  const handleOpacity = (nextOpacity: number) => {
    setOpacity(nextOpacity);
    if (nextOpacity <= 0 && allowTransparent) {
      setTransparent(true);
      commit(inputHex, 0, true);
      return;
    }
    setTransparent(false);
    commit(inputHex, nextOpacity, false);
  };

  const handleTransparent = (checked: boolean) => {
    setTransparent(checked);
    if (checked) {
      setOpacity(0);
      commit(inputHex, 0, true);
      return;
    }
    setOpacity(100);
    commit(inputHex, 100, false);
  };

  const pickChip = (hex: string) => {
    setInputHex(hex);
    setTransparent(false);
    if (opacity <= 0) setOpacity(100);
    commit(hex, opacity <= 0 ? 100 : opacity, false);
  };

  const handleNativeColor = (hex: string) => {
    setInputHex(hex);
    setTransparent(false);
    if (opacity <= 0) setOpacity(100);
    commit(hex, opacity <= 0 ? 100 : opacity, false);
  };

  const current = parseColor(
    formatColor(inputHex, transparent ? 0 : opacity, transparent),
  );
  const displayColor = swatchBackground(value);
  const triggerLabel = formatColorLabel(current);
  const wrapClass = [
    "color-picker",
    `color-picker--${variant}`,
    open ? "color-picker--open" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={wrapClass}>
      {label && variant !== "swatch" && (
        <label className="color-picker__label">{label}</label>
      )}

      <button
        ref={triggerRef}
        type="button"
        className="color-picker__trigger"
        onClick={() => setOpen(prev => !prev)}
        title={value || "Elegir color"}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={popoverId}
      >
        <span
          className="color-picker__swatch"
          style={{ backgroundColor: displayColor }}
          aria-hidden
        />
        {variant !== "swatch" && (
          <span className="color-picker__value">{triggerLabel}</span>
        )}
      </button>

      {open && (
        <div
          ref={popoverRef}
          id={popoverId}
          className="color-picker__popover"
          role="dialog"
          aria-label={label ?? "Selector de color"}
          onMouseDown={event => event.stopPropagation()}
        >
          <div className="color-picker__preview-row">
            <div
              className="color-picker__preview"
              style={{ backgroundColor: swatchBackground(formatColor(inputHex, opacity, transparent)) }}
            />
            <input
              type="text"
              className={`color-picker__hex${isValidHex6(inputHex) ? "" : " color-picker__hex--invalid"}`}
              value={inputHex}
              onChange={event => handleHexInput(event.target.value)}
              maxLength={7}
              placeholder="#RRGGBB"
              spellCheck={false}
            />
            <input
              type="color"
              className="color-picker__native"
              value={isValidHex6(inputHex) ? inputHex : "#000000"}
              onChange={event => handleNativeColor(event.target.value)}
              title="Selector nativo"
            />
          </div>

          <div className="color-picker__section-label">Colores de marca</div>
          <div className="color-picker__chips">
            {BRAND_CHIPS.map(chip => (
              <button
                key={chip.hex}
                type="button"
                className={`color-picker__chip${inputHex.toLowerCase() === chip.hex.toLowerCase() ? " color-picker__chip--active" : ""}`}
                title={chip.label}
                aria-label={chip.label}
                onClick={() => pickChip(chip.hex)}
                style={{ background: chip.hex }}
              />
            ))}
          </div>

          <div className="color-picker__opacity">
            <div className="color-picker__opacity-head">
              <span>Opacidad</span>
              <span>{transparent ? 0 : opacity}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={transparent ? 0 : opacity}
              onChange={event => handleOpacity(+event.target.value)}
              disabled={transparent && !allowTransparent}
            />
          </div>

          {allowTransparent && (
            <label className="color-picker__transparent">
              <input
                type="checkbox"
                checked={transparent}
                onChange={event => handleTransparent(event.target.checked)}
              />
              Sin color (transparente)
            </label>
          )}
        </div>
      )}
    </div>
  );
}
