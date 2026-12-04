import type { UpdateCheckInfo } from "./useUpdateCheck";

type Props = {
  info: UpdateCheckInfo;
  onDismiss: () => void;
  onUpdateClick: () => void;
  compact?: boolean;
};

function versionLabel(info: UpdateCheckInfo): string {
  if (info.latestVersion) return info.latestVersion;
  if (info.latestCommit) return info.latestCommit;
  return "nueva versión";
}

export function UpdateBanner({ info, onDismiss, onUpdateClick, compact = false }: Props) {
  const label = versionLabel(info);
  const detail = info.commitsBehind > 0
    ? `${info.commitsBehind} commit${info.commitsBehind === 1 ? "" : "s"} nuevo${info.commitsBehind === 1 ? "" : "s"}`
    : `Versión ${info.currentVersion} → ${label}`;

  if (compact) {
    return (
      <button
        type="button"
        className="update-pill"
        onClick={onUpdateClick}
        title={`Actualización disponible (${label})`}
      >
        ↑ Actualizar
      </button>
    );
  }

  return (
    <div className="home-update">
      <div className="home-update-icon">↑</div>
      <div className="home-update-text">
        <strong>Actualización disponible — {label}</strong>
        <span>{detail}. Tus proyectos no se tocan.</span>
        {info.releaseNotes && (
          <span className="home-update-notes">{info.releaseNotes.split("\n")[0]}</span>
        )}
      </div>
      <div className="home-update-actions">
        <button type="button" className="btn-primary update-now-btn" onClick={onUpdateClick}>
          Actualizar ahora
        </button>
        {info.releaseUrl && (
          <a className="home-btn-ghost" href={info.releaseUrl} target="_blank" rel="noreferrer">
            Ver release
          </a>
        )}
        <button type="button" className="home-btn-ghost" onClick={onDismiss}>
          Ahora no
        </button>
      </div>
    </div>
  );
}
