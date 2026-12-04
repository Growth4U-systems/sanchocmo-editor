import React, { useCallback, useEffect, useState } from "react";
import { colors } from "../../../brand/colors";
import { ColorPicker } from "../../ColorPicker";
import type { UpdateCheckInfo } from "../../useUpdateCheck";
import { IaActivityPanel } from "../ia/IaActivityPanel";
import { countReadyCapabilities, IaCapabilityOverview } from "../ia/IaCapabilityOverview";
import { IaProviderPicker } from "../ia/IaProviderPicker";
import { IaStyledSelect } from "../ia/IaStyledSelect";
import { IaTaskModelRow } from "../ia/IaTaskModelRow";
import { FALLBACK_PROVIDERS, IA_MEDIA_MODES, IA_TEXT_TASKS, providerDisplayName, type AiTaskId, type ProviderStatus } from "../ia/iaTasks";
import { MEDIA_PROVIDERS } from "../ia/iaCapabilities";
import { ProviderCard, type ProviderDraft } from "./ProviderCard";
import { refreshEditorBrand } from "../../brandStore";
import { EDITOR_ACTIONS, type ActionId } from "../../actions/definitions";
import { DEFAULT_KEYBINDINGS, formatKeybinding } from "../../actions/defaultKeybindings";
import { RENDER_PRESETS } from "../../utils/renderPresets";

type AiTextProvider = "claude" | "claude-code" | "codex" | "openai" | "minimax" | "custom";
type MediaProvider = "minimax" | "higgsfield";
type WhisperModelId = "tiny" | "base" | "small" | "medium";

type ModelOption = { id: string; label: string; hint?: string };

type AiModelsState = {
  textProvider: AiTextProvider;
  mediaProvider: MediaProvider;
  taskProviders: Record<AiTaskId, AiTextProvider | "">;
  taskModels: Record<AiTaskId, string>;
  claudeText: string;
  claudeVision: string;
  claudeCodeText: string;
  claudeCodeVision: string;
  codexText: string;
  openaiText: string;
  openaiVision: string;
  minimaxText: string;
  minimaxVision: string;
  customText: string;
  customVision: string;
  whisper: WhisperModelId;
  minimaxText2Video: string;
  minimaxImg2Video: string;
  higgsfieldText2Image: string;
  higgsfieldImg2Video: string;
};

type ModelCatalog = Record<string, ModelOption[]>;

type ConfigPayload = {
  hasAnthropic?: boolean;
  hasOpenAI?: boolean;
  hasMinimax?: boolean;
  hasCustom?: boolean;
  textProviderReady?: boolean;
  hasHiggsfield?: boolean;
  hasHeygen?: boolean;
  providers?: ProviderStatus[];
  llm?: {
    claude?: { baseUrl?: string };
    openai?: { baseUrl?: string };
    minimax?: { baseUrl?: string };
    custom?: { name?: string; baseUrl?: string; apiKeyMask?: string; resolvedBaseUrl?: string };
  };
  anthropicKeyMask?: string;
  openaiKeyMask?: string;
  minimaxKeyMask?: string;
  higgsfieldMask?: string;
  heygenKeyMask?: string;
  aiTextProvider?: AiTextProvider;
  aiModels?: Partial<AiModelsState>;
  whisper?: { available?: boolean; unavailableReason?: string; modelReady?: boolean; modelPath?: string; modelSizeMb?: number; activeModel?: string };
  ffmpeg?: { available?: boolean; version?: string; path?: string; installHint?: string };
  preferences?: {
    autoSave?: boolean;
    autoSaveIntervalMs?: number;
    defaultResolution?: string;
    aiTextProvider?: AiTextProvider;
    aiModels?: Partial<AiModelsState>;
    keybindings?: Partial<Record<ActionId, string>>;
  };
  brand?: Record<string, string>;
  workspaceDir?: string;
  userDataDir?: string;
  configFile?: string;
};

const DEFAULT_BRAND_COLORS: Record<string, string> = {
  primary: colors.primary,
  accent: colors.accent,
  secondary: colors.secondary,
  text: colors.text,
  cream: colors.cream,
  teal: colors.teal,
};

const BRAND_KEYS: { key: keyof typeof DEFAULT_BRAND_COLORS; label: string }[] = [
  { key: "primary", label: "Principal" },
  { key: "accent", label: "Acento" },
  { key: "secondary", label: "Secundario" },
  { key: "text", label: "Texto" },
  { key: "cream", label: "Crema / Logo" },
  { key: "teal", label: "Fondo oscuro" },
];

const RESOLUTION_OPTIONS = RENDER_PRESETS.map(p => ({
  id: p.id,
  label: `${p.label} (${p.width}×${p.height})`,
}));

const AUTO_SAVE_INTERVALS = [
  { ms: 15_000, label: "15 segundos" },
  { ms: 30_000, label: "30 segundos" },
  { ms: 60_000, label: "1 minuto" },
  { ms: 120_000, label: "2 minutos" },
  { ms: 300_000, label: "5 minutos" },
];


const EMPTY_TASK_PROVIDERS = (): Record<AiTaskId, AiTextProvider | ""> => ({
  chat: "", montaje: "", graficos: "", elementos: "", vision: "",
});
const EMPTY_TASK_MODELS = (): Record<AiTaskId, string> => ({
  chat: "", montaje: "", graficos: "", elementos: "", vision: "",
});

/** Estado vacío: los valores reales (con defaults) los devuelve el servidor en /api/config → aiModels. */
const EMPTY_AI_MODELS: AiModelsState = {
  textProvider: "claude",
  mediaProvider: "minimax",
  taskProviders: EMPTY_TASK_PROVIDERS(),
  taskModels: EMPTY_TASK_MODELS(),
  claudeText: "",
  claudeVision: "",
  claudeCodeText: "",
  claudeCodeVision: "",
  codexText: "",
  openaiText: "",
  openaiVision: "",
  minimaxText: "",
  minimaxVision: "",
  customText: "",
  customVision: "",
  whisper: "small",
  minimaxText2Video: "",
  minimaxImg2Video: "",
  higgsfieldText2Image: "",
  higgsfieldImg2Video: "",
};

