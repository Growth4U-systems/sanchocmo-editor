import { useEffect, useRef, useState } from "react";
import { ZoomEditor } from "./ZoomEditor";
import type { LayerEase } from "../../compositions/motionLayers";
import { EASE_OPTIONS, easeFromOptionId, easeOptionId } from "../utils/easeOptions";
import { EaseEditor } from "./EaseEditor";
import { LayersEditor } from "./LayersEditor";
import type { Clip, ClipTransform } from "../../compositions/DynamicSequence";
import type { AnimatableTransformPath } from "../../compositions/keyframeResolve";
import {
  CLIP_META,
  DEFAULT_TRANSFORM,
  DEFAULT_TRANSFORMS,
  getClipTransform,
} from "../../registry";
import { FPS, MIN_CLIP_FRAMES } from "../utils/constants";
import { UnifiedElementEditor } from "./UnifiedElementEditor";
import { AudioMixerPanel } from "./AudioMixerPanel";
import type { CaptionStyle, TranscribeSegment } from "../utils/captions";
import { InspectorFields } from "./EditorFields";
import { getVideoDurationFromUrl } from "../utils/videoUtils";
import { computeVideoTrimInfo, formatSec } from "../utils/videoTrimInfo";
import {
  getLocalFrame,
  hasKeyframeNear,
  countTransformKeyframes,
  hasAnyKeyframeNear,
  getKeyframeEasingAt,
} from "../utils/keyframes";

type Props = {
  clip: Clip | null;
  currentFrame?: number;
  /** Capa pedida desde el lienzo (doble clic sobre un elemento del diseño). */
  focusedLayer?: { target: string; at: number } | null;
  /** Dirección de arte del proyecto y su cambio (se muestra junto a las capas animadas). */
  motionStyleId?: string;
  onChangeMotionStyle?: (id: string) => void;
  onChangeProp: (id: string, k: string, v: unknown) => void;
  onChangeProps?: (id: string, patch: Record<string, unknown>) => void;
  onChangeTime: (id: string, startFrame: number, durationFrames: number) => void;
  onChangeTransform: (id: string, patch: Partial<ClipTransform>) => void;
  onToggleTransformKeyframe?: (id: string, path: AnimatableTransformPath, localFrame: number, value: number) => void;
  onSetKeyframeEasing?: (id: string, localFrame: number, easing: LayerEase) => void;
  onDelete: (id: string) => void;
  /** Abre el chat de IA con este clip como contexto. */
  onAskAi?: (id: string) => void;
  videoFile: File | null;
  serverVideoUrl: string | null;
  onUploadVideo: (file: File) => void;
  onSaveAsCustom?: () => void;
  onAnimateWithAI?: (clip: Clip, prompt: string, onProgress?: (pct: number) => void) => Promise<void>;
  onOpenDesign?: () => void;
  onApplyDesignCode?: (id: string, props: Record<string, unknown>, transform?: ClipTransform) => void;
  transcription?: { texto: string; segmentos: TranscribeSegment[] } | null;
  captionStyle?: CaptionStyle;
  onCaptionStyleChange?: (style: CaptionStyle) => void;
  pendingCaptionCount?: number;
  transcribeBusy?: boolean;
  onTranscribeVideo?: () => void;
  onGenerateCaptions?: () => void;
  onAcceptCaptions?: () => void;
  onDiscardCaptions?: () => void;
  hasVideoClip?: boolean;
  onFocusVideoAudio?: () => void;
  onFocusAudioPanel?: () => void;
};

const EMPTY_FALLBACK_META = {
  label: "", icon: "?", cssClass: "seg-overlay",
  defaultDuration: 90, defaultProps: {}, fields: [],
};

