import { useCallback, useEffect, useState } from "react";
import type { ApiProjectSummary } from "../../utils/projectStorage";
import { resolveRenderPreset, RENDER_PRESETS } from "../../utils/renderPresets";

type BatchResult = {
  projectId: string;
  name?: string;
  filename?: string;
  downloadUrl?: string;
  error?: string;
};

type Props = {
  projects: ApiProjectSummary[];
  currentProjectId: string | null;
  onClose: () => void;
  onToast: (msg: string) => void;
};

export function BatchExportModal({ projects, currentProjectId, onClose, onToast }: Props) {
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [presetId, setPresetId] = useState("1080p");
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ label: string; pct: number } | null>(null);
  const [results, setResults] = useState<BatchResult[]>([]);

  useEffect(() => {
    if (currentProjectId) setSelected(new Set([currentProjectId]));
  }, [currentProjectId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !running) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, running]);

  const toggle = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const runBatch = useCallback(async () => {
    const ids = [...selected];
    if (!ids.length) {
      onToast("Selecciona al menos un proyecto");
      return;
    }

    setRunning(true);
    setResults([]);
    setProgress({ label: "Preparando bundle…", pct: 0 });

    try {
      const res = await fetch("/api/render-batch-stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectIds: ids, presetId }),
      });
      if (!res.ok || !res.body) throw new Error("No se pudo iniciar el lote");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const preset = resolveRenderPreset(presetId);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const payload = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;

          if (payload.phase === "bundling") {
            setProgress({ label: "Preparando bundle Remotion…", pct: 2 });
          }
          if (payload.phase === "rendering") {
            setProgress({ label: "Renderizando…", pct: 5 });
          }
          if (payload.projectId && payload.pct !== undefined) {
            const idx = payload.projectIndex as number;
            const total = payload.projectTotal as number;
            const name = projects.find(p => p.id === payload.projectId)?.name ?? String(payload.projectId);
            const overall = Math.round(((idx + (payload.pct as number) / 100) / total) * 100);
            setProgress({ label: `${name} (${idx + 1}/${total}) · ${preset.label}`, pct: overall });
          }
          if (payload.done) {
            const batchResults = (payload.results ?? []) as BatchResult[];
            setResults(batchResults);
            const ok = batchResults.filter(r => !r.error).length;
            onToast(`Lote completado: ${ok}/${batchResults.length} exportados`);
            setProgress(null);
          }
          if (payload.error) throw new Error(String(payload.error));
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      onToast(`Error en lote: ${msg}`);
      setProgress(null);
    } finally {
      setRunning(false);
    }
  }, [selected, presetId, projects, onToast]);

  return (
    <div className="modal-overlay" onClick={() => !running && onClose()}>
      <div className="modal-panel batch-export-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 480 }}>
        <div className="modal-header">
          <h2>Exportar lote</h2>
          <button type="button" className="modal-close" onClick={onClose} disabled={running} aria-label="Cerrar">✕</button>
        </div>

        <p className="field-hint" style={{ margin: "0 0 12px" }}>
          Exporta varios proyectos a MP4 en secuencia. Cada uno usa su timeline guardada en el servidor.
        </p>

        <label className="field-label">Resolución del lote</label>
        <select
          className="field-input"
          value={presetId}
          disabled={running}
          onChange={e => setPresetId(e.target.value)}
          style={{ marginBottom: 12 }}
        >
          {RENDER_PRESETS.map(p => (
            <option key={p.id} value={p.id}>{p.label} ({p.width}×{p.height})</option>
          ))}
        </select>

        <div className="batch-export-list" style={{ maxHeight: 220, overflowY: "auto", marginBottom: 12 }}>
          {projects.length === 0 ? (
            <p className="field-hint">No hay proyectos guardados en el workspace.</p>
          ) : (
            projects.map(p => (
              <label
                key={p.id}
                className="batch-export-row"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  padding: "8px 4px",
                  borderBottom: "1px solid var(--border-soft)",
                  cursor: running ? "default" : "pointer",
                }}
              >
                <input
                  type="checkbox"
                  checked={selected.has(p.id)}
                  disabled={running}
                  onChange={() => toggle(p.id)}
                />
                <span style={{ flex: 1 }}>{p.name || p.id}</span>
                {p.id === currentProjectId && (
                  <span className="field-hint" style={{ fontSize: 10 }}>actual</span>
                )}
              </label>
            ))
          )}
        </div>

        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <button
            type="button"
            className="toolbar-btn"
            disabled={running || projects.length === 0}
            onClick={() => setSelected(new Set(projects.map(p => p.id)))}
          >
            Todos
          </button>
          <button
            type="button"
            className="toolbar-btn"
            disabled={running}
            onClick={() => setSelected(new Set())}
          >
            Ninguno
          </button>
        </div>

        {progress && (
          <div className="topbar-export-progress" role="progressbar" aria-valuenow={progress.pct} style={{ marginBottom: 12 }}>
            <div className="topbar-export-progress-bar" style={{ width: `${progress.pct}%` }} />
            <span className="field-hint" style={{ display: "block", marginTop: 4 }}>{progress.label}</span>
          </div>
        )}

        {results.length > 0 && (
          <ul className="batch-export-results" style={{ margin: "0 0 12px", padding: 0, listStyle: "none", fontSize: 12 }}>
            {results.map(r => (
              <li key={r.projectId} style={{ padding: "4px 0", color: r.error ? "var(--danger)" : "var(--text-2)" }}>
                {r.error ? `✕ ${r.name ?? r.projectId}: ${r.error}` : (
                  <>
                    ✓ {r.name ?? r.projectId}{" "}
                    {r.downloadUrl && (
                      <a href={r.downloadUrl} download={r.filename} style={{ color: "var(--accent)" }}>Descargar</a>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="modal-actions">
          <button type="button" className="toolbar-btn" onClick={onClose} disabled={running}>Cancelar</button>
          <button type="button" className="btn-primary" onClick={() => void runBatch()} disabled={running || selected.size === 0}>
            {running ? "Exportando…" : `Exportar ${selected.size} proyecto${selected.size === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
