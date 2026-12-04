import { useEffect, useState } from "react";

type Props = {
  context?: string;
  compact?: boolean;
  /** Comando de instalación (si no se pasa, se lee de /api/status) */
  installHint?: string;
};

const FALLBACK_HINT = "brew install ffmpeg  ·  winget install Gyan.FFmpeg  ·  sudo apt install ffmpeg";

export function FfmpegNotice({ context = "transcribir subtítulos", compact = false, installHint }: Props) {
  const [hint, setHint] = useState(installHint ?? "");

  useEffect(() => {
    if (installHint) return;
    fetch("/api/status")
      .then(r => r.json())
      .then((s: { ffmpeg?: { installHint?: string } }) => setHint(s.ffmpeg?.installHint ?? FALLBACK_HINT))
      .catch(() => setHint(FALLBACK_HINT));
  }, [installHint]);

  const cmd = hint || FALLBACK_HINT;
  const copy = () => {
    void navigator.clipboard.writeText(cmd);
  };

  return (
    <div className={`ffmpeg-notice ${compact ? "ffmpeg-notice--compact" : ""}`}>
      <div className="ffmpeg-notice-icon">⚠️</div>
      <div className="ffmpeg-notice-body">
        <strong>ffmpeg no está instalado</strong>
        <p>
          Necesario para {context}. Instálalo y reinicia el editor:
        </p>
        <code className="ffmpeg-notice-cmd">{cmd}</code>
        <button type="button" className="tpl-btn ffmpeg-notice-copy" onClick={copy}>
          Copiar comando
        </button>
      </div>
    </div>
  );
}
