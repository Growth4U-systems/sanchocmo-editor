import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readSseStream } from "./readSse";
import { uploadAssetFile } from "./uploadAsset";
import { IaProviderPicker } from "./IaProviderPicker";
import { IaMediaEngineBanner } from "./IaMediaEngineBanner";
import { IaStyledSelect } from "./IaStyledSelect";
import { MEDIA_PROVIDERS } from "./iaCapabilities";
import { formatAiError } from "./formatAiError";
import { MediaAspectPills } from "./MediaAspectPills";
import { MediaProgressSteps } from "./MediaProgressSteps";
import { MediaUploadZone } from "./MediaUploadZone";
import { MediaHistoryStrip } from "./MediaHistoryStrip";
import { useIaHistory } from "../../hooks/useIaHistory";
import { FPS } from "../../utils/constants";

type MediaHistoryData = { assetUrl: string; assetType: "video" | "image" };

type Provider = "minimax" | "higgsfield";
type Mode = "text2video" | "img2video" | "text2image";

type ModelOption = { id: string; label: string; hint?: string };

type StorageInfo = {
  scope: "project" | "workspace";
  projectDir?: string | null;
};

type LibraryAsset = { name: string; url: string };

const MODE_OPTIONS: Record<Provider, {
  id: Mode;
  label: string;
  hint: string;
  icon: string;
  eta: string;
}[]> = {
  minimax: [
    { id: "text2video", label: "Texto → Vídeo", hint: "Genera un clip desde cero", icon: "🎬", eta: "~1–3 min" },
    { id: "img2video", label: "Imagen → Vídeo", hint: "Anima una imagen existente", icon: "🖼", eta: "~1–2 min" },
  ],
  higgsfield: [
    { id: "text2image", label: "Texto → Imagen", hint: "Flux Pro — alta calidad", icon: "🎨", eta: "~30–90 s" },
    { id: "img2video", label: "Imagen → Vídeo", hint: "DoP — movimiento cinematográfico", icon: "✨", eta: "~1–2 min" },
  ],
};

const PROMPT_PRESETS: Record<Mode, { label: string; prompt: string }[]> = {
  text2video: [
    { label: "Producto", prompt: "Producto premium sobre fondo oscuro, luz de estudio suave, movimiento de cámara lento" },
    { label: "Naturaleza", prompt: "Paisaje cinematográfico al atardecer, nubes dramáticas, cámara aérea suave" },
    { label: "Urbano", prompt: "Calle urbana de noche con neones, lluvia ligera, estilo cyberpunk elegante" },
  ],
  text2image: [
    { label: "Producto", prompt: "Fotografía de producto premium, fondo oscuro, iluminación de estudio, 8K, minimalista" },
    { label: "Retrato", prompt: "Retrato corporativo profesional, luz suave lateral, fondo neutro desenfocado" },
    { label: "Hero", prompt: "Imagen hero para landing educativa, gradiente morado y verde, estilo moderno premium" },
  ],
  img2video: [
    { label: "Dolly in", prompt: "Slow cinematic dolly in, subtle parallax, professional lighting" },
    { label: "Paneo", prompt: "Smooth horizontal pan left to right, gentle motion, film grain" },
    { label: "Zoom", prompt: "Subtle zoom with depth of field, elegant and slow camera movement" },
  ],
};

const STATUS_LABELS: Record<string, string> = {
  queued: "En cola en el proveedor…",
  uploading: "Subiendo imagen al CDN…",
  generating: "Generando con IA…",
  in_progress: "Generando con IA…",
  downloading: "Guardando en tu proyecto…",
  done: "¡Listo!",
};

const MODEL_CATALOG_KEY: Record<Mode, string> = {
  text2video: "minimaxText2Video",
  img2video: "minimaxImg2Video",
  text2image: "higgsfieldText2Image",
};

const PROMPT_TIPS: Record<Mode, string> = {
  text2video: "Incluye sujeto, iluminación, movimiento de cámara y estilo visual.",
  text2image: "Detalla composición, colores, iluminación y mood. Flux responde bien a prompts descriptivos.",
  img2video: "Opcional — describe el movimiento de cámara. Si lo dejas vacío, se usa un movimiento sutil por defecto.",
};

type Props = {
  currentFrame: number;
  onAddAsset: (type: "video" | "image", url: string, atFrame: number) => void;
  /** Evita que una generación de minutos termine guardada en el proyecto equivocado si el usuario cambia de proyecto activo mientras tanto (T10). */
  projectId?: string | null;
};

