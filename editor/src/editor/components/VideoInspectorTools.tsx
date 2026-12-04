import { useEffect, useState } from "react";
import type { Clip } from "../../compositions/DynamicSequence";
import type { CaptionStyle, TranscribeSegment } from "../utils/captions";
import { FfmpegNotice } from "./FfmpegNotice";

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

type WhisperStatus = {
  available?: boolean;
  modelReady?: boolean;
  downloading?: boolean;
};

type FfmpegStatus = {
  available?: boolean;
};

type Props = {
  clip: Clip;
  videoFile: File | null;
  transcription: { texto: string; segmentos: TranscribeSegment[] } | null;
  captionStyle: CaptionStyle;
  onCaptionStyleChange: (style: CaptionStyle) => void;
  pendingCaptionCount: number;
  transcribeBusy: boolean;
  lastError?: string | null;
  onTranscribe: () => void;
  onGenerateCaptions: () => void;
  onAcceptCaptions: () => void;
  onDiscardCaptions: () => void;
  onEditTranscriptSegment: (index: number, texto: string) => void;
  onReplaceInTranscript: (find: string, replace: string) => number;
  onGenerarProyecto?: () => void;
  generarProyectoBusy?: boolean;
  hasAiTextKey?: boolean;
  onRemoveSilences?: () => void;
  removeSilencesBusy?: boolean;
};

