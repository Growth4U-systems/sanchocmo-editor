import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readSseStream } from "./readSse";
import { IaStyledSelect } from "./IaStyledSelect";
import { formatAiError } from "./formatAiError";
import { MediaAspectPills } from "./MediaAspectPills";
import { MediaProgressSteps } from "./MediaProgressSteps";
import { MediaHistoryStrip } from "./MediaHistoryStrip";
import { useIaHistory } from "../../hooks/useIaHistory";
import { FPS } from "../../utils/constants";

type MediaHistoryData = { assetUrl: string; assetType: "video" | "image" };

type Avatar = {
  id: string;
  name: string;
  type: string;
  previewImageUrl: string | null;
  defaultVoiceId: string | null;
  engines: string[];
};

type Voice = {
  id: string;
  name: string;
  language: string | null;
  gender: string | null;
  previewAudioUrl: string | null;
};

type Ownership = "private" | "public";

/** Vídeo encargado a HeyGen cuya descarga no llegó a completarse (espera cortada o recarga). */
type Pending = { videoId: string; projectId: string | null; label: string };

type Prefs = { avatarId?: string; voiceId?: string; ownership?: Ownership; voiceType?: Ownership; language?: string };

const PREFS_KEY = "aieditor-heygen-prefs";
const PENDING_KEY = "aieditor-heygen-pending";
/** Ritmo medio de locución (~150 palabras/min) para estimar la duración antes de gastar créditos. */
const CHARS_PER_SECOND = 15;

const LANGUAGES = [
  { id: "Spanish", label: "Español" },
  { id: "English", label: "Inglés" },
  { id: "Portuguese", label: "Portugués" },
  { id: "French", label: "Francés" },
  { id: "German", label: "Alemán" },
  { id: "Italian", label: "Italiano" },
  { id: "", label: "Todos los idiomas" },
];

const RESOLUTIONS = [
  { id: "", label: "Automática", hint: "La de tu plan" },
  { id: "720p", label: "720p" },
  { id: "1080p", label: "1080p" },
  { id: "4k", label: "4K" },
];

const ENGINE_LABELS: Record<string, string> = {
  avatar_iii: "Avatar III — el más económico",
  avatar_iv: "Avatar IV — más expresivo, varias veces más caro",
  avatar_v: "Avatar V — máxima fidelidad, varias veces más caro",
};
/** Sin motor, HeyGen usa Avatar IV. Se elige por defecto el más barato que admita el avatar. */
const CHEAPEST_ENGINE = "avatar_iii";

const STATUS_LABELS: Record<string, string> = {
  queued: "En cola en HeyGen…",
  generating: "HeyGen está generando el avatar…",
  downloading: "Guardando en tu proyecto…",
  done: "¡Listo!",
};

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch { /* almacenamiento no disponible */ }
}

function ratioFor(size?: { width: number; height: number }): string {
  if (!size) return "16:9";
  if (size.height > size.width) return "9:16";
  if (size.height === size.width) return "1:1";
  return "16:9";
}

async function fetchPage<T>(url: string): Promise<{ items: T[]; nextToken: string | null }> {
  const res = await fetch(url);
  const data = await res.json() as { items?: T[]; nextToken?: string | null; error?: string };
  if (!res.ok) throw new Error(data.error ?? "Error al consultar HeyGen");
  return { items: data.items ?? [], nextToken: data.nextToken ?? null };
}

type Props = {
  currentFrame: number;
  onAddAsset: (type: "video" | "image", url: string, atFrame: number) => void;
  /** Evita que una generación de minutos termine guardada en el proyecto equivocado si el usuario cambia de proyecto activo mientras tanto (T10). */
  projectId?: string | null;
  renderSize?: { width: number; height: number };
};

