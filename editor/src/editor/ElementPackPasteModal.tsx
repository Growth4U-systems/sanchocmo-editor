import { useState } from "react";

type ElementPackPasteModalProps = {
  onClose: () => void;
  onImport: (json: string) => Promise<void>;
};

export function ElementPackPasteModal({ onClose, onImport }: ElementPackPasteModalProps) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleImport = async () => {
    if (!code.trim()) {
      setError("Pega el JSON del Element Pack");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onImport(code);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al importar");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-panel element-pack-paste-modal" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{"{ }"} Importar Element Pack (LLM)</h3>
          <button type="button" className="tpl-btn" onClick={onClose}>✕</button>
        </div>
        <p className="props-code-hint">
          Pega un JSON generado por tu LLM. Puede ser un pack suelto, un array o <code>{`{ "elements": [...] }`}</code>.
          Consulta <code>docs/llm-elements.md</code> y <code>GET /api/elements/schema</code>.
        </p>
        <textarea
          className={`props-code-textarea ${error ? "has-error" : ""}`}
          rows={14}
          spellCheck={false}
          placeholder={'{\n  "name": "Mi badge",\n  "icon": "🏷️",\n  "clipType": "badge",\n  "durationSec": 3,\n  "props": { "texto": "NUEVO" }\n}'}
          value={code}
          onChange={e => { setCode(e.target.value); setError(null); }}
          onKeyDown={e => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              void handleImport();
            }
          }}
        />
        {error && <div className="props-code-error">{error}</div>}
        <div className="props-code-actions">
          <button type="button" className="btn-export" disabled={busy} onClick={() => void handleImport()}>
            {busy ? "Importando…" : "Importar"}
          </button>
          <button type="button" className="tpl-btn" onClick={onClose}>Cancelar</button>
        </div>
      </div>
    </div>
  );
}
