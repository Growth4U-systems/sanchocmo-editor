import { useEffect, useState } from "react";
import type { UpdateCheckInfo } from "./useUpdateCheck";
import { useAppUpdateRunner } from "./useAppUpdate";

type Props = {
  open: boolean;
  updateInfo: UpdateCheckInfo | null;
  onClose: () => void;
  onComplete?: () => void;
};

export function UpdateModal({ open, updateInfo, onClose, onComplete }: Props) {
  const { state, run, reset } = useAppUpdateRunner();
  const [rechecking, setRechecking] = useState(false);
  const [liveInfo, setLiveInfo] = useState<UpdateCheckInfo | null>(updateInfo);

  useEffect(() => {
    if (!open) {
      reset();
      setRechecking(false);
      return;
    }
    setLiveInfo(updateInfo);
    setRechecking(true);
    fetch("/api/update-check")
      .then(r => r.ok ? r.json() : null)
      .then((data: UpdateCheckInfo | null) => { if (data) setLiveInfo(data); })
      .catch(() => {})
      .finally(() => setRechecking(false));
  }, [open, updateInfo, reset]);

  if (!open) return null;

  const canUpdate = Boolean(liveInfo?.updateAvailable && liveInfo.checkOk);
  const isUpToDate = Boolean(liveInfo?.isUpToDate || (!liveInfo?.updateAvailable && liveInfo?.checkOk));

  const handleStart = () => {
    void run().then(result => {
      if (result.ok && !result.alreadyUpToDate) onComplete?.();
    });
  };

  return (
    <div className="modal-backdrop" onClick={() => { if (!state.running) onClose(); }}>
      <div className="modal-card update-modal" onClick={e => e.stopPropagation()}>
        <h2>🔄 Actualizar AIEditor</h2>

        {rechecking && !state.running && (
          <p className="modal-desc">Comprobando versión en GitHub…</p>
        )}

        {!rechecking && !state.running && !state.done && !state.error && isUpToDate && (
          <>
            <p className="modal-desc">
              Ya tienes la última versión
              {liveInfo?.currentVersion ? ` (v${liveInfo.currentVersion}` : ""}
              {liveInfo?.currentCommit ? ` · ${liveInfo.currentCommit}` : ""}
              {liveInfo?.currentVersion ? ")" : "."}
            </p>
            <p className="update-modal-note">No hay commits nuevos en GitHub. Tus proyectos siguen intactos.</p>
          </>
        )}

        {!rechecking && !state.running && !state.done && !state.error && canUpdate && (
          <>
            <p className="modal-desc">
              Hay una versión nueva en GitHub
              {liveInfo?.latestVersion ? ` (${liveInfo.latestVersion})` : ""}
              {liveInfo?.commitsBehind ? ` — ${liveInfo.commitsBehind} commit${liveInfo.commitsBehind === 1 ? "" : "s"}` : ""}.
              Tus proyectos y vídeos en la carpeta de trabajo <strong>no se tocan</strong>.
            </p>
            <p className="update-modal-note">
              Al terminar reinicia el editor: cierra la terminal (<code>Ctrl+C</code>) y ejecuta{" "}
              <code>npm run dev</code>.
            </p>
          </>
        )}

        {!rechecking && !state.running && !state.done && !state.error && liveInfo && !liveInfo.checkOk && (
          <p className="modal-desc">
            No se pudo comprobar actualizaciones. ¿Clonaste el repo con git y tienes acceso a GitHub?
          </p>
        )}

        {(state.logs.length > 0 || state.running) && (
          <div className="update-modal-log" aria-live="polite">
            {state.logs.map((line, i) => (
              <div key={`${i}-${line}`}>{line}</div>
            ))}
            {state.running && <div className="update-modal-spinner">⟳</div>}
          </div>
        )}

        {state.done && (
          <div className="update-modal-success">
            <strong>
              ✅ {state.alreadyUpToDate ? "Ya tienes la última versión" : "Actualización completada"}
              {state.newCommit ? ` — ${state.newCommit}` : ""}
            </strong>
            {!state.alreadyUpToDate && (
              <span>Reinicia el editor con <code>npm run dev</code> en la terminal.</span>
            )}
          </div>
        )}

        {state.error && (
          <div className="update-modal-error" role="alert">{state.error}</div>
        )}

        <div className="update-modal-actions">
          {!state.running && !state.done && canUpdate && !state.error && (
            <>
              <button type="button" className="btn-primary" onClick={handleStart}>
                Actualizar ahora
              </button>
              <button type="button" className="home-btn-ghost" onClick={onClose}>Cancelar</button>
            </>
          )}
          {!state.running && (state.done || state.error || isUpToDate || (liveInfo && !liveInfo.checkOk)) && (
            <button type="button" className="btn-primary" onClick={onClose}>Cerrar</button>
          )}
        </div>
      </div>
    </div>
  );
}