export function GenerarMediaPanel({ currentFrame, onAddAsset, projectId }: Props) {
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const [provider, setProvider] = useState<Provider>("minimax");
  const [mode, setMode] = useState<Mode>("text2video");
  const [prompt, setPrompt] = useState("");
  const [ratio, setRatio] = useState("16:9");
  const [modelId, setModelId] = useState("");
  const [refFile, setRefFile] = useState<File | null>(null);
  const [refUrl, setRefUrl] = useState<string | null>(null);
  const [refPreview, setRefPreview] = useState<string | null>(null);
  const [pipelineBanner, setPipelineBanner] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [status, setStatus] = useState("");
  const [assetUrl, setAssetUrl] = useState<string | null>(null);
  const [assetType, setAssetType] = useState<"video" | "image">("video");
  const [error, setError] = useState("");
  const [addedFlash, setAddedFlash] = useState(false);
  const [hasMinimax, setHasMinimax] = useState<boolean | null>(null);
  const [hasHiggsfield, setHasHiggsfield] = useState<boolean | null>(null);
  const [minimaxQuotaHint, setMinimaxQuotaHint] = useState<string | null>(null);
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [catalog, setCatalog] = useState<Record<string, ModelOption[]>>({});
  const [activeModels, setActiveModels] = useState<Record<string, string>>({});
  const [libraryImages, setLibraryImages] = useState<LibraryAsset[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);

  const { history, push: pushHistory, clear: clearHistory } = useIaHistory<MediaHistoryData>(6);

  const playheadSec = (currentFrame / FPS).toFixed(1);

  useEffect(() => {
    fetch("/api/status")
      .then(r => r.json())
      .then((s: {
        minimax?: boolean;
        higgsfield?: boolean;
        storage?: StorageInfo;
        minimaxQuota?: { hint?: string | null };
      }) => {
        setHasMinimax(!!s.minimax);
        setHasHiggsfield(!!s.higgsfield);
        setMinimaxQuotaHint(s.minimaxQuota?.hint ?? null);
        if (s.storage) setStorage(s.storage);
      })
      .catch(() => {});

    fetch("/api/ai/models")
      .then(r => r.json())
      .then((d: {
        active?: { mediaProvider?: Provider };
        catalog?: Record<string, ModelOption[]>;
      }) => {
        const mp = d.active?.mediaProvider;
        if (mp === "minimax" || mp === "higgsfield") {
          setProvider(mp);
          setMode(mp === "higgsfield" ? "text2image" : "text2video");
        }
        if (d.catalog) setCatalog(d.catalog);
        if (d.active) setActiveModels(d.active as Record<string, string>);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (hasMinimax === null || hasHiggsfield === null) return;
    if (provider === "minimax" && hasMinimax === false && hasHiggsfield) {
      setProvider("higgsfield");
      setMode("text2image");
    } else if (provider === "higgsfield" && hasHiggsfield === false && hasMinimax) {
      setProvider("minimax");
      setMode("text2video");
    }
  }, [hasMinimax, hasHiggsfield, provider]);

  useEffect(() => {
    if (mode !== "img2video") return;
    setLoadingLibrary(true);
    fetch("/api/assets?type=image")
      .then(r => r.ok ? r.json() : [])
      .then((list: LibraryAsset[]) => setLibraryImages(list.slice(0, 12)))
      .catch(() => setLibraryImages([]))
      .finally(() => setLoadingLibrary(false));
  }, [mode]);

  const modelCatalogKey = useMemo(() => {
    if (mode === "text2image") return "higgsfieldText2Image";
    if (mode === "img2video") return provider === "higgsfield" ? "higgsfieldImg2Video" : "minimaxImg2Video";
    return MODEL_CATALOG_KEY[mode];
  }, [mode, provider]);

  const modelOptions = useMemo(() => catalog[modelCatalogKey] ?? [], [catalog, modelCatalogKey]);

  useEffect(() => {
    const defaultId = activeModels[modelCatalogKey];
    if (defaultId) setModelId(defaultId);
    else if (modelOptions[0]) setModelId(modelOptions[0].id);
  }, [modelCatalogKey, activeModels, modelOptions]);

  const currentModelLabel = modelOptions.find(o => o.id === modelId)?.label
    ?? activeModels[modelCatalogKey];

  const keyMissing = provider === "minimax" ? hasMinimax === false : hasHiggsfield === false;
  const modeMeta = MODE_OPTIONS[provider].find(m => m.id === mode);
  const statusLabel = STATUS_LABELS[status] ?? (busy ? "Procesando…" : "");
  const canGenerate = !busy && !keyMissing && (mode === "img2video" ? !!(refFile || refUrl) : !!prompt.trim());

  const onProviderChange = (p: Provider) => {
    setProvider(p);
    setMode(MODE_OPTIONS[p][0]!.id);
    clearRef();
    setAssetUrl(null);
    setError("");
    setPipelineBanner(false);
  };

  const clearRef = () => {
    setRefFile(null);
    setRefUrl(null);
    setRefPreview(null);
  };

  const pickImage = (file: File) => {
    setRefFile(file);
    setRefUrl(null);
    setRefPreview(URL.createObjectURL(file));
    setAssetUrl(null);
    setPipelineBanner(false);
  };

  const pickImageUrlAsRef = (url: string) => {
    setRefUrl(url);
    setRefFile(null);
    setRefPreview(url);
    setAssetUrl(null);
    setError("");
  };

  const startAnimateFromImage = (url: string) => {
    setProvider("higgsfield");
    setMode("img2video");
    pickImageUrlAsRef(url);
    setPipelineBanner(true);
    setAssetUrl(null);
    if (!prompt.trim()) setPrompt("Slow cinematic dolly in, subtle parallax, professional lighting");
    promptRef.current?.focus();
  };

  const generate = useCallback(async () => {
    if (!prompt.trim() && mode !== "img2video") return;
    if (mode === "img2video" && !refFile && !refUrl) {
      setError("Sube o elige una imagen de referencia");
      return;
    }

    setBusy(true);
    setPct(0);
    setStatus("queued");
    setAssetUrl(null);
    setError("");
    setAddedFlash(false);
    setPipelineBanner(false);

    try {
      let endpoint = "";
      let body: Record<string, unknown> = {};

      if (mode === "text2image") {
        endpoint = "/api/higgsfield/text2image";
        body = { prompt: prompt.trim(), aspectRatio: ratio, model: modelId };
      } else if (mode === "img2video") {
        const imageUrl = refUrl ?? await uploadAssetFile(refFile!, "image");
        endpoint = "/api/media/img2video";
        body = {
          imageUrl,
          prompt: prompt.trim() || "Cinematic subtle motion",
          durationSeconds: 6,
          provider,
          model: modelId,
        };
      } else {
        endpoint = "/api/minimax/text2video";
        body = { prompt: prompt.trim(), aspectRatio: ratio, durationSeconds: 6, model: modelId };
      }

      if (projectId) body.projectId = projectId;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      let url = "";
      let resultType: "video" | "image" = mode === "text2image" ? "image" : "video";
      await readSseStream(res, (p) => {
        if (p.pct !== undefined) setPct(p.pct as number);
        if (p.status) setStatus(String(p.status));
        if (p.assetUrl) url = String(p.assetUrl);
        if (p.type === "image") resultType = "image";
      });

      if (!url) throw new Error("Sin resultado del servidor");
      setAssetUrl(url);
      setAssetType(resultType);
      setStatus("done");

      const label = prompt.trim().slice(0, 42) || modeMeta?.label || "Generación";
      pushHistory({ assetUrl: url, assetType: resultType }, label);
    } catch (e) {
      setError(formatAiError(e instanceof Error ? e.message : "Error al generar"));
      setStatus("");
    } finally {
      setBusy(false);
    }
  }, [mode, prompt, ratio, modelId, refFile, refUrl, provider, modeMeta?.label, pushHistory, projectId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canGenerate) {
        e.preventDefault();
        void generate();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canGenerate, generate]);

  const handleAddToTimeline = () => {
    if (!assetUrl) return;
    onAddAsset(assetType, assetUrl, currentFrame);
    setAddedFlash(true);
    setTimeout(() => setAddedFlash(false), 2200);
  };

  const restoreHistory = (entry: { data: MediaHistoryData }) => {
    setAssetUrl(entry.data.assetUrl);
    setAssetType(entry.data.assetType);
    setError("");
  };

  const providerVendor = provider === "minimax" ? "Hailuo 2.3" : "Flux · DoP";

  return (
    <div className={`ia-media-panel${assetUrl ? " has-result" : ""}`}>
      {/* Cabecera contextual */}
      <div className="ia-media-topbar">
        <div className="ia-media-playhead" title="Posición del playhead">
          <span className="ia-media-playhead-icon">▶</span>
          <span>Frame {currentFrame}</span>
          <span className="ia-media-playhead-sep">·</span>
          <span>{playheadSec}s</span>
        </div>
        {modeMeta && (
          <span className="ia-media-eta" title="Tiempo estimado">
            ⏱ {modeMeta.eta}
          </span>
        )}
      </div>

      {pipelineBanner && (
        <div className="ia-media-pipeline-banner">
          <span>✨</span>
          <div>
            <strong>Pipeline imagen → vídeo</strong>
            <p>La imagen generada se animará con DoP. Ajusta el movimiento y pulsa Generar.</p>
          </div>
        </div>
      )}

      {keyMissing && (
        <div className="ia-media-setup-card">
          <div className="ia-media-setup-icon">🔑</div>
          <div>
            <strong>Conecta {provider === "minimax" ? "MiniMax" : "Higgsfield"}</strong>
            <p>
              Ve a ⚙ Ajustes → IA → API keys
              {provider === "higgsfield" && (
                <> · Formato <code>KEY_ID:KEY_SECRET</code> desde{" "}
                  <a href="https://cloud.higgsfield.ai/" target="_blank" rel="noreferrer" className="ia-cap-link">
                    cloud.higgsfield.ai
                  </a>
                </>
              )}
            </p>
          </div>
        </div>
      )}

      {provider === "minimax" && minimaxQuotaHint && (
        <div className="ia-provider-banner ia-provider-banner--warn">
          <span className="ia-provider-banner-hint">⚠️ {minimaxQuotaHint}</span>
        </div>
      )}

      {storage?.scope === "workspace" && (
        <div className="ia-hint ia-media-storage-hint">
          Sin proyecto abierto — los archivos se guardan en el workspace global.
        </div>
      )}

      <div className="ia-media-layout">
        {/* Columna configuración */}
        <div className="ia-media-config">
          {hasMinimax === false && hasHiggsfield === false ? (
            // Empty-state: sin ningún proveedor de media configurado — tarjetas grandes con contexto.
            <IaProviderPicker
              label="Proveedor"
              hint="Elige según lo que quieras crear"
              value={provider}
              onChange={id => onProviderChange(id as Provider)}
              options={MEDIA_PROVIDERS.map(p => ({
                id: p.id,
                label: p.label,
                vendor: p.id === "minimax" ? "Hailuo" : "Flux / DoP",
                desc: p.modes.join(" · "),
                keyOk: false,
              }))}
            />
          ) : (
            <IaMediaEngineBanner
              provider={provider}
              hasMinimax={hasMinimax}
              hasHiggsfield={hasHiggsfield}
              onChange={onProviderChange}
            />
          )}

          <div className="ia-media-mode-cards" role="radiogroup" aria-label="Modo de generación">
            {MODE_OPTIONS[provider].map(m => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={mode === m.id}
                className={`ia-media-mode-card${mode === m.id ? " active" : ""}`}
                disabled={busy}
                onClick={() => { setMode(m.id); setAssetUrl(null); setError(""); setPipelineBanner(false); }}
              >
                <span className="ia-media-mode-card-icon">{m.icon}</span>
                <span className="ia-media-mode-card-label">{m.label}</span>
                <span className="ia-media-mode-card-hint">{m.hint}</span>
                <span className="ia-media-mode-card-eta">{m.eta}</span>
              </button>
            ))}
          </div>

          {mode !== "img2video" && (
            <MediaAspectPills value={ratio} onChange={setRatio} disabled={busy} />
          )}

          {mode === "img2video" && (
            <MediaUploadZone
              preview={refPreview}
              libraryImages={libraryImages}
              loadingLibrary={loadingLibrary}
              disabled={busy}
              onPickFile={pickImage}
              onPickUrl={pickImageUrlAsRef}
              onClear={clearRef}
            />
          )}

          <div className="ia-field-block ia-media-prompt-block">
            <div className="ia-media-prompt-head">
              <span className="ia-field-label">
                {mode === "img2video" ? "Movimiento" : "Prompt"}
              </span>
              {mode !== "img2video" && (
                <span className={`ia-media-prompt-count${prompt.length > 400 ? " warn" : ""}`}>
                  {prompt.length} caracteres
                </span>
              )}
            </div>
            <p className="ia-media-prompt-tip">{PROMPT_TIPS[mode]}</p>
            <div className="ia-quick-presets">
              {PROMPT_PRESETS[mode].map(p => (
                <button
                  key={p.label}
                  type="button"
                  className={`ia-quick-preset${prompt === p.prompt ? " active" : ""}`}
                  disabled={busy}
                  onClick={() => setPrompt(p.prompt)}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <textarea
              ref={promptRef}
              className="ia-textarea ia-media-textarea"
              value={prompt}
              onChange={e => setPrompt(e.target.value)}
              placeholder={mode === "img2video"
                ? "Movimiento de cámara (opcional)…"
                : "Ej: producto premium, fondo oscuro, luz lateral suave, estilo editorial…"}
              rows={4}
              disabled={busy}
            />
            <span className="ia-media-kbd-hint">
              <kbd>⌘</kbd>+<kbd>Enter</kbd> para generar
            </span>
          </div>

          <details className="ia-media-advanced">
            <summary>Modelo y opciones avanzadas</summary>
            <div className="ia-media-advanced-body">
              {modelOptions.length > 0 && (
                <IaStyledSelect
                  label="Modelo"
                  hint={providerVendor}
                  value={modelId}
                  options={modelOptions.map(o => ({ id: o.id, label: o.label, hint: o.hint }))}
                  onChange={setModelId}
                />
              )}
              {currentModelLabel && (
                <p className="ia-mode-help">
                  Activo: <strong>{currentModelLabel}</strong>
                  {provider === "higgsfield" && mode === "img2video" && (
                    <> · La imagen local se sube al CDN automáticamente</>
                  )}
                </p>
              )}
            </div>
          </details>

          {busy && (
            <MediaProgressSteps status={status} pct={pct} statusLabel={statusLabel} />
          )}

          <div className="ia-media-actions">
            <button
              type="button"
              className="btn-ia ia-media-generate-btn"
              onClick={() => void generate()}
              disabled={!canGenerate}
            >
              {busy
                ? <><span className="spin">⟳</span> Generando…</>
                : <>{modeMeta?.icon ?? "🎬"} Generar</>}
            </button>
            {assetUrl && !busy && (
              <button type="button" className="btn-ia btn-ia-compact ia-media-regen-btn" onClick={() => void generate()}>
                ↻ Regenerar
              </button>
            )}
          </div>

          {error && <div className="ia-error">{error}</div>}
        </div>

        {/* Columna resultado */}
        <div className="ia-media-preview-col">
          {assetUrl ? (
            <div className={`ia-media-result${addedFlash ? " added-flash" : ""}`}>
              <div className="ia-media-result-header">
                <span className="ia-block-badge">{assetType === "image" ? "Imagen" : "Vídeo"}</span>
                <span className="ia-media-result-meta">Generado · listo para el timeline</span>
              </div>
              <div className="ia-media-result-preview">
                {assetType === "image"
                  ? <img src={assetUrl} alt="Resultado generado" />
                  : <video src={assetUrl} controls playsInline autoPlay muted />}
              </div>
              <div className="ia-media-result-actions">
                <button
                  type="button"
                  className={`btn-ia ia-media-add-btn${addedFlash ? " success" : ""}`}
                  onClick={handleAddToTimeline}
                >
                  {addedFlash ? "✓ Añadido al timeline" : "+ Añadir al timeline"}
                </button>
                {assetType === "image" && hasHiggsfield !== false && (
                  <button
                    type="button"
                    className="btn-ia btn-ia-compact"
                    onClick={() => startAnimateFromImage(assetUrl)}
                    disabled={busy}
                  >
                    ✨ Animar con DoP
                  </button>
                )}
                <button
                  type="button"
                  className="btn-ia btn-ia-compact"
                  onClick={() => { setAssetUrl(null); setPct(0); setStatus(""); setAddedFlash(false); }}
                >
                  Descartar
                </button>
              </div>
            </div>
          ) : (
            <div className="ia-media-empty-preview">
              <div className="ia-media-empty-icon">{modeMeta?.icon ?? "🌊"}</div>
              <strong>Vista previa</strong>
              <p>El resultado aparecerá aquí. Se insertará en el frame <strong>{currentFrame}</strong> ({playheadSec}s).</p>
              {!keyMissing && (
                <span className="ia-media-empty-hint">
                  {mode === "text2image"
                    ? "Flux Pro genera imágenes de alta calidad para B-roll o thumbnails."
                    : mode === "img2video"
                      ? "Sube una imagen o elige una de tu biblioteca."
                      : "Describe la escena con detalle para mejores resultados."}
                </span>
              )}
            </div>
          )}

          <MediaHistoryStrip
            items={history}
            activeUrl={assetUrl}
            onSelect={restoreHistory}
            onClear={clearHistory}
          />
        </div>
      </div>
    </div>
  );
}
