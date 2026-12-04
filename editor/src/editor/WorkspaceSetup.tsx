import { useState } from "react";
import { readApiJson } from "./apiClient";

export function WorkspaceSetup({
  defaultPath,
  onComplete,
}: {
  defaultPath: string;
  onComplete: (workspaceDir: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [customPath, setCustomPath] = useState("");

  const applyWorkspace = async (path: string) => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path }),
      });
      const data = await readApiJson<{ workspaceDir?: string; error?: string }>(res);
      if (!res.ok) throw new Error(data.error ?? "Error al configurar carpeta");
      onComplete(data.workspaceDir ?? path);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setBusy(false);
    }
  };

  const pickFolder = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/workspace/pick", { method: "POST" });
      const data = await readApiJson<{ workspaceDir?: string; error?: string }>(res);
      if (!res.ok) throw new Error(data.error ?? "No se seleccionó carpeta");
      onComplete(data.workspaceDir ?? "");
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Error desconocido");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card workspace-setup">
        <h2>📁 Carpeta de trabajo</h2>
        <p className="modal-desc">
          Elige dónde guardar tus proyectos, vídeos y exportaciones.
          Esta carpeta queda <strong>fuera del código</strong> — las actualizaciones del editor no la tocan.
        </p>

        <div className="workspace-path-box">
          <span className="workspace-path-label">Ubicación recomendada</span>
          <code className="workspace-path-value">{defaultPath}</code>
        </div>

        <div className="workspace-actions">
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void applyWorkspace(defaultPath)}>
            {busy ? "Configurando…" : "Usar ubicación recomendada"}
          </button>
          <button type="button" className="home-btn-ghost" disabled={busy} onClick={() => void pickFolder()}>
            Elegir otra carpeta…
          </button>
        </div>

        <details className="workspace-advanced">
          <summary>Ruta manual</summary>
          <div className="workspace-manual">
            <input
              type="text"
              value={customPath}
              onChange={e => setCustomPath(e.target.value)}
              placeholder="/Users/tu/carpeta/proyectos"
            />
            <button
              type="button"
              className="tpl-btn"
              disabled={busy || !customPath.trim()}
              onClick={() => void applyWorkspace(customPath.trim())}
            >
              Aplicar
            </button>
          </div>
        </details>

        {error && <p className="modal-error">{error}</p>}
      </div>
    </div>
  );
}