const EMPTY_DRAFTS = (): Record<AiTextProvider, ProviderDraft> => ({
  claude: { apiKey: "", baseUrl: "" },
  "claude-code": { apiKey: "", baseUrl: "" },
  codex: { apiKey: "", baseUrl: "" },
  openai: { apiKey: "", baseUrl: "" },
  minimax: { apiKey: "", baseUrl: "" },
  custom: { apiKey: "", baseUrl: "", name: "" },
});

type SettingsTab = "general" | "shortcuts" | "ia" | "sistema" | "marca" | "updates";

const TABS: { id: SettingsTab; label: string; icon: string }[] = [
  { id: "general", label: "General", icon: "⚙" },
  { id: "shortcuts", label: "Atajos", icon: "⌨" },
  { id: "ia", label: "IA", icon: "✦" },
  { id: "sistema", label: "Sistema", icon: "🖥" },
  { id: "marca", label: "Marca", icon: "🎨" },
  { id: "updates", label: "Actualizaciones", icon: "🔄" },
];

function formatCheckedAt(iso: string): string {
  try {
    return new Date(iso).toLocaleString("es-ES", {
      day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function StatusPill({ ok, label }: { ok: boolean; label?: string }) {
  return (
    <span className={`settings-status-pill ${ok ? "ok" : "warn"}`}>
      {ok ? "●" : "○"} {label ?? (ok ? "Configurado" : "Sin configurar")}
    </span>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="settings-section-title">{children}</div>;
}

function FieldLabel({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <label className="settings-field-label">
      <span>{children}</span>
      {hint && <span className="settings-field-hint">{hint}</span>}
    </label>
  );
}

function ModelSelect({
  label, hint, value, options, onChange, disabled,
}: {
  label: string;
  hint?: string;
  value: string;
  options: ModelOption[];
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <IaStyledSelect
      label={label}
      hint={hint}
      value={value}
      options={options}
      onChange={onChange}
      disabled={disabled}
    />
  );
}

type Props = {
  onClose: () => void;
  onToast?: (msg: string) => void;
  onPreferencesSaved?: (prefs: {
    autoSave: boolean;
    autoSaveIntervalMs: number;
    defaultResolution: string;
    keybindings?: Partial<Record<ActionId, string>>;
  }) => void;
  onWorkspaceChanged?: (workspaceDir: string) => void;
  onResetLayout?: () => void;
  onUpdateClick?: () => void;
  /** Reabre el asistente de conexión de IA del primer arranque. */
  onRestartOnboarding?: () => void;
};

export function SettingsPanel({
  onClose, onToast, onPreferencesSaved, onWorkspaceChanged, onResetLayout, onUpdateClick, onRestartOnboarding,
}: Props) {
  const [tab, setTab] = useState<SettingsTab>("general");

  const [drafts, setDrafts] = useState<Record<AiTextProvider, ProviderDraft>>(EMPTY_DRAFTS());
  const [higgsfieldCredentials, setHiggsfieldCredentials] = useState("");
  const [heygenKey, setHeygenKey] = useState("");
  const [heygenTest, setHeygenTest] = useState<{ busy: boolean; ok?: boolean; message?: string }>({ busy: false });
  const [aiModels, setAiModels] = useState<AiModelsState>({ ...EMPTY_AI_MODELS });
  const [catalog, setCatalog] = useState<ModelCatalog>({});
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [aiLabels, setAiLabels] = useState<{ text?: string } | null>(null);
  const [heroTest, setHeroTest] = useState<{ busy?: boolean; ok?: boolean; message?: string }>({});
  const [autoSave, setAutoSave] = useState(true);
  const [autoSaveIntervalMs, setAutoSaveIntervalMs] = useState(30_000);
  const [defaultResolution, setDefaultResolution] = useState("1080p");
  const [keybindings, setKeybindings] = useState<Partial<Record<ActionId, string>>>({});
  const [masks, setMasks] = useState<ConfigPayload>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [userDataDir, setUserDataDir] = useState("");
  const [configFile, setConfigFile] = useState("");
  const [appVersion, setAppVersion] = useState<{ version?: string; commit?: string | null; branch?: string | null }>({});
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckInfo | null>(null);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [brandColors, setBrandColors] = useState<Record<string, string>>({ ...DEFAULT_BRAND_COLORS });
  const [brandIdentity, setBrandIdentity] = useState<{ name: string; tagline: string; web: string; logo: string }>({ name: "", tagline: "", web: "", logo: "" });
  const [logoUploading, setLogoUploading] = useState(false);

  const loadConfig = useCallback(() => {
    fetch("/api/config")
      .then(r => r.json())
      .then((cfg: ConfigPayload) => {
        setMasks(cfg);
        setAutoSave(cfg.preferences?.autoSave ?? true);
        setAutoSaveIntervalMs(cfg.preferences?.autoSaveIntervalMs ?? 30_000);
        setDefaultResolution(cfg.preferences?.defaultResolution ?? "1080p");
        setKeybindings({ ...DEFAULT_KEYBINDINGS, ...cfg.preferences?.keybindings });
        setUserDataDir(cfg.workspaceDir ?? cfg.userDataDir ?? "~/AIEditor");
        setConfigFile(cfg.configFile ?? "");
        const merged = {
          ...EMPTY_AI_MODELS,
          ...cfg.aiModels,
          ...cfg.preferences?.aiModels,
          taskProviders: {
            ...EMPTY_TASK_PROVIDERS(),
            ...cfg.aiModels?.taskProviders,
            ...cfg.preferences?.aiModels?.taskProviders,
          },
          taskModels: {
            ...EMPTY_TASK_MODELS(),
            ...cfg.aiModels?.taskModels,
            ...cfg.preferences?.aiModels?.taskModels,
          },
        };
        if (cfg.aiTextProvider === "openai" || cfg.aiTextProvider === "claude" || cfg.aiTextProvider === "claude-code" || cfg.aiTextProvider === "codex" || cfg.aiTextProvider === "minimax" || cfg.aiTextProvider === "custom") {
          merged.textProvider = cfg.aiTextProvider;
        }
        setAiModels(merged);
        // Base URLs / nombre guardados → borradores editables (las keys nunca se rellenan)
        setDrafts({
          claude: { apiKey: "", baseUrl: cfg.llm?.claude?.baseUrl ?? "" },
          "claude-code": { apiKey: "", baseUrl: "" },
  codex: { apiKey: "", baseUrl: "" },
          openai: { apiKey: "", baseUrl: cfg.llm?.openai?.baseUrl ?? "" },
          minimax: { apiKey: "", baseUrl: cfg.llm?.minimax?.baseUrl ?? "" },
          custom: { apiKey: "", baseUrl: cfg.llm?.custom?.baseUrl ?? "", name: cfg.llm?.custom?.name ?? "" },
        });
        if (cfg.brand && Object.keys(cfg.brand).length > 0) {
          const { name, tagline, web, logo, ...colorsOnly } = cfg.brand;
          setBrandColors({ ...DEFAULT_BRAND_COLORS, ...colorsOnly });
          setBrandIdentity({ name: name ?? "", tagline: tagline ?? "", web: web ?? "", logo: logo ?? "" });
        }
      })
      .catch(() => {});
    fetch("/api/ai/models")
      .then(r => r.json())
      .then((data: { catalog?: ModelCatalog; providers?: ProviderStatus[]; labels?: { text?: string } }) => {
        if (data.catalog) setCatalog(data.catalog);
        if (data.providers) setProviders(data.providers);
        if (data.labels) setAiLabels(data.labels);
      })
      .catch(() => {});
  }, []);

  const recheckUpdates = useCallback(() => {
    setUpdateChecking(true);
    fetch("/api/update-check")
      .then(r => r.ok ? r.json() : null)
      .then((u: UpdateCheckInfo | null) => { if (u) setUpdateInfo(u); })
      .catch(() => onToast?.("No se pudo comprobar actualizaciones"))
      .finally(() => setUpdateChecking(false));
  }, [onToast]);

  useEffect(() => {
    loadConfig();
    fetch("/api/version")
      .then(r => r.json())
      .then((v: { version?: string; commit?: string | null; branch?: string | null }) => setAppVersion(v))
      .catch(() => {});
    recheckUpdates();
  }, [loadConfig, recheckUpdates]);

  const patchAiModel = <K extends keyof AiModelsState>(key: K, value: AiModelsState[K]) => {
    setAiModels(prev => ({ ...prev, [key]: value }));
  };

  const pickWorkspace = async () => {
    try {
      const res = await fetch("/api/workspace/pick", { method: "POST" });
      const data = await res.json() as { workspaceDir?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "No se seleccionó carpeta");
      if (data.workspaceDir) {
        setUserDataDir(data.workspaceDir);
        onWorkspaceChanged?.(data.workspaceDir);
        onToast?.("Carpeta de trabajo actualizada");
      }
    } catch (e: unknown) {
      onToast?.(e instanceof Error ? e.message : "Error al cambiar carpeta");
    }
  };

  const save = async () => {
    setSaving(true);
    setSaved(false);
    const body: Record<string, unknown> = {
      preferences: {
        autoSave,
        autoSaveIntervalMs,
        defaultResolution,
        keybindings: Object.fromEntries(
          Object.entries(keybindings).filter(([id, combo]) =>
            combo && combo !== DEFAULT_KEYBINDINGS[id as ActionId],
          ),
        ),
        aiTextProvider: aiModels.textProvider,
        aiModels: {
          ...aiModels,
          taskProviders: Object.fromEntries(
            Object.entries(aiModels.taskProviders).filter(([, v]) => v),
          ),
          taskModels: Object.fromEntries(
            Object.entries(aiModels.taskModels).filter(([, v]) => v),
          ),
        },
      },
      brand: { ...brandColors, ...brandIdentity },
    };
    if (drafts.claude.apiKey.trim()) body.anthropicKey = drafts.claude.apiKey.trim();
    if (drafts.openai.apiKey.trim()) body.openaiKey = drafts.openai.apiKey.trim();
    if (drafts.minimax.apiKey.trim()) body.minimaxKey = drafts.minimax.apiKey.trim();
    if (higgsfieldCredentials.trim()) body.higgsfieldCredentials = higgsfieldCredentials.trim();
    if (heygenKey.trim()) body.heygenKey = heygenKey.trim();
    // Base URLs y proveedor personalizado: se envían siempre (string vacío = borrar en el servidor)
    body.llm = {
      claude: { baseUrl: drafts.claude.baseUrl },
      openai: { baseUrl: drafts.openai.baseUrl },
      minimax: { baseUrl: drafts.minimax.baseUrl },
      custom: {
        name: drafts.custom.name ?? "",
        baseUrl: drafts.custom.baseUrl,
        ...(drafts.custom.apiKey.trim() ? { apiKey: drafts.custom.apiKey.trim() } : {}),
      },
    };
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("Error al guardar");
      setSaved(true);
      onPreferencesSaved?.({ autoSave, autoSaveIntervalMs, defaultResolution, keybindings });
      onToast?.("Ajustes guardados");
      void refreshEditorBrand();
      setTimeout(() => setSaved(false), 2500);
      setDrafts(d => ({
        claude: { ...d.claude, apiKey: "" },
        "claude-code": { ...d["claude-code"], apiKey: "" },
        codex: { ...d.codex, apiKey: "" },
        openai: { ...d.openai, apiKey: "" },
        minimax: { ...d.minimax, apiKey: "" },
        custom: { ...d.custom, apiKey: "" },
      }));
      setHiggsfieldCredentials("");
      setHeygenKey("");
      loadConfig();
    } catch {
      onToast?.("Error al guardar ajustes");
    } finally {
      setSaving(false);
    }
  };

  const cat = (name: string): ModelOption[] => catalog[name] ?? [];

  const uploadLogo = async (file: File) => {
    setLogoUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/brand/logo", { method: "POST", body: form });
      const data = await res.json() as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? "Error al subir el logo");
      setBrandIdentity(b => ({ ...b, logo: data.url! }));
      void refreshEditorBrand();
      onToast?.("Logo actualizado");
    } catch (e) {
      onToast?.(e instanceof Error ? e.message : "Error al subir el logo");
    } finally {
      setLogoUploading(false);
    }
  };
  const providerList = providers.length ? providers : (FALLBACK_PROVIDERS as unknown as ProviderStatus[]);
  const refreshCliStatus = async (id: "codex" | "claude-code") => {
    const res = await fetch(`/api/ai/${id}/status`, { method: "POST" });
    if (!res.ok) throw new Error("No se pudo comprobar Codex");
    const models = await fetch("/api/ai/models");
    if (!models.ok) throw new Error("No se pudo actualizar el estado de los proveedores");
    const data = await models.json() as { providers: ProviderStatus[] };
    setProviders(data.providers);
  };

  const providerStatus = (id: AiTextProvider) => providers.find(p => p.id === id);

  /** Comprueba la key de HeyGen ya guardada (la que se usa al generar). */
  const testHeygen = async () => {
    setHeygenTest({ busy: true });
    try {
      const res = await fetch("/api/heygen/account");
      const data = await res.json() as { ok?: boolean; error?: string; remainingBalance?: number | null; currency?: string | null };
      if (!res.ok || !data.ok) throw new Error(data.error ?? "No se pudo comprobar la cuenta");
      const balance = typeof data.remainingBalance === "number"
        ? ` · saldo ${data.remainingBalance}${data.currency ? ` ${data.currency}` : ""}`
        : "";
      setHeygenTest({ busy: false, ok: true, message: `Conexión correcta${balance}` });
    } catch (e) {
      setHeygenTest({ busy: false, ok: false, message: e instanceof Error ? e.message : "Error" });
    }
  };

  const testProvider = async (id: AiTextProvider): Promise<{ ok: boolean; message: string }> => {
    const d = drafts[id];
    const model = id === "custom"
      ? aiModels.customText
      : id === "codex"
        ? aiModels.codexText
      : id === "claude-code"
        ? aiModels.claudeCodeText
        : aiModels[`${id}Text` as "claudeText" | "openaiText" | "minimaxText"];
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: id,
          apiKey: d.apiKey.trim() || undefined,
          baseUrl: d.baseUrl.trim() || undefined,
          name: d.name?.trim() || undefined,
          model: id === "codex" ? model : model || undefined,
        }),
      });
      const data = await res.json() as { ok?: boolean; ms?: number; model?: string; sample?: string; error?: string };
      if (!res.ok || !data.ok) return { ok: false, message: data.error ?? `Error ${res.status}` };
      return { ok: true, message: `Conectado · ${data.model} · ${data.ms} ms · «${data.sample ?? ""}»` };
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : "Error de red" };
    }
  };

  return (
    <div className="settings-backdrop" onClick={onClose}>
      <div className="settings-modal" onClick={e => e.stopPropagation()}>
        <div className="settings-header">
          <h3>Ajustes</h3>
          <button type="button" className="settings-close" onClick={onClose} aria-label="Cerrar">✕</button>
        </div>

        <div className="settings-body">
          <nav className="settings-tabs" aria-label="Secciones de ajustes">
            {TABS.map(t => (
              <button
                key={t.id}
                type="button"
                className={`settings-tab${tab === t.id ? " active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                <span className="settings-tab-icon">{t.icon}</span>
                {t.label}
                {t.id === "updates" && updateInfo?.updateAvailable && updateInfo.checkOk && (
                  <span className="settings-tab-badge" />
                )}
              </button>
            ))}
          </nav>

          <div className="settings-content">
            {tab === "general" && (
              <>
                <SectionTitle>Carpeta de trabajo</SectionTitle>
                <div className="settings-card">
                  <p className="settings-card-desc">
                    Proyectos, archivos y renders se guardan aquí. No se tocan al actualizar el editor.
                  </p>
                  <code className="settings-path">{userDataDir}</code>
                  <button type="button" className="settings-btn" onClick={() => void pickWorkspace()}>
                    Cambiar carpeta…
                  </button>
                </div>

                <SectionTitle>Proyectos</SectionTitle>
                <div className="settings-field">
                  <FieldLabel hint="Se aplica al crear un proyecto nuevo">
                    Resolución por defecto
                  </FieldLabel>
                  <select
                    className="settings-input"
                    value={defaultResolution}
                    onChange={e => setDefaultResolution(e.target.value)}
                  >
                    {RESOLUTION_OPTIONS.map(o => (
                      <option key={o.id} value={o.id}>{o.label}</option>
                    ))}
                  </select>
                </div>

                <SectionTitle>Guardado automático</SectionTitle>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={autoSave}
                    onChange={e => setAutoSave(e.target.checked)}
                  />
                  Activar auto-guardado en el editor
                </label>
                {autoSave && (
                  <div className="settings-field">
                    <FieldLabel>Intervalo</FieldLabel>
                    <select
                      className="settings-input"
                      value={autoSaveIntervalMs}
                      onChange={e => setAutoSaveIntervalMs(Number(e.target.value))}
                    >
                      {AUTO_SAVE_INTERVALS.map(o => (
                        <option key={o.ms} value={o.ms}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                )}

                {onResetLayout && (
                  <>
                    <SectionTitle>Interfaz</SectionTitle>
                    <button
                      type="button"
                      className="settings-btn"
                      onClick={() => { onResetLayout(); onToast?.("Paneles restablecidos"); }}
                    >
                      Restablecer tamaño de paneles
                    </button>
                    <p className="settings-note">
                      Arrastra los bordes entre paneles para redimensionar. Doble clic en un borde restablece solo ese panel.
                    </p>
                  </>
                )}
              </>
            )}

            {tab === "shortcuts" && (
              <>
                <SectionTitle>Atajos de teclado</SectionTitle>
                <p className="settings-note" style={{ marginBottom: 12 }}>
                  Formato: <code>mod</code> = Cmd/Ctrl, <code>shift</code>, <code>alt</code> + tecla.
                  Deja vacío para usar el valor por defecto.
                </p>
                <div className="settings-kb-list">
                  {EDITOR_ACTIONS.map(action => {
                    const combo = keybindings[action.id] ?? DEFAULT_KEYBINDINGS[action.id];
                    return (
                      <div key={action.id} className="settings-kb-row">
                        <span className="settings-kb-label">{action.label}</span>
                        <input
                          className="settings-input settings-kb-input"
                          value={combo}
                          spellCheck={false}
                          onChange={e => setKeybindings(prev => ({ ...prev, [action.id]: e.target.value }))}
                        />
                        <span className="settings-kb-preview">{formatKeybinding(combo)}</span>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  className="settings-btn"
                  style={{ marginTop: 12 }}
                  onClick={() => setKeybindings({ ...DEFAULT_KEYBINDINGS })}
                >
                  Restaurar atajos por defecto
                </button>
              </>
            )}

            {tab === "ia" && (() => {
              const activeProvider = aiModels.textProvider;
              const activeStatus = providerStatus(activeProvider);
              const activeReady = activeStatus?.configured ?? Boolean(masks.textProviderReady);
              const activeName = providerDisplayName(activeProvider, providers);
              const activeModelId = activeProvider === "codex" ? aiModels.codexText : activeProvider === "custom" ? aiModels.customText : activeStatus?.textModel;
              const activeModelLabel = activeStatus?.models?.text?.find(m => m.id === activeModelId)?.label ?? (activeModelId || (activeProvider === "codex" ? "Predeterminado de Codex" : ""));
              const capKeys = {
                hasAnthropic: masks.hasAnthropic,
                hasOpenAI: masks.hasOpenAI,
                hasMinimax: masks.hasMinimax,
                hasCustom: masks.hasCustom,
                hasHiggsfield: masks.hasHiggsfield,
                hasHeygen: masks.hasHeygen,
                textProviderReady: activeReady,
                visionProviderReady: (() => {
                  const id = aiModels.taskProviders.vision || activeProvider;
                  const status = providerStatus(id);
                  return Boolean(status?.configured && status.supportsVision !== false);
                })(),
              };
              const caps = countReadyCapabilities(capKeys);
              const runHeroTest = async () => {
                setHeroTest({ busy: true });
                const r = await testProvider(activeProvider);
                setHeroTest({ busy: false, ok: r.ok, message: r.message });
              };
              return (
              <>
                {/* ── 1 · Tu IA: estado, prueba y guía ── */}
                <div className={`ia-hero${activeReady ? "" : " ia-hero--warn"}`}>
                  <div className="ia-hero-row">
                    <span className={`ia-hero-dot${activeReady ? "" : " warn"}`} />
                    <div style={{ minWidth: 0 }}>
                      <div className="ia-hero-title">Tu IA</div>
                      <div className="ia-hero-name">
                        {activeModelLabel ? `${activeName} · ${activeModelLabel}` : (aiLabels?.text ?? activeName)}
                      </div>
                    </div>
                    <div className="ia-hero-actions" style={{ marginLeft: "auto" }}>
                      <button type="button" className="settings-btn" disabled={heroTest.busy || !activeReady} onClick={() => void runHeroTest()}>
                        {heroTest.busy ? "Probando…" : "Probar"}
                      </button>
                      {onRestartOnboarding && (
                        <button type="button" className="settings-btn settings-btn-accent" onClick={onRestartOnboarding}>
                          🧭 Guía paso a paso
                        </button>
                      )}
                    </div>
                  </div>
                  {heroTest.message && (
                    <span className={`settings-test-result ${heroTest.ok ? "ok" : "err"}`}>
                      {heroTest.ok ? "✓" : "✕"} {heroTest.message}
                    </span>
                  )}
                  <p className="ia-hero-desc">
                    {activeReady
                      ? "Esta IA mueve todo el editor: montaje, gráficos, elementos y chat. Para cambiarla, marca otra tarjeta abajo con «★ Usar como predeterminada»."
                      : `${activeName} aún no está conectada. Abre la guía paso a paso o conéctala en una tarjeta de abajo.`}
                  </p>
                  <details className="ia-hero-caps">
                    <summary>
                      {caps.ready === caps.total
                        ? `✓ Las ${caps.total} funciones de IA están listas`
                        : `${caps.ready} de ${caps.total} funciones de IA listas`} · ver qué hace cada una
                    </summary>
                    <div style={{ marginTop: 10 }}>
                      <IaCapabilityOverview keys={capKeys} />
                    </div>
                  </details>
                </div>

                {/* ── 2 · Conectar IAs ── */}
                <SectionTitle>Conectar</SectionTitle>
                <p className="settings-note">
                  Toca una IA para conectarla. Con una basta; la <strong>★ predeterminada</strong> mueve todo el editor.
                </p>
                {providerList.map(p => (
                  <ProviderCard
                    key={p.id}
                    provider={p}
                    status={providerStatus(p.id)}
                    draft={drafts[p.id]}
                    textModel={p.id === "codex" ? aiModels.codexText : p.id === "custom" ? aiModels.customText : ""}
                    visionModel={p.id === "custom" ? aiModels.customVision : ""}
                    onDraftChange={patch => setDrafts(d => ({ ...d, [p.id]: { ...d[p.id], ...patch } }))}
                    onTextModelChange={v => patchAiModel(p.id === "codex" ? "codexText" : "customText", v)}
                    onVisionModelChange={v => patchAiModel("customVision", v)}
                    onTest={async () => {
                      const result = await testProvider(p.id);
                      if (p.id === "codex" || p.id === "claude-code") await refreshCliStatus(p.id);
                      return result;
                    }}
                    onRefresh={p.id === "codex" || p.id === "claude-code" ? () => refreshCliStatus(p.id as "codex" | "claude-code") : undefined}
                    isDefault={p.id === activeProvider}
                    onMakeDefault={() => patchAiModel("textProvider", p.id)}
                  />
                ))}

                {/* ── 3 · Imagen y vídeo (opcional) ── */}
                <SectionTitle>Imagen y vídeo (opcional)</SectionTitle>
                <p className="settings-note">
                  Para generar clips e imágenes en <strong>IA → Media IA</strong>. MiniMax usa la misma key
                  de la tarjeta de arriba; Higgsfield y HeyGen van aparte.
                </p>
                <div className="settings-key-row">
                  <div className="settings-key-header">
                    <div>
                      <div className="settings-key-label">Higgsfield</div>
                      <div className="settings-key-desc">Texto→imagen e imagen→vídeo (KEY_ID:KEY_SECRET)</div>
                    </div>
                    <StatusPill ok={Boolean(masks.hasHiggsfield)} />
                  </div>
                  <input
                    type="password"
                    className="settings-input"
                    value={higgsfieldCredentials}
                    onChange={e => setHiggsfieldCredentials(e.target.value)}
                    placeholder={masks.higgsfieldMask ? `••••••••${masks.higgsfieldMask}` : "KEY_ID:KEY_SECRET"}
                  />
                  <a href="https://cloud.higgsfield.ai/" target="_blank" rel="noreferrer" className="settings-link">
                    Obtener credenciales →
                  </a>
                </div>
                <div className="settings-key-row">
                  <div className="settings-key-header">
                    <div>
                      <div className="settings-key-label">HeyGen</div>
                      <div className="settings-key-desc">Avatares que hablan a partir de un guion (IA → Media IA → Avatar que habla)</div>
                    </div>
                    <StatusPill ok={Boolean(masks.hasHeygen)} />
                  </div>
                  <input
                    type="password"
                    className="settings-input"
                    value={heygenKey}
                    onChange={e => { setHeygenKey(e.target.value); setHeygenTest({ busy: false }); }}
                    placeholder={masks.heygenKeyMask ? `••••••••${masks.heygenKeyMask}` : "API key de HeyGen"}
                  />
                  <div className="settings-heygen-actions">
                    <a href="https://app.heygen.com/developers/api" target="_blank" rel="noreferrer" className="settings-link">
                      Obtener API key →
                    </a>
                    {masks.hasHeygen && !heygenKey.trim() && (
                      <button type="button" className="btn-ia btn-ia-compact" onClick={() => void testHeygen()} disabled={heygenTest.busy}>
                        {heygenTest.busy ? "Comprobando…" : "Probar conexión"}
                      </button>
                    )}
                  </div>
                  {heygenKey.trim() && <p className="settings-note">Guarda los ajustes para poder probar la conexión.</p>}
                  {heygenTest.message && (
                    <p className={`settings-note${heygenTest.ok ? "" : " settings-note--error"}`}>{heygenTest.message}</p>
                  )}
                </div>

                {/* ── 4 · Avanzado (plegado): afinar por función, modelos y media ── */}
                <details className="settings-ia-details">
                  <summary>⚙ Avanzado — otra IA o modelo por función, modelos base y Media IA</summary>
                  <p className="settings-note" style={{ marginTop: 10 }}>
                    Todo lo de aquí es opcional: sin tocar nada, el editor usa tu IA predeterminada con
                    modelos recomendados.
                  </p>

                  <h4 className="settings-ia-block-title">🎯 Otra IA o modelo para una función concreta</h4>
                  <p className="settings-ia-block-desc">
                    P.ej. montaje con Claude y gráficos con un modelo local. «Predeterminado» = usa tu IA principal.
                  </p>
                  <div className="ia-task-model-list">
                    {IA_TEXT_TASKS.map(task => (
                      <IaTaskModelRow
                        key={task.id}
                        task={task}
                        defaultProvider={aiModels.textProvider}
                        provider={aiModels.taskProviders[task.id]}
                        model={aiModels.taskModels[task.id]}
                        catalog={catalog}
                        providers={providers}
                        onProviderChange={p => setAiModels(prev => ({
                          ...prev,
                          taskProviders: { ...prev.taskProviders, [task.id]: p },
                        }))}
                        onModelChange={m => setAiModels(prev => ({
                          ...prev,
                          taskModels: { ...prev.taskModels, [task.id]: m },
                        }))}
                      />
                    ))}
                  </div>

                  <h4 className="settings-ia-block-title" style={{ marginTop: 16 }}>🧩 Modelo base de cada IA</h4>
                  <p className="settings-ia-block-desc">
                    El modelo que usa cada IA cuando una función está en «Predeterminado».
                  </p>
                  <div className="ia-select-row">
                    <ModelSelect label="Claude texto" value={aiModels.claudeText} options={cat("claudeText")} onChange={v => patchAiModel("claudeText", v)} />
                    <ModelSelect label="Claude visión" value={aiModels.claudeVision} options={cat("claudeVision")} onChange={v => patchAiModel("claudeVision", v)} />
                    <ModelSelect label="Claude Code texto" value={aiModels.claudeCodeText} options={cat("claudeCodeText")} onChange={v => patchAiModel("claudeCodeText", v)} />
                    <ModelSelect label="OpenAI texto" value={aiModels.openaiText} options={cat("openaiText")} onChange={v => patchAiModel("openaiText", v)} />
                    <ModelSelect label="OpenAI visión" value={aiModels.openaiVision} options={cat("openaiVision")} onChange={v => patchAiModel("openaiVision", v)} />
                    <ModelSelect label="MiniMax texto" value={aiModels.minimaxText} options={cat("minimaxText")} onChange={v => patchAiModel("minimaxText", v)} />
                    <ModelSelect label="MiniMax visión" value={aiModels.minimaxVision} options={cat("minimaxVision")} onChange={v => patchAiModel("minimaxVision", v)} />
                  </div>
                  <p className="settings-note">
                    El modelo del proveedor personalizado se define en su tarjeta de «Conectar».
                  </p>

                  <h4 className="settings-ia-block-title" style={{ marginTop: 16 }}>🌊 Media IA — modelo por modo</h4>
                  <IaProviderPicker
                    label="Proveedor al abrir Media IA"
                    value={aiModels.mediaProvider}
                    onChange={id => patchAiModel("mediaProvider", id as MediaProvider)}
                    options={MEDIA_PROVIDERS.map(p => ({
                      id: p.id,
                      label: p.label,
                      desc: `${p.desc} · ${p.modes.join(" · ")}`,
                      keyOk: Boolean(masks[p.keyField]),
                    }))}
                  />
                  <div className="ia-select-row">
                    {IA_MEDIA_MODES.map(mode => (
                      <ModelSelect
                        key={mode.id}
                        label={`${mode.icon} ${mode.title}`}
                        hint={mode.provider}
                        value={aiModels[mode.id]}
                        options={cat(mode.id)}
                        onChange={v => patchAiModel(mode.id, v)}
                      />
                    ))}
                  </div>
                </details>

                {/* ── 5 · Diagnóstico (plegado) ── */}
                <details className="settings-ia-details">
                  <summary>📈 Actividad IA — diagnóstico de las últimas llamadas</summary>
                  <div style={{ marginTop: 10 }}>
                    <IaActivityPanel />
                  </div>
                </details>
              </>
              );
            })()}

            {tab === "sistema" && (
              <>
                <SectionTitle>Transcripción (Whisper local)</SectionTitle>
                <div className="settings-card">
                  {masks.whisper?.available === false && (
                    <p className="settings-note" style={{ color: "var(--warn, #e0a030)" }}>
                      ⚠️ Whisper no está disponible en esta plataforma (solo macOS Apple Silicon y Windows).
                      Los subtítulos automáticos no funcionarán; el resto del editor sí.
                    </p>
                  )}
                  <div className="settings-card-row">
                    <span>Estado del modelo</span>
                    <StatusPill
                      ok={Boolean(masks.whisper?.modelReady)}
                      label={masks.whisper?.modelReady ? "Descargado" : "Pendiente"}
                    />
                  </div>
                  {masks.whisper?.modelReady && masks.whisper.modelSizeMb && (
                    <p className="settings-note">Tamaño en disco: {masks.whisper.modelSizeMb} MB</p>
                  )}
                  {!masks.whisper?.modelReady && (
                    <p className="settings-note">
                      Se descargará automáticamente la primera vez que transcribas.
                    </p>
                  )}
                  {masks.whisper?.modelPath && (
                    <code className="settings-path">{masks.whisper.modelPath}</code>
                  )}
                </div>
                <ModelSelect
                  label="Modelo Whisper"
                  hint="Cambiar requiere nueva descarga"
                  value={aiModels.whisper}
                  options={cat("whisper")}
                  onChange={v => patchAiModel("whisper", v as WhisperModelId)}
                />

                <SectionTitle>ffmpeg</SectionTitle>
                <div className="settings-card">
                  <div className="settings-card-row">
                    <span>Extracción de audio para transcripción</span>
                    <StatusPill
                      ok={Boolean(masks.ffmpeg?.available)}
                      label={masks.ffmpeg?.available ? `v${masks.ffmpeg.version ?? "?"}` : "No instalado"}
                    />
                  </div>
                  {!masks.ffmpeg?.available && (
                    <>
                      <p className="settings-note">Necesario para transcribir vídeos con pista de audio.</p>
                      <code className="settings-path">{masks.ffmpeg?.installHint ?? "brew install ffmpeg"}</code>
                    </>
                  )}
                  {masks.ffmpeg?.path && (
                    <code className="settings-path">{masks.ffmpeg.path}</code>
                  )}
                </div>

                {configFile && (
                  <>
                    <SectionTitle>Configuración local</SectionTitle>
                    <code className="settings-path">{configFile}</code>
                  </>
                )}
              </>
            )}

            {tab === "marca" && (
              <>
                <SectionTitle>Identidad</SectionTitle>
                <p className="settings-note">
                  Se usa en la intro, la outro, la marca de agua y como contexto para la IA. Todo es opcional.
                </p>
                <div className="settings-field">
                  <FieldLabel hint="p.ej. Mi Academia">Nombre de la marca</FieldLabel>
                  <input className="settings-input" value={brandIdentity.name} onChange={e => setBrandIdentity(b => ({ ...b, name: e.target.value }))} placeholder="AIEditor" />
                </div>
                <div className="settings-field">
                  <FieldLabel hint="aparece bajo el logo en la intro">Eslogan</FieldLabel>
                  <input className="settings-input" value={brandIdentity.tagline} onChange={e => setBrandIdentity(b => ({ ...b, tagline: e.target.value }))} placeholder="Tu eslogan" />
                </div>
                <div className="settings-field">
                  <FieldLabel hint="aparece en la outro">Web</FieldLabel>
                  <input className="settings-input" value={brandIdentity.web} onChange={e => setBrandIdentity(b => ({ ...b, web: e.target.value }))} placeholder="tumarca.com" />
                </div>
                <div className="settings-field">
                  <FieldLabel hint="SVG, PNG, JPG o WebP · fondo transparente recomendado">Logo</FieldLabel>
                  <div className="settings-logo-row">
                    <div className="settings-logo-preview">
                      <img src={brandIdentity.logo || "/assets/logo-white.svg"} alt="" />
                    </div>
                    <label className="settings-btn" style={{ cursor: "pointer" }}>
                      {logoUploading ? "Subiendo…" : "Subir logo…"}
                      <input type="file" accept=".svg,.png,.jpg,.jpeg,.webp,image/*" style={{ display: "none" }} onChange={e => { const f = e.target.files?.[0]; if (f) void uploadLogo(f); e.target.value = ""; }} />
                    </label>
                    {brandIdentity.logo && (
                      <button type="button" className="settings-btn" onClick={() => setBrandIdentity(b => ({ ...b, logo: "" }))}>Usar logo por defecto</button>
                    )}
                  </div>
                </div>

                <SectionTitle>Colores de marca</SectionTitle>
                <p className="settings-note">
                  Se aplican a intros, outros, marca de agua, bloques y elementos generados por IA.
                </p>
                <div className="settings-brand-grid">
                  {BRAND_KEYS.map(({ key, label }) => (
                    <div key={key} className="settings-brand-swatch">
                      <ColorPicker
                        variant="swatch"
                        value={brandColors[key] ?? DEFAULT_BRAND_COLORS[key]}
                        onChange={hex => setBrandColors(prev => ({ ...prev, [key]: hex }))}
                        allowTransparent={false}
                      />
                      <div>
                        <div className="settings-brand-label">{label}</div>
                        <div className="settings-brand-hex">
                          {brandColors[key] ?? DEFAULT_BRAND_COLORS[key]}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className="settings-btn"
                  onClick={() => setBrandColors({ ...DEFAULT_BRAND_COLORS })}
                >
                  Restaurar colores por defecto
                </button>

                <SectionTitle>Vista previa</SectionTitle>
                <p className="settings-note">
                  Cómo se verán la intro, la outro y la marca de agua con estos ajustes. Se actualiza al escribir, sin necesidad de exportar.
                </p>
                <div
                  className="settings-brand-preview"
                  style={{ background: brandColors.teal ?? DEFAULT_BRAND_COLORS.teal }}
                >
                  <img
                    className="settings-brand-preview-logo"
                    src={brandIdentity.logo || "/assets/logo-white.svg"}
                    alt=""
                  />
                  <div
                    className="settings-brand-preview-name"
                    style={{ color: brandColors.cream ?? DEFAULT_BRAND_COLORS.cream }}
                  >
                    {brandIdentity.name || "AIEditor"}
                  </div>
                  {brandIdentity.tagline && (
                    <div
                      className="settings-brand-preview-tagline"
                      style={{ color: brandColors.secondary ?? DEFAULT_BRAND_COLORS.secondary }}
                    >
                      {brandIdentity.tagline}
                    </div>
                  )}
                  <div
                    className="settings-brand-preview-bar"
                    style={{ background: brandColors.accent ?? DEFAULT_BRAND_COLORS.accent }}
                  />
                  {brandIdentity.web && (
                    <div
                      className="settings-brand-preview-web"
                      style={{ color: brandColors.text ?? DEFAULT_BRAND_COLORS.text }}
                    >
                      {brandIdentity.web}
                    </div>
                  )}
                  <div className="settings-brand-preview-swatches">
                    {BRAND_KEYS.map(({ key, label }) => (
                      <span
                        key={key}
                        className="settings-brand-preview-dot"
                        style={{ background: brandColors[key] ?? DEFAULT_BRAND_COLORS[key] }}
                        title={label}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}

            {tab === "updates" && (
              <>
                <SectionTitle>Versión instalada</SectionTitle>
                <div className="settings-card settings-version-card">
                  <div className="settings-version-main">
                    v{appVersion.version ?? updateInfo?.currentVersion ?? "—"}
                  </div>
                  <div className="settings-version-meta">
                    {appVersion.commit && <span>commit {appVersion.commit}</span>}
                    {appVersion.branch && <span>rama {appVersion.branch}</span>}
                  </div>
                </div>

                <SectionTitle>Estado en GitHub</SectionTitle>
                {updateChecking && !updateInfo ? (
                  <p className="settings-note">Comprobando…</p>
                ) : updateInfo ? (
                  <div className="settings-card">
                    {updateInfo.checkOk ? (
                      updateInfo.updateAvailable ? (
                        <div className="settings-update-banner available">
                          <strong>Actualización disponible</strong>
                          <span>
                            {updateInfo.latestVersion && `Versión ${updateInfo.latestVersion}`}
                            {updateInfo.commitsBehind > 0 && ` · ${updateInfo.commitsBehind} commit${updateInfo.commitsBehind === 1 ? "" : "s"} nuevos`}
                            {updateInfo.latestCommit && ` (${updateInfo.latestCommit})`}
                          </span>
                        </div>
                      ) : (
                        <div className="settings-update-banner uptodate">
                          <strong>Estás al día</strong>
                          <span>
                            {updateInfo.currentCommit && `Commit ${updateInfo.currentCommit}`}
                          </span>
                        </div>
                      )
                    ) : (
                      <div className="settings-update-banner error">
                        <strong>No se pudo comprobar</strong>
                        <span>¿Clonaste el repo con git y tienes acceso a GitHub?</span>
                      </div>
                    )}

                    {updateInfo.releaseNotes && (
                      <div className="settings-release-notes">
                        <div className="settings-release-title">Notas del último release</div>
                        <pre>{updateInfo.releaseNotes}</pre>
                      </div>
                    )}

                    <div className="settings-update-meta">
                      {updateInfo.checkedAt && (
                        <span>Última comprobación: {formatCheckedAt(updateInfo.checkedAt)}</span>
                      )}
                      {updateInfo.updateCommand && (
                        <span>Comando manual: <code>{updateInfo.updateCommand}</code></span>
                      )}
                    </div>

                    <div className="settings-update-actions">
                      <button
                        type="button"
                        className="settings-btn"
                        disabled={updateChecking}
                        onClick={recheckUpdates}
                      >
                        {updateChecking ? "Comprobando…" : "Comprobar de nuevo"}
                      </button>
                      {onUpdateClick && updateInfo.checkOk && (
                        <button
                          type="button"
                          className="settings-btn settings-btn-accent"
                          onClick={onUpdateClick}
                        >
                          {updateInfo.updateAvailable ? "Actualizar ahora" : "Abrir asistente de actualización"}
                        </button>
                      )}
                      {updateInfo.releaseUrl && (
                        <a href={updateInfo.releaseUrl} target="_blank" rel="noreferrer" className="settings-link">
                          Ver releases en GitHub →
                        </a>
                      )}
                    </div>

                    <p className="settings-note">
                      Al actualizar solo cambia el código del editor. Tus proyectos y archivos en la carpeta de trabajo no se modifican.
                    </p>
                  </div>
                ) : (
                  <p className="settings-note">No se pudo cargar información de actualizaciones.</p>
                )}
              </>
            )}
          </div>
        </div>

        <div className="settings-footer">
          <button type="button" className="settings-btn settings-btn-secondary" onClick={onClose}>
            Cerrar
          </button>
          <button type="button" className="settings-btn settings-btn-primary" onClick={() => void save()} disabled={saving}>
            {saving ? "Guardando…" : saved ? "Guardado" : "Guardar cambios"}
          </button>
        </div>
      </div>
    </div>
  );
}