export function Inspector({
  clip, currentFrame = 0, focusedLayer, motionStyleId, onChangeMotionStyle, onChangeProp, onChangeProps, onChangeTime, onChangeTransform,
  onToggleTransformKeyframe, onSetKeyframeEasing, onDelete, onAskAi,
  videoFile, serverVideoUrl, onUploadVideo,
  onSaveAsCustom, onAnimateWithAI, onOpenDesign, onApplyDesignCode,
  hasVideoClip = false, onFocusVideoAudio, onFocusAudioPanel,
}: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [showTransform, setShowTransform] = useState(false);
  const [boxCurveOpen, setBoxCurveOpen] = useState(false);
  const [showTiming, setShowTiming] = useState(false);
  const [animBusy, setAnimBusy] = useState(false);
  const [animPct, setAnimPct] = useState(0);
  const [animPrompt, setAnimPrompt] = useState("Cinematic motion, subtle camera movement");
  const [sourceDurationSec, setSourceDurationSec] = useState<number | null>(null);

  useEffect(() => {
    if (!clip || clip.type !== "video") {
      setSourceDurationSec(null);
      return;
    }
    const src = String(clip.props.serverSrc || clip.props.src || "");
    if (!src) {
      setSourceDurationSec(null);
      return;
    }
    let cancelled = false;
    void getVideoDurationFromUrl(src)
      .then(sec => { if (!cancelled && Number.isFinite(sec)) setSourceDurationSec(sec); })
      .catch(() => { if (!cancelled) setSourceDurationSec(null); });
    return () => { cancelled = true; };
    // Deps acotadas a propósito: solo debe re-medir cuando cambia el clip de vídeo o su fuente, no en cada edición de props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip?.id, clip?.type, clip?.props.src, clip?.props.serverSrc]);

  if (!clip) {
    return (
      <div className="inspector-empty">
        <div className="inspector-empty-icon">{hasVideoClip ? "🔊" : "◇"}</div>
        <p>{hasVideoClip ? "Audio del vídeo" : "Selecciona un clip en la timeline"}</p>
        <span className="inspector-empty-hint">
          {hasVideoClip ? (
            <>Ajusta volumen en la pestaña <strong>🔊 Audio</strong> del panel izquierdo o selecciona el clip de vídeo.</>
          ) : (
            <>Haz clic en un bloque abajo, o añade clips desde <strong>➕ Añadir</strong> en el panel izquierdo.</>
          )}
        </span>
        {hasVideoClip && (onFocusAudioPanel ?? onFocusVideoAudio) && (
          <button type="button" className="btn-ia inspector-empty-action" onClick={onFocusAudioPanel ?? onFocusVideoAudio}>
            Ir a Audio
          </button>
        )}
      </div>
    );
  }

  const meta = CLIP_META[clip.type] ?? { ...EMPTY_FALLBACK_META, label: clip.type };
  const startSec = (clip.startFrame / FPS).toFixed(2);
  const durSec = (clip.durationFrames / FPS).toFixed(2);
  const transform = getClipTransform(clip);
  const hasTransform = transform !== null;
  const setTransform = (patch: Partial<ClipTransform>) => onChangeTransform(clip.id, patch);
  const isVideo = clip.type === "video";
  const isAudio = clip.type === "audio";
  const showAudioMixer = isVideo || isAudio;

  const volume = Number(clip.props.volume ?? 1);
  const muted = !!clip.props.muted;
  const localFrame = getLocalFrame(clip, currentFrame);
  const kfCount = countTransformKeyframes(clip);
  const kfAtPlayhead = hasAnyKeyframeNear(clip, localFrame);
  const kfEasing = getKeyframeEasingAt(clip, localFrame);

  const KfBtn = ({ path, value }: { path: AnimatableTransformPath; value: number }) => {
    if (!onToggleTransformKeyframe || clip.locked) return null;
    const active = hasKeyframeNear(clip, path, localFrame);
    return (
      <button
        type="button"
        className={`kf-toggle ${active ? "active" : ""}`}
        title={active ? "Quitar keyframe en playhead" : "Añadir keyframe en playhead"}
        onClick={() => onToggleTransformKeyframe(clip.id, path, localFrame, value)}
      >
        ◆
      </button>
    );
  };

  const trimInfo = isVideo ? computeVideoTrimInfo(clip, sourceDurationSec) : null;

  return (
    <div className="inspector">
      <div className="inspector-header">
        <span className="inspector-icon">{meta.icon}</span>
        <div style={{ flex: 1 }}>
          <div className="inspector-type">{meta.label}</div>
          {isVideo && !clip.locked && (
            <div className="inspector-sub">Audio enlazado a la pista «Audio · vídeo»</div>
          )}
          {clip.locked && <div className="inspector-sub">Bloqueado</div>}
        </div>
        {!clip.locked && onAskAi && (
          <button type="button" className="inspector-design-btn" onClick={() => onAskAi(clip.id)} title="Pedir un cambio a la IA sobre este clip">
            ✨ Pedir a la IA
          </button>
        )}
        {!clip.locked && onOpenDesign && meta.fields.length > 0 && !isVideo && (
          <button type="button" className="inspector-design-btn" onClick={onOpenDesign} title="Editor ampliado">
            ✎ Diseñar
          </button>
        )}
        {!clip.locked && (
          <button className="inspector-delete" onClick={() => onDelete(clip.id)} title="Eliminar">✕</button>
        )}
      </div>

      {showAudioMixer && !clip.locked && (
        <div className="r-section inspector-audio-section">
          <AudioMixerPanel
            title={isVideo ? "Audio del vídeo" : "Pista de audio"}
            subtitle={isVideo ? "Controla el volumen del clip principal" : String(clip.props.src ?? "").split("/").pop() || undefined}
            volume={volume}
            muted={muted}
            onVolumeChange={v => onChangeProp(clip.id, "volume", v)}
            onMutedChange={m => onChangeProp(clip.id, "muted", m)}
            fadeIn={Number(clip.props.fadeIn ?? 0)}
            fadeOut={Number(clip.props.fadeOut ?? 0)}
            onFadeInChange={isAudio ? v => onChangeProp(clip.id, "fadeIn", v) : undefined}
            onFadeOutChange={isAudio ? v => onChangeProp(clip.id, "fadeOut", v) : undefined}
            showFades={isAudio}
          />
        </div>
      )}

      {isVideo && onFocusVideoAudio && (
        <div className="r-section video-inspector-hint">
          <p className="field-hint">
            Subtítulos con Whisper local (sin API key) en pestaña <strong>💬 Subtítulos</strong>.
          </p>
          <button type="button" className="tpl-btn" style={{ width: "100%" }} onClick={onFocusVideoAudio}>
            Ir a Subtítulos →
          </button>
        </div>
      )}

      {meta.fields.length > 0 && !clip.locked && !isVideo && !isAudio && (
        <UnifiedElementEditor
          clip={clip}
          meta={meta}
          transform={transform}
          hasTransform={hasTransform}
          defaultTransform={DEFAULT_TRANSFORMS[clip.type] ?? DEFAULT_TRANSFORM}
          onChangeProp={(k, v) => onChangeProp(clip.id, k, v)}
          onChangeProps={onChangeProps ? (patch) => onChangeProps(clip.id, patch) : undefined}
          onChangeTransform={setTransform}
          onResetTransform={() => setTransform(DEFAULT_TRANSFORMS[clip.type] ?? DEFAULT_TRANSFORM)}
          onApplyDesignCode={onApplyDesignCode
            ? (p, t) => onApplyDesignCode(clip.id, p, t)
            : undefined}
          showTransformEditor={false}
        />
      )}

      {isVideo && (
        <details className="r-section inspector-details" open>
          <summary>Recorte y archivo</summary>
          {trimInfo && (
            <div className="video-trim-info">
              <div className="video-trim-row">
                <span>Fuente</span>
                <strong>{sourceDurationSec != null ? formatSec(sourceDurationSec) : "…"}</strong>
              </div>
              <div className="video-trim-row">
                <span>Recorte inicio</span>
                <strong>{formatSec(trimInfo.startAtSec)}</strong>
              </div>
              <div className="video-trim-row">
                <span>En timeline</span>
                <strong>{formatSec(trimInfo.timelineDurationSec)} @ {trimInfo.playbackRate.toFixed(2)}×</strong>
              </div>
              <div className="video-trim-row">
                <span>Archivo usado</span>
                <strong>{formatSec(trimInfo.startAtSec)} → {formatSec(trimInfo.sourceEndSec ?? trimInfo.startAtSec + trimInfo.sourceUsedSec)}</strong>
              </div>
            </div>
          )}
          <InspectorFields
            clip={clip}
            meta={{ ...meta, fields: meta.fields.filter(f => f.key !== "volume") }}
            onChangeProp={(k, v) => onChangeProp(clip.id, k, v)}
          />
          <div className="r-section" style={{ paddingTop: 0 }}>
            <div className="upload-zone" onClick={() => fileRef.current?.click()}>
              <span className="upload-icon">🎬</span>
              <p className="upload-text">
                {videoFile
                  ? <strong style={{ color: "var(--accent)" }}>{videoFile.name}</strong>
                  : <><strong>Cambiar vídeo</strong></>}
              </p>
              <input ref={fileRef} type="file" accept="video/*" hidden
                onChange={e => e.target.files?.[0] && onUploadVideo(e.target.files[0])} />
            </div>
            {serverVideoUrl && <p className="field-hint" style={{ color: "var(--accent)" }}>✓ Listo para exportar</p>}
          </div>
        </details>
      )}

      {isAudio && clip.props.src && (
        <div className="r-section">
          <p className="field-hint">Archivo: {String(clip.props.src).split("/").pop()}</p>
        </div>
      )}

      {isVideo && <ZoomEditor clip={clip} localFrame={localFrame} onChange={zooms => onChangeProp(clip.id, "zooms", zooms)} />}

      <LayersEditor clip={clip} localFrame={localFrame} onChange={layers => onChangeProp(clip.id, "layers", layers)}
        focusedLayer={focusedLayer} motionStyleId={motionStyleId} onChangeMotionStyle={onChangeMotionStyle} />

      {hasTransform && transform && (
        <details className="r-section inspector-details" open={showTransform}
          onToggle={e => setShowTransform((e.target as HTMLDetailsElement).open)}>
          <summary>Posición en pantalla (timeline){kfCount > 0 ? ` · ${kfCount} ◆` : ""}</summary>
          {kfAtPlayhead && onSetKeyframeEasing && !clip.locked && (
            <div className="field-row kf-easing-row">
              <div className="field">
                <label>Curva al siguiente ◆</label>
                <select
                  className="kf-easing-select"
                  value={easeOptionId(kfEasing)}
                  onChange={e => {
                    const ease = easeFromOptionId(e.target.value);
                    if (ease) onSetKeyframeEasing(clip.id, localFrame, ease);
                  }}
                >
                  {easeOptionId(kfEasing) === "custom" && <option value="custom">A medida</option>}
                  {EASE_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                <button type="button" className={`tpl-btn${boxCurveOpen ? " primary" : ""}`} aria-expanded={boxCurveOpen} style={{ marginTop: 6 }}
                  onClick={() => setBoxCurveOpen(o => !o)}>✎ Editar curva a mano</button>
                {boxCurveOpen && <EaseEditor ease={kfEasing} onChange={ease => onSetKeyframeEasing(clip.id, localFrame, ease)} />}
              </div>
            </div>
          )}
          <div className="field-row">
            <div className="field field-with-kf">
              <label>Opacidad</label>
              <div className="field-kf-row">
                <input type="range" min={0} max={100} value={Math.round(transform.opacity * 100)}
                  onChange={e => onChangeTransform(clip.id, { opacity: +e.target.value / 100 })} />
                <KfBtn path="transform.opacity" value={transform.opacity} />
              </div>
            </div>
          </div>
          <div className="inspector-transform-btns">
            <button type="button" className="tpl-btn" onClick={() => setTransform({ x: 50, y: 50 })}>Centrar</button>
            <button type="button" className="tpl-btn" onClick={() => setTransform({ x: 50, y: 50, w: 100, h: 100 })}>Pantalla completa</button>
            <button type="button" className="tpl-btn" onClick={() => setTransform(DEFAULT_TRANSFORMS[clip.type] ?? DEFAULT_TRANSFORM)}>Reset</button>
          </div>
          <details className="inspector-details-nested">
            <summary>Movimiento (entrada / salida)</summary>
            <div className="field">
              <label>Preset</label>
              <select value={String(clip.props.motion ?? "")} onChange={e => onChangeProp(clip.id, "motion", e.target.value || undefined)}>
                <option value="">Sin preset</option>
                <option value="hero">Hero (titulares)</option>
                <option value="lower-third">Lower third (rótulos)</option>
                <option value="kpi">KPI (datos)</option>
                <option value="panel">Panel lateral</option>
                <option value="cta">CTA</option>
                <option value="soft">Suave</option>
              </select>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Entrada</label>
                <select value={String(clip.props.entrada ?? "")} onChange={e => onChangeProp(clip.id, "entrada", e.target.value || undefined)}>
                  <option value="">Del bloque (por defecto)</option>
                  <option value="fade">Fundido</option>
                  <option value="fade-up">Fundido subiendo</option>
                  <option value="fade-down">Fundido bajando</option>
                  <option value="slide-left">Deslizar ←</option>
                  <option value="slide-right">Deslizar →</option>
                  <option value="scale-in">Escala</option>
                  <option value="pop">Pop</option>
                  <option value="none">Sin entrada</option>
                </select>
              </div>
              <div className="field">
                <label>Salida</label>
                <select value={String(clip.props.salida ?? "")} onChange={e => onChangeProp(clip.id, "salida", e.target.value || undefined)}>
                  <option value="">Del bloque (por defecto)</option>
                  <option value="fade">Fundido</option>
                  <option value="fade-up">Fundido subiendo</option>
                  <option value="fade-down">Fundido bajando</option>
                  <option value="slide-left">Deslizar ←</option>
                  <option value="slide-right">Deslizar →</option>
                  <option value="scale-out">Escala</option>
                  <option value="none">Sin salida</option>
                </select>
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Retardo entrada (s)</label>
                <input type="number" min={0} max={10} step={0.1} value={Number(clip.props.delayEntrada ?? 0)}
                  onChange={e => onChangeProp(clip.id, "delayEntrada", +e.target.value || 0)} />
              </div>
              <div className="field">
                <label>Duración entrada (s)</label>
                <input type="number" min={0.1} max={3} step={0.1} value={Number(clip.props.duracionEntrada ?? 0.45)}
                  onChange={e => onChangeProp(clip.id, "duracionEntrada", +e.target.value || 0.45)} />
              </div>
            </div>
          </details>
          <details className="inspector-details-nested">
            <summary>Ajuste fino (X, Y, tamaño, rotación)</summary>
            <div className="field-row">
              <div className="field field-with-kf">
                <label>X %</label>
                <div className="field-kf-row">
                  <input type="number" min={0} max={100} step={1} value={Math.round(transform.x)} onChange={e => setTransform({ x: +e.target.value })} />
                  <KfBtn path="transform.x" value={transform.x} />
                </div>
              </div>
              <div className="field field-with-kf">
                <label>Y %</label>
                <div className="field-kf-row">
                  <input type="number" min={0} max={100} step={1} value={Math.round(transform.y)} onChange={e => setTransform({ y: +e.target.value })} />
                  <KfBtn path="transform.y" value={transform.y} />
                </div>
              </div>
            </div>
            <div className="field-row">
              <div className="field field-with-kf">
                <label>Ancho %</label>
                <div className="field-kf-row">
                  <input type="number" min={10} max={100} value={Math.round(transform.w)} onChange={e => setTransform({ w: +e.target.value })} />
                  <KfBtn path="transform.w" value={transform.w} />
                </div>
              </div>
              <div className="field field-with-kf">
                <label>Alto %</label>
                <div className="field-kf-row">
                  <input type="number" min={10} max={100} value={Math.round(transform.h)} onChange={e => setTransform({ h: +e.target.value })} />
                  <KfBtn path="transform.h" value={transform.h} />
                </div>
              </div>
            </div>
            <div className="field field-with-kf">
              <label>Rotación °</label>
              <div className="field-kf-row">
                <input type="number" min={-180} max={180} value={transform.rotation} onChange={e => setTransform({ rotation: +e.target.value })} />
                <KfBtn path="transform.rotation" value={transform.rotation} />
              </div>
            </div>
          </details>
        </details>
      )}

      <details className="r-section inspector-details" open={showTiming}
        onToggle={e => setShowTiming((e.target as HTMLDetailsElement).open)}>
        <summary>Tiempo y pista · {startSec}s → {(+startSec + +durSec).toFixed(1)}s</summary>
        <div className="field-row">
          <div className="field">
            <label>Inicio (seg)</label>
            <input type="number" min={0} step={0.1} value={startSec}
              onChange={e => onChangeTime(clip.id, Math.round(+e.target.value * FPS), clip.durationFrames)} />
          </div>
          <div className="field">
            <label>Duración (seg)</label>
            <input type="number" min={0.1} step={0.1} value={durSec}
              onChange={e => onChangeTime(clip.id, clip.startFrame, Math.max(MIN_CLIP_FRAMES, Math.round(+e.target.value * FPS)))} />
          </div>
        </div>
        <div className="field">
          <label>Pista</label>
          <input type="number" min={0} max={10} value={clip.track}
            onChange={e => onChangeProp(clip.id, "__track", +e.target.value)} />
        </div>
      </details>

      {onAnimateWithAI && clip.type === "imageoverlay" && !clip.locked && (
        <div className="r-section">
          <label className="field-hint" style={{ display: "block", marginBottom: 4 }}>Movimiento (prompt)</label>
          <input
            type="text"
            className="ia-block-input"
            value={animPrompt}
            onChange={e => setAnimPrompt(e.target.value)}
            disabled={animBusy}
            placeholder="Ej: subtle parallax, soft zoom in"
            style={{ marginBottom: 8, width: "100%" }}
          />
          <button
            type="button"
            className="btn-ia"
            disabled={animBusy}
            onClick={async () => {
              setAnimBusy(true); setAnimPct(0);
              try {
                await onAnimateWithAI(clip, animPrompt.trim() || "Cinematic subtle motion", pct => setAnimPct(pct));
              } finally {
                setAnimBusy(false); setAnimPct(0);
              }
            }}
          >
            {animBusy
              ? <><span className="spin">⟳</span> Animando{animPct > 0 ? ` ${animPct}%` : "…"}</>
              : "🎬 Animar con IA"}
          </button>
          {animBusy && (
            <div style={{ height: 3, background: "var(--surface)", borderRadius: 2, marginTop: 6, overflow: "hidden" }}>
              <div style={{
                width: animPct > 0 ? `${animPct}%` : "40%",
                height: "100%", background: "var(--primary)", borderRadius: 2,
                transition: "width 0.5s",
                animation: animPct > 0 ? "none" : "progress-indeterminate 1.5s ease-in-out infinite",
              }} />
            </div>
          )}
          {!animBusy && <p className="field-hint" style={{ marginTop: 4 }}>Convierte esta imagen en vídeo (MiniMax o Higgsfield según Ajustes → IA)</p>}
        </div>
      )}

      {onSaveAsCustom && !clip.locked && (
        <div className="r-section">
          <button type="button" className="btn-ia" onClick={onSaveAsCustom}>
            ★ Guardar en Mis elementos
          </button>
        </div>
      )}

      {clip.locked && (
        <p className="field-hint" style={{ padding: "8px 14px" }}>🔒 Bloqueado — clic derecho para desbloquear</p>
      )}
    </div>
  );
}
