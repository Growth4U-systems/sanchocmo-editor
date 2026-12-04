import { useRef, useEffect } from "react";

type Props = {
  title: string;
  subtitle?: string;
  busy?: boolean;
  onClose: () => void;
  onApply: () => void;
  onRegenerate: () => void;
  applyLabel?: string;
  children: React.ReactNode;
  refine?: {
    value: string;
    onChange: (v: string) => void;
    onSubmit: () => void;
    busy?: boolean;
    error?: string;
    placeholder?: string;
  };
  extraFooter?: React.ReactNode;
};

export function IaResultModal({
  title,
  subtitle,
  busy = false,
  onClose,
  onApply,
  onRegenerate,
  applyLabel = "✓ Aplicar",
  children,
  refine,
  extraFooter,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, [onClose]);

  return (
    <div className="ia-result-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ia-result-modal" role="dialog" aria-modal>

        {/* ── Header ── */}
        <div className="ia-result-header">
          <div className="ia-result-header-main">
            <span className="ia-result-title">{title}</span>
            {subtitle && <span className="ia-result-subtitle">{subtitle}</span>}
          </div>
          <button type="button" className="ia-result-close" onClick={onClose} title="Descartar">✕</button>
        </div>

        {/* ── Body ── */}
        <div className="ia-result-body">
          {busy ? (
            <div className="ia-result-loading">
              <span className="ia-result-spin">⟳</span>
              <span>Generando con IA…</span>
            </div>
          ) : children}
        </div>

        {/* ── Refinar ── */}
        {refine && !busy && (
          <div className="ia-result-refine">
            <input
              ref={inputRef}
              type="text"
              className="ia-result-refine-input"
              value={refine.value}
              onChange={e => refine.onChange(e.target.value)}
              placeholder={refine.placeholder ?? "Ajustar con IA…"}
              disabled={refine.busy}
              onKeyDown={e => { if (e.key === "Enter" && refine.value.trim()) refine.onSubmit(); }}
            />
            <button
              type="button"
              className="ia-result-refine-btn"
              disabled={refine.busy || !refine.value.trim()}
              onClick={refine.onSubmit}
            >
              {refine.busy ? <span className="spin">⟳</span> : "→ Refinar"}
            </button>
            {refine.error && <p className="ia-error" style={{ margin: "4px 0 0" }}>{refine.error}</p>}
          </div>
        )}

        {/* ── Footer ── */}
        <div className="ia-result-footer">
          <button type="button" className="ia-result-regen-btn" onClick={onRegenerate} disabled={busy}>
            🔄 Regenerar
          </button>
          <div className="ia-result-footer-right">
            {extraFooter}
            <button type="button" className="toolbar-btn" onClick={onClose} disabled={busy}>
              Descartar
            </button>
            <button type="button" className="btn-primary ia-result-apply-btn" onClick={onApply} disabled={busy}>
              {applyLabel}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