export function AvatarPanel({ currentFrame, onAddAsset, projectId, renderSize }: Props) {
  const prefs = useRef<Prefs>(readJson<Prefs>(PREFS_KEY) ?? {}).current;
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [hasKey, setHasKey] = useState<boolean | null>(null);
  const [ownership, setOwnership] = useState<Ownership>(prefs.ownership ?? "private");
  const [avatars, setAvatars] = useState<Avatar[]>([]);
  const [avatarsToken, setAvatarsToken] = useState<string | null>(null);
  const [avatarsLoading, setAvatarsLoading] = useState(false);
  const [avatarsNote, setAvatarsNote] = useState("");
  const [avatarId, setAvatarId] = useState(prefs.avatarId ?? "");

  const [voiceType, setVoiceType] = useState<Ownership>(prefs.voiceType ?? "public");
  const [language, setLanguage] = useState(prefs.language ?? "Spanish");
  const [voices, setVoices] = useState<Voice[]>([]);
  const [voicesLoading, setVoicesLoading] = useState(false);
  const [voiceId, setVoiceId] = useState(prefs.voiceId ?? "");
  /** La voz la eligió el usuario: no se sustituye por la propia del avatar al cambiar de avatar. */
  const voiceTouched = useRef(!!prefs.voiceId);

  const [script, setScript] = useState("");
  const [ratio, setRatio] = useState(() => ratioFor(renderSize));
  const [resolution, setResolution] = useState("");
  const [speed, setSpeed] = useState(1);
  const [engine, setEngine] = useState("");
  const [useBackground, setUseBackground] = useState(false);
  const [backgroundColor, setBackgroundColor] = useState("#00b140");

  const [busy, setBusy] = useState(false);
  const [pct, setPct] = useState(0);
  const [status, setStatus] = useState("");
  const [assetUrl, setAssetUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [addedFlash, setAddedFlash] = useState(false);
  const [pending, setPending] = useState<Pending | null>(() => readJson<Pending>(PENDING_KEY));

  const { history, push: pushHistory, clear: clearHistory } = useIaHistory<MediaHistoryData>(6);

  const playheadSec = (currentFrame / FPS).toFixed(1);
  const selectedAvatar = avatars.find(a => a.id === avatarId) ?? null;
  const selectedVoice = voices.find(v => v.id === voiceId) ?? null;
  const estimatedSec = Math.max(1, Math.round(script.trim().length / CHARS_PER_SECOND / speed));

  useEffect(() => {
    fetch("/api/status")
      .then(r => r.json())
      .then((s: { heygen?: boolean; heygenMock?: boolean }) => setHasKey(!!(s.heygen || s.heygenMock)))
      .catch(() => setHasKey(false));
  }, []);

  useEffect(() => {
    writeJson(PREFS_KEY, { avatarId, voiceId, ownership, voiceType, language } satisfies Prefs);
  }, [avatarId, voiceId, ownership, voiceType, language]);

  const loadAvatars = useCallback(async (own: Ownership, token?: string) => {
    setAvatarsLoading(true);
    setAvatarsNote("");
    try {
      const page = await fetchPage<Avatar>(
        `/api/heygen/avatars?ownership=${own}${token ? `&token=${encodeURIComponent(token)}` : ""}`,
      );
      setAvatars(prev => token ? [...prev, ...page.items] : page.items);
      setAvatarsToken(page.nextToken);
      if (!token && page.items.length === 0 && own === "private") {
        setAvatarsNote("Tu cuenta aún no tiene avatares propios. Puedes usar los públicos de HeyGen.");
      }
    } catch (e) {
      if (!token) setAvatars([]);
      setAvatarsNote(formatAiError(e instanceof Error ? e.message : "No se pudieron cargar los avatares"));
    } finally {
      setAvatarsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasKey) void loadAvatars(ownership);
  }, [hasKey, ownership, loadAvatars]);

  useEffect(() => {
    if (!hasKey) return;
    let cancelled = false;
    setVoicesLoading(true);
    // Las voces propias (clonadas) son pocas y su idioma no siempre viene informado: se listan todas.
    fetchPage<Voice>(`/api/heygen/voices?type=${voiceType}${voiceType === "public" && language ? `&language=${encodeURIComponent(language)}` : ""}`)
      .then(page => { if (!cancelled) setVoices(page.items); })
      .catch(() => { if (!cancelled) setVoices([]); })
      .finally(() => { if (!cancelled) setVoicesLoading(false); });
    return () => { cancelled = true; };
  }, [hasKey, voiceType, language]);

  // Un avatar propio suele traer su voz clonada: se usa salvo que el usuario ya haya elegido otra.
  useEffect(() => {
    if (!selectedAvatar?.defaultVoiceId || voiceTouched.current) return;
    setVoiceId(selectedAvatar.defaultVoiceId);
  }, [selectedAvatar]);

  // Al cambiar de avatar: el motor económico si lo admite; si no, el que HeyGen elija.
  const enginesKey = selectedAvatar?.engines.join(",") ?? "";
  useEffect(() => {
    setEngine(enginesKey.split(",").includes(CHEAPEST_ENGINE) ? CHEAPEST_ENGINE : "");
  }, [avatarId, enginesKey]);

  const voiceOptions = useMemo(() => {
    const opts = voices.map(v => ({
      id: v.id,
      label: [v.name, v.gender === "male" ? "hombre" : v.gender === "female" ? "mujer" : null].filter(Boolean).join(" · "),
    }));
    if (voiceId && !opts.some(o => o.id === voiceId)) {
      const own = selectedAvatar?.defaultVoiceId === voiceId;
      opts.unshift({ id: voiceId, label: own ? "Voz propia del avatar" : "Voz guardada" });
    }
    return opts;
  }, [voices, voiceId, selectedAvatar]);

  const engineOptions = useMemo(() => [
    { id: "", label: "El que elija HeyGen", hint: "normalmente Avatar IV" },
    ...(selectedAvatar?.engines ?? []).map(e => ({ id: e, label: ENGINE_LABELS[e] ?? e })),
  ], [selectedAvatar]);

  const savePending = (p: Pending | null) => {
    setPending(p);
    writeJson(PENDING_KEY, p);
  };

  /** Lee el SSE de generar/recuperar. Devuelve la URL del asset; conserva el pendiente si HeyGen aún no terminó. */
  const runStream = useCallback(async (endpoint: string, body: Record<string, unknown>, label: string) => {
    setBusy(true);
    setPct(0);
    setStatus("queued");
    setAssetUrl(null);
    setError("");
    setAddedFlash(false);
    let videoId = typeof body.videoId === "string" ? body.videoId : "";
    let stillPending = false;
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      let url = "";
      await readSseStream(res, (p) => {
        if (p.pct !== undefined) setPct(p.pct as number);
        if (p.status) setStatus(String(p.status));
        if (p.videoId && !videoId) {
          videoId = String(p.videoId);
          savePending({ videoId, projectId: projectId ?? null, label });
        }
        if (p.pending) stillPending = true;
        if (p.assetUrl) url = String(p.assetUrl);
      });
      if (!url) throw new Error("Sin resultado del servidor");
      savePending(null);
      setAssetUrl(url);
      setStatus("done");
      pushHistory({ assetUrl: url, assetType: "video" }, label);
    } catch (e) {
      // Si HeyGen rechazó o falló el trabajo no hay nada que recuperar; si solo se cortó la espera, sí.
      if (videoId && !stillPending && e instanceof Error && !/failed to fetch|load failed|network|sin resultado/i.test(e.message)) {
        savePending(null);
      }
      setError(formatAiError(e instanceof Error ? e.message : "Error al generar el avatar"));
      setStatus("");
    } finally {
      setBusy(false);
    }
  }, [projectId, pushHistory]);

  const canGenerate = !busy && !!hasKey && !!script.trim() && !!avatarId && !!voiceId;

  const generate = useCallback(() => {
    if (!canGenerate) return;
    const body: Record<string, unknown> = {
      script: script.trim(),
      avatarId,
      voiceId,
      aspectRatio: ratio,
      speed,
    };
    if (resolution) body.resolution = resolution;
    if (engine) body.engine = engine;
    if (useBackground) body.backgroundColor = backgroundColor;
    if (projectId) body.projectId = projectId;
    void runStream("/api/heygen/avatar", body, script.trim().slice(0, 42));
  }, [canGenerate, script, avatarId, voiceId, ratio, speed, resolution, engine, useBackground, backgroundColor, projectId, runStream]);

  const recover = () => {
    if (!pending || busy) return;
    const body: Record<string, unknown> = { videoId: pending.videoId };
    if (pending.projectId ?? projectId) body.projectId = pending.projectId ?? projectId;
    void runStream("/api/heygen/resume", body, pending.label);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canGenerate) {
        e.preventDefault();
        generate();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canGenerate, generate]);

  const previewVoice = () => {
    if (!selectedVoice?.previewAudioUrl) return;
    audioRef.current?.pause();
    audioRef.current = new Audio(selectedVoice.previewAudioUrl);
    void audioRef.current.play().catch(() => {});
  };

  useEffect(() => () => audioRef.current?.pause(), []);

  const handleAddToTimeline = () => {
    if (!assetUrl) return;
    onAddAsset("video", assetUrl, currentFrame);
    setAddedFlash(true);
    setTimeout(() => setAddedFlash(false), 2200);
  };

  const statusLabel = STATUS_LABELS[status] ?? (busy ? "Procesando…" : "");

  return (
    <div className={`ia-media-panel${assetUrl ? " has-result" : ""}`}>
      <div className="ia-media-topbar">
        <div className="ia-media-playhead" title="Posición del playhead">
          <span className="ia-media-playhead-icon">▶</span>
          <span>Frame {currentFrame}</span>
          <span className="ia-media-playhead-sep">·</span>
          <span>{playheadSec}s</span>
        </div>
        <span className="ia-media-eta" title="Tiempo estimado de generación">⏱ ~2–10 min</span>
      </div>

      {hasKey === false && (
        <div className="ia-media-setup-card">
          <div className="ia-media-setup-icon">🔑</div>
          <div>
            <strong>Conecta HeyGen</strong>
            <p>
              Pega tu API key en ⚙ Ajustes → IA → Imagen y vídeo. Se crea en{" "}
              <a href="https://app.heygen.com/developers/api" target="_blank" rel="noreferrer" className="ia-cap-link">
                app.heygen.com → API
              </a>
              .
            </p>
          </div>
        </div>
      )}

      {pending && !busy && (
        <div className="ia-provider-banner ia-provider-banner--warn">
          <span className="ia-provider-banner-hint">
            Hay un avatar encargado a HeyGen sin descargar{pending.label ? `: «${pending.label}»` : ""}.
          </span>
          <div className="ia-avatar-pending-actions">
            <button type="button" className="btn-ia btn-ia-compact" onClick={recover}>Recuperar</button>
            <button type="button" className="btn-ia btn-ia-compact" onClick={() => savePending(null)}>Descartar</button>
          </div>
        </div>
      )}

      <div className="ia-media-layout">
        <div className="ia-media-config">
          <div className="ia-field-block">
            <div className="ia-avatar-head">
              <span className="ia-field-label">Avatar</span>
              <div className="ia-quick-presets" role="radiogroup" aria-label="Origen de los avatares">
                {(["private", "public"] as const).map(o => (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={ownership === o}
                    className={`ia-quick-preset${ownership === o ? " active" : ""}`}
                    disabled={busy || !hasKey}
                    onClick={() => setOwnership(o)}
                  >
                    {o === "private" ? "Mis avatares" : "Públicos"}
                  </button>
                ))}
              </div>
            </div>
            {avatarsNote && <p className="ia-hint">{avatarsNote}</p>}
            {avatars.length > 0 && (
              <div className="ia-avatar-grid" role="radiogroup" aria-label="Avatar">
                {avatars.map(a => (
                  <button
                    key={a.id}
                    type="button"
                    role="radio"
                    aria-checked={avatarId === a.id}
                    className={`ia-avatar-card${avatarId === a.id ? " active" : ""}`}
                    disabled={busy}
                    title={a.name}
                    onClick={() => setAvatarId(a.id)}
                  >
                    {a.previewImageUrl
                      ? <img src={a.previewImageUrl} alt="" loading="lazy" />
                      : <span className="ia-avatar-card-fallback" aria-hidden>{a.name.slice(0, 1).toUpperCase()}</span>}
                    <span className="ia-avatar-card-name">{a.name}</span>
                  </button>
                ))}
              </div>
            )}
            {avatarsLoading && <p className="ia-hint">Cargando avatares…</p>}
            {avatarsToken && !avatarsLoading && (
              <button type="button" className="btn-ia btn-ia-compact" onClick={() => void loadAvatars(ownership, avatarsToken)}>
                Cargar más
              </button>
            )}
            {avatarId && !selectedAvatar && !avatarsLoading && avatars.length > 0 && (
              <p className="ia-hint">El avatar que usaste la última vez no está en esta lista: elige uno.</p>
            )}
          </div>

          <div className="ia-field-block">
            <div className="ia-avatar-head">
              <span className="ia-field-label">Voz</span>
              <div className="ia-quick-presets" role="radiogroup" aria-label="Origen de las voces">
                {(["private", "public"] as const).map(o => (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={voiceType === o}
                    className={`ia-quick-preset${voiceType === o ? " active" : ""}`}
                    disabled={busy || !hasKey}
                    onClick={() => setVoiceType(o)}
                  >
                    {o === "private" ? "Mis voces" : "Públicas"}
                  </button>
                ))}
              </div>
            </div>
            <div className="ia-avatar-voice-row">
              <IaStyledSelect
                id="heygen-language"
                label="Idioma"
                value={language}
                options={LANGUAGES}
                onChange={setLanguage}
                disabled={busy || !hasKey || voiceType === "private"}
              />
              <IaStyledSelect
                id="heygen-voice"
                label="Voz"
                hint={voicesLoading ? "Cargando…" : undefined}
                value={voiceId}
                options={voiceOptions}
                onChange={v => { voiceTouched.current = true; setVoiceId(v); }}
                disabled={busy || !hasKey}
                emptyLabel={voiceType === "private" ? "Sin voces propias en este idioma" : "Sin voces en este idioma"}
              />
            </div>
            {selectedVoice?.previewAudioUrl && (
              <button type="button" className="btn-ia btn-ia-compact ia-avatar-voice-preview" onClick={previewVoice}>
                ▶ Escuchar muestra
              </button>
            )}
          </div>

          <MediaAspectPills value={ratio} onChange={setRatio} disabled={busy} />

          <div className="ia-field-block ia-media-prompt-block">
            <div className="ia-media-prompt-head">
              <span className="ia-field-label">Guion</span>
              <span className="ia-media-prompt-count">
                {script.trim() ? `${script.trim().length} caracteres · ≈ ${estimatedSec} s` : "0 caracteres"}
              </span>
            </div>
            <p className="ia-media-prompt-tip">
              Lo que el avatar dirá, tal cual. HeyGen cobra por segundo generado y el precio depende del motor
              (Opciones avanzadas): la duración de arriba es orientativa.
            </p>
            <textarea
              className="ia-textarea ia-media-textarea"
              value={script}
              onChange={e => setScript(e.target.value)}
              placeholder="Ej: Hola, soy Marta. En este vídeo te enseño tres formas de…"
              rows={6}
              disabled={busy}
            />
            <span className="ia-media-kbd-hint">
              <kbd>⌘</kbd>+<kbd>Enter</kbd> para generar
            </span>
          </div>

          <details className="ia-media-advanced">
            <summary>Opciones avanzadas</summary>
            <div className="ia-media-advanced-body">
              <IaStyledSelect id="heygen-resolution" label="Resolución" value={resolution} options={RESOLUTIONS} onChange={setResolution} disabled={busy} />
              <IaStyledSelect id="heygen-engine" label="Motor" value={engine} options={engineOptions} onChange={setEngine} disabled={busy} />
              <label className="ia-avatar-range">
                <span className="ia-field-label">Velocidad de la voz · {speed.toFixed(2)}×</span>
                <input
                  type="range" min={0.5} max={1.5} step={0.05} value={speed}
                  disabled={busy}
                  onChange={e => setSpeed(Number(e.target.value))}
                />
              </label>
              <label className="ia-avatar-check">
                <input type="checkbox" checked={useBackground} disabled={busy} onChange={e => setUseBackground(e.target.checked)} />
                <span>Fondo de color liso</span>
                {useBackground && (
                  <input
                    type="color" value={backgroundColor} disabled={busy}
                    aria-label="Color de fondo"
                    onChange={e => setBackgroundColor(e.target.value)}
                  />
                )}
              </label>
              <p className="ia-mode-help">
                Sin marcar, el avatar sale con su fondo original. Un color liso sirve para recortarlo después.
              </p>
            </div>
          </details>

          {busy && <MediaProgressSteps status={status} pct={pct} statusLabel={statusLabel} />}

          <div className="ia-media-actions">
            <button type="button" className="btn-ia ia-media-generate-btn" onClick={generate} disabled={!canGenerate}>
              {busy ? <><span className="spin">⟳</span> Generando…</> : <>🧑‍💼 Generar avatar</>}
            </button>
          </div>
          {hasKey && !busy && !canGenerate && (
            <p className="ia-hint">
              {!avatarId ? "Elige un avatar." : !voiceId ? "Elige una voz." : !script.trim() ? "Escribe el guion." : ""}
            </p>
          )}

          {error && <div className="ia-error">{error}</div>}
        </div>

        <div className="ia-media-preview-col">
          {assetUrl ? (
            <div className={`ia-media-result${addedFlash ? " added-flash" : ""}`}>
              <div className="ia-media-result-header">
                <span className="ia-block-badge">Avatar</span>
                <span className="ia-media-result-meta">Generado · listo para el timeline</span>
              </div>
              <div className="ia-media-result-preview">
                <video src={assetUrl} controls playsInline />
              </div>
              <div className="ia-media-result-actions">
                <button
                  type="button"
                  className={`btn-ia ia-media-add-btn${addedFlash ? " success" : ""}`}
                  onClick={handleAddToTimeline}
                >
                  {addedFlash ? "✓ Añadido al timeline" : "+ Añadir al timeline"}
                </button>
                <button
                  type="button"
                  className="btn-ia btn-ia-compact"
                  onClick={() => { setAssetUrl(null); setPct(0); setStatus(""); setAddedFlash(false); }}
                >
                  Cerrar vista previa
                </button>
              </div>
              <p className="ia-hint">
                El vídeo ya está guardado en los assets del proyecto. Una vez en el timeline puedes
                transcribirlo, ponerle subtítulos y quitar silencios como a cualquier otro.
              </p>
            </div>
          ) : (
            <div className="ia-media-empty-preview">
              <div className="ia-media-empty-icon">🧑‍💼</div>
              <strong>Vista previa</strong>
              <p>El avatar aparecerá aquí. Se insertará en el frame <strong>{currentFrame}</strong> ({playheadSec}s).</p>
            </div>
          )}

          <MediaHistoryStrip
            items={history}
            activeUrl={assetUrl}
            onSelect={entry => { setAssetUrl(entry.data.assetUrl); setError(""); }}
            onClear={clearHistory}
          />
        </div>
      </div>
    </div>
  );
}