export function VideoInspectorTools({
  clip,
  videoFile,
  transcription,
  captionStyle,
  onCaptionStyleChange,
  pendingCaptionCount,
  transcribeBusy,
  lastError = null,
  onTranscribe,
  onGenerateCaptions,
  onAcceptCaptions,
  onDiscardCaptions,
  onEditTranscriptSegment,
  onReplaceInTranscript,
  onGenerarProyecto,
  generarProyectoBusy = false,
  hasAiTextKey = true,
  onRemoveSilences,
  removeSilencesBusy = false,
}: Props) {
  const [whisper, setWhisper] = useState<WhisperStatus | null>(null);
  const [ffmpegOk, setFfmpegOk] = useState(true);

  useEffect(() => {
    fetch("/api/status")
      .then(r => r.json())
      .then((s: { whisper?: WhisperStatus; ffmpeg?: FfmpegStatus }) => {
        setWhisper(s.whisper ?? null);
        setFfmpegOk(s.ffmpeg?.available !== false);
      })
      .catch(() => {});
  }, []);

  const hasSource = Boolean(videoFile || clip.props.src || clip.props.serverSrc);
  const segmentCount = transcription?.segmentos.length ?? 0;

  const [findText, setFindText] = useState("");
  const [replaceText, setReplaceText] = useState("");
  const [replaceMsg, setReplaceMsg] = useState("");

  const handleReplaceAll = () => {
    const count = onReplaceInTranscript(findText, replaceText);
    setReplaceMsg(count > 0 ? `${count} cambio${count === 1 ? "" : "s"} aplicado${count === 1 ? "" : "s"}` : "Sin coincidencias");
  };

  const whisperUnavailable = whisper?.available === false;
  const whisperHint = whisperUnavailable
    ? "Whisper no está disponible en esta plataforma (solo macOS Apple Silicon y Windows)."
    : whisper?.downloading
      ? "Descargando modelo Whisper (~465 MB)…"
      : whisper?.modelReady
        ? "Transcripción local · no necesitas API key"
        : "La primera vez descargará el modelo Whisper (~465 MB) en tu equipo";

  return (
    <div className="video-tools-panel">
      <div className="video-tools-header">
        <span className="video-tools-header-icon">💬</span>
        <div>
          <div className="video-tools-header-title">Subtítulos</div>
          <div className="video-tools-header-sub">Transcribe y añade frases a la timeline</div>
        </div>
      </div>

      {!ffmpegOk && <FfmpegNotice context="extraer el audio y transcribir subtítulos" compact />}

      {!hasSource && (
        <p className="field-hint video-tools-warn">
          Sube un vídeo en <strong>➕ Añadir</strong> para generar subtítulos.
        </p>
      )}

      {lastError && (
        <p className="video-tools-error">{lastError}</p>
      )}

      {hasSource && (
        <div className="video-tools-pane">
          <p className="field-hint video-tools-lead">{whisperHint}</p>

          <div className="video-tools-step">
            <span className="video-tools-step-num">1</span>
            <div className="video-tools-step-body">
              <strong>Transcribir el habla</strong>
              <p className="field-hint">Convierte el audio del vídeo en texto con tiempos.</p>
              <button
                type="button"
                className="btn-ia"
                disabled={transcribeBusy || !ffmpegOk || whisperUnavailable}
                onClick={() => void onTranscribe()}
              >
                {transcribeBusy ? <><span className="spin">⟳</span> Transcribiendo…</> : "🎙 Transcribir"}
              </button>
            </div>
          </div>

          {transcription && (
            <details className="ia-details" open={segmentCount > 0}>
              <summary>Texto · {segmentCount} fragmentos</summary>
              {segmentCount > 0 ? (
                <div className="transcript-editor">
                  <div className="transcript-editor-replace">
                    <input
                      type="text"
                      placeholder="Buscar…"
                      value={findText}
                      onChange={e => { setFindText(e.target.value); setReplaceMsg(""); }}
                    />
                    <input
                      type="text"
                      placeholder="Reemplazar con…"
                      value={replaceText}
                      onChange={e => { setReplaceText(e.target.value); setReplaceMsg(""); }}
                    />
                    <button type="button" className="toolbar-btn" disabled={!findText} onClick={handleReplaceAll}>
                      Reemplazar todo
                    </button>
                  </div>
                  {replaceMsg && <span className="field-hint">{replaceMsg}</span>}
                  <p className="field-hint">Corrige errores de reconocimiento; los tiempos no cambian.</p>
                  <div className="transcript-editor-segments">
                    {transcription.segmentos.map((seg, i) => (
                      <div className="transcript-editor-row" key={i}>
                        <span className="transcript-editor-time">{formatTime(seg.inicio)}</span>
                        <input
                          type="text"
                          value={seg.texto}
                          onChange={e => onEditTranscriptSegment(i, e.target.value)}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="ia-transcript">{transcription.texto.slice(0, 800)}{transcription.texto.length > 800 ? "…" : ""}</p>
              )}
            </details>
          )}

          {/*
            Paso 2: elegir estilo y generar — antes el selector de estilo usaba
            `.tpl-btn` (botón-icono cuadrado de tamaño fijo) con etiquetas de dos
            palabras, así que el texto se envolvía dentro de la caja y las dos
            líneas quedaban literalmente superpuestas (bug reportado por el
            usuario). Ahora un control propio (`.video-tools-style-opt`) que
            crece con el contenido.
          */}
          <div className="video-tools-step">
            <span className="video-tools-step-num">2</span>
            <div className="video-tools-step-body">
              <strong>Generar subtítulos</strong>
              <p className="field-hint">Elige el estilo y crea las frases en la timeline.</p>
              <div className="video-tools-style-row">
                {([
                  { id: "words" as const, label: "Palabra a palabra" },
                  { id: "lowerthird" as const, label: "Barra inferior" },
                  { id: "overlay" as const, label: "Frase centrada" },
                ]).map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`video-tools-style-opt ${captionStyle === opt.id ? "active" : ""}`}
                    disabled={!transcription || transcribeBusy}
                    onClick={() => onCaptionStyleChange(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn-ia"
                disabled={!transcription || transcribeBusy || segmentCount === 0}
                onClick={onGenerateCaptions}
              >
                ✨ Generar subtítulos
              </button>
            </div>
          </div>

          {/*
            Herramientas opcionales, deliberadamente FUERA de la numeración 1→2:
            antes "Quitar silencios" tenía el mismo aspecto de tarjeta que los
            pasos numerados pero con un icono en vez de número — leía como un
            "paso 1.5" ambiguo en medio de una secuencia, cuando en realidad es
            una utilidad independiente que no hace falta usar en ningún orden
            concreto. Separado con su propio encabezado de sección.
          */}
          {(onRemoveSilences || onGenerarProyecto) && (
            <div className="video-tools-section-label">Herramientas adicionales</div>
          )}

          {onRemoveSilences && (
            <div className="video-tools-step video-tools-step--extra">
              <span className="video-tools-step-num">✂</span>
              <div className="video-tools-step-body">
                <strong>Quitar silencios</strong>
                <p className="field-hint">Detecta y elimina las pausas mudas del vídeo, cerrando los huecos automáticamente. No hace falta transcribir antes.</p>
                <button
                  type="button"
                  className="btn-ia"
                  disabled={removeSilencesBusy || !ffmpegOk}
                  onClick={() => void onRemoveSilences()}
                >
                  {removeSilencesBusy ? <><span className="spin">⟳</span> Analizando audio…</> : "🔇 Quitar silencios"}
                </button>
              </div>
            </div>
          )}

          {transcription && onGenerarProyecto && (
            <div className="video-tools-step video-tools-step--extra">
              <span className="video-tools-step-num">🚀</span>
              <div className="video-tools-step-body">
                <strong>Proyecto completo con IA</strong>
                <p className="field-hint">Intro, CTA, subtítulos y gráficos sobre el vídeo actual (requiere Claude/OpenAI).</p>
                {!hasAiTextKey && (
                  <p className="field-hint video-tools-warn">Configura Claude u OpenAI en ⚙ Ajustes.</p>
                )}
                <button
                  type="button"
                  className="btn-ia"
                  disabled={!transcription || transcribeBusy || generarProyectoBusy || !hasAiTextKey}
                  onClick={() => void onGenerarProyecto()}
                >
                  {generarProyectoBusy
                    ? <><span className="spin">⟳</span> Generando edición…</>
                    : "🚀 Montar proyecto completo"}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {pendingCaptionCount > 0 && (
        <div className="caption-proposal-banner">
          <div className="caption-proposal-text">
            <strong>{pendingCaptionCount} subtítulos</strong> listos para añadir
          </div>
          <div className="caption-proposal-actions">
            <button type="button" className="btn-export" onClick={onAcceptCaptions}>
              Aceptar en timeline
            </button>
            <button type="button" className="tpl-btn" onClick={onGenerateCaptions}>
              Regenerar
            </button>
            <button type="button" className="tpl-btn" onClick={onDiscardCaptions}>
              Descartar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
