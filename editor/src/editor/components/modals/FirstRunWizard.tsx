import React, { useEffect, useState } from "react";
import { FALLBACK_PROVIDERS, type AiTextProvider, type ProviderStatus } from "../ia/iaTasks";

export type FirstRunKeys = {
  textProvider?: AiTextProvider;
  anthropicKey?: string;
  openaiKey?: string;
  minimaxKey?: string;
  llm?: {
    claude?: { baseUrl?: string };
    openai?: { baseUrl?: string };
    minimax?: { baseUrl?: string };
    custom?: { name?: string; baseUrl?: string; apiKey?: string };
  };
  aiModels?: { customText?: string; customVision?: string };
};

type Props = {
  onSubmit: (keys: FirstRunKeys) => void;
  onSkip: () => void;
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "8px 10px",
  background: "var(--surface)",
  border: "1.5px solid var(--border-soft)",
  borderRadius: 6,
  color: "var(--text)",
  fontSize: 12,
  fontFamily: "monospace",
  boxSizing: "border-box",
};

const labelStyle: React.CSSProperties = {
  fontSize: 11,
  color: "var(--text-2)",
  display: "block",
  marginBottom: 4,
  marginTop: 8,
};

const cardStyle = (active: boolean): React.CSSProperties => ({
  textAlign: "left", padding: "12px 14px", borderRadius: 10, cursor: "pointer",
  background: active ? "rgba(99, 102, 241, 0.15)" : "var(--surface)",
  border: `1.5px solid ${active ? "var(--accent)" : "var(--border-soft)"}`,
  color: "var(--text)",
});

function trimKey(v: string): string | undefined {
  const t = v.trim();
  return t || undefined;
}

type ProviderLite = Pick<ProviderStatus, "id" | "label" | "vendor" | "desc" | "freeModel" | "keyOptional"> & Partial<ProviderStatus>;

/** Caminos guiados del primer arranque. */
type WizardPath = "codex" | "claude-code" | "api" | "free";

const PATHS: { id: WizardPath; icon: string; title: string; desc: string }[] = [
  { id: "codex", icon: "💻", title: "Usar Codex con ChatGPT", desc: "Conecta la sesión de Codex de este equipo. Consume los límites de tu cuenta; necesita internet." },
  {
    id: "claude-code",
    icon: "💻",
    title: "Tengo Claude Code en este equipo",
    desc: "Usa tu suscripción de Claude (Pro/Max) a través del CLI local. Sin API key. Experimental.",
  },
  {
    id: "api",
    icon: "🔑",
    title: "Tengo una API key",
    desc: "Claude, OpenAI, MiniMax, OpenRouter, Groq… Pega tu key y listo.",
  },
  {
    id: "free",
    icon: "🆓",
    title: "Quiero empezar gratis",
    desc: "Ollama en tu equipo (modelos locales, sin cuenta ni pago).",
  },
];

export function FirstRunWizard({ onSubmit, onSkip }: Props) {
  const [providers, setProviders] = useState<ProviderLite[]>(FALLBACK_PROVIDERS);
  const [path, setPath] = useState<WizardPath | null>(null);
  const [selected, setSelected] = useState<AiTextProvider>("claude");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [customName, setCustomName] = useState("");
  const [model, setModel] = useState("");
  const [minimaxKey, setMinimaxKey] = useState("");
  const [userDataDir, setUserDataDir] = useState("");
  const [testing, setTesting] = useState(false);
  const [testMsg, setTestMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/status")
      .then(r => r.json())
      .then((s: { userDataDir?: string; workspaceDir?: string }) => {
        setUserDataDir(s.workspaceDir ?? s.userDataDir ?? "");
      })
      .catch(() => {});
    fetch("/api/ai/models")
      .then(r => r.json())
      .then((d: { providers?: ProviderStatus[] }) => {
        if (d.providers?.length) setProviders(d.providers);
      })
      .catch(() => {});
  }, []);

  const current = providers.find(p => p.id === selected) ?? providers[0]!;
  const claudeCode = providers.find(p => p.id === "claude-code");
  const cliInstalled = Boolean(claudeCode?.cli?.installed);
  const isCustom = selected === "custom";
  const isCli = selected === "claude-code" || selected === "codex";
  const presets = current.baseUrlPresets ?? [];

  const choosePath = (p: WizardPath) => {
    setPath(p);
    setTestMsg(null);
    setApiKey("");
    setModel(""); setBaseUrl("");
    if (p === "claude-code" || p === "codex") {
      setSelected(p);
    } else if (p === "free") {
      setSelected("custom");
      setBaseUrl("http://localhost:11434/v1");
      setCustomName("Ollama");
      setModel("llama3.3");
    } else {
      setSelected("claude");
      setBaseUrl("");
      setCustomName("");
      setModel("");
    }
  };

  const buildPayload = (): FirstRunKeys => {
    const payload: FirstRunKeys = { textProvider: selected };
    const key = trimKey(apiKey);
    if (selected === "claude" && key) payload.anthropicKey = key;
    if (selected === "openai" && key) payload.openaiKey = key;
    if (selected === "minimax" && key) payload.minimaxKey = key;
    if (selected !== "minimax" && trimKey(minimaxKey)) payload.minimaxKey = trimKey(minimaxKey);
    const url = trimKey(baseUrl);
    if (isCustom) {
      payload.llm = { custom: { name: trimKey(customName), baseUrl: url, apiKey: key } };
      if (trimKey(model)) payload.aiModels = { customText: trimKey(model) };
    } else if (url && !isCli) {
      payload.llm = { [selected]: { baseUrl: url } } as FirstRunKeys["llm"];
    }
    return payload;
  };

  const testConnection = async () => {
    setTesting(true);
    setTestMsg(null);
    try {
      const res = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: selected,
          apiKey: trimKey(apiKey),
          baseUrl: trimKey(baseUrl),
          name: trimKey(customName),
          model: trimKey(model),
        }),
      });
      const data = await res.json() as { ok?: boolean; ms?: number; model?: string; error?: string };
      setTestMsg(res.ok && data.ok
        ? { ok: true, text: `Conectado · ${data.model} · ${data.ms} ms` }
        : { ok: false, text: data.error ?? `Error ${res.status}` });
    } catch (e) {
      setTestMsg({ ok: false, text: e instanceof Error ? e.message : "Error de red" });
    } finally {
      setTesting(false);
    }
  };

  const hasAnyConfig = Boolean(
    trimKey(apiKey) || trimKey(minimaxKey)
    || (isCustom && trimKey(baseUrl))
    || (selected === "claude-code" && cliInstalled)
    || (selected === "codex" && testMsg?.ok),
  );

  return (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", zIndex: 300,
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <div style={{
        background: "var(--panel)", border: "1px solid var(--border)",
        borderRadius: 14, padding: 32, maxWidth: 600, width: "92%",
        boxShadow: "0 16px 48px rgba(0,0,0,0.5)", maxHeight: "90vh", overflowY: "auto",
      }}>
        <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>🎬 Bienvenido a AIEditor</h2>
        <p style={{ fontSize: 12, color: "var(--text-2)", marginBottom: 16 }}>
          {path === null
            ? "¿Cómo quieres conectar la IA? Elige un camino — podrás cambiarlo cuando quieras en ⚙ Ajustes → IA. Los subtítulos (Whisper) funcionan en local sin API key."
            : "Configura tu IA y pulsa «Probar conexión» para comprobar que todo funciona."}
        </p>

        {/* Paso 1 — elegir camino */}
        {path === null && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 16 }}>
            {PATHS.map(p => (
              <button key={p.id} type="button" onClick={() => choosePath(p.id)} style={cardStyle(false)}>
                <div style={{ fontWeight: 700, fontSize: 13 }}>
                  {p.icon} {p.title}
                  {p.id === "claude-code" && cliInstalled && (
                    <span style={{ marginLeft: 6, color: "var(--accent)", fontSize: 11 }}>● CLI detectado</span>
                  )}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-2)", marginTop: 3, lineHeight: 1.4 }}>{p.desc}</div>
              </button>
            ))}
          </div>
        )}

        {/* Paso 2 — configurar el camino elegido */}
        {path !== null && (
          <>
            <button
              type="button" className="tpl-btn"
              style={{ marginBottom: 12, fontSize: 11 }}
              onClick={() => { setPath(null); setTestMsg(null); }}
            >
              ← Elegir otro camino
            </button>

            {path === "api" && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8, marginBottom: 14 }}>
                {providers.filter(p => p.id !== "claude-code" && p.id !== "codex").map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => { setSelected(p.id); setTestMsg(null); setApiKey(""); setBaseUrl(""); }}
                    style={cardStyle(selected === p.id)}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13 }}>
                      {p.label} <span style={{ fontWeight: 400, color: "var(--text-3)", fontSize: 11 }}>{p.vendor}</span>
                      {p.configured && <span style={{ marginLeft: 6, color: "var(--accent)", fontSize: 11 }}>● listo</span>}
                    </div>
                    <div style={{ fontSize: 11, color: "var(--text-2)", marginTop: 3, lineHeight: 1.4 }}>{p.desc}</div>
                  </button>
                ))}
              </div>
            )}

            <div style={{
              background: "var(--surface)", border: "1px solid var(--border-soft)",
              borderRadius: 8, padding: 12, marginBottom: 14,
            }}>
              {path === "codex" && (
                <div style={{ fontSize: 12, lineHeight: 1.5 }}>
                  <p>Instala <a href="https://developers.openai.com/codex/cli" target="_blank" rel="noreferrer">Codex CLI</a> y ejecuta <code>codex login</code> para iniciar sesión con ChatGPT. Después pulsa «Probar conexión».</p>
                  <p>Las propuestas se revisan en el editor antes de aplicarlas. Las referencias visuales requieren otro proveedor. Si Codex falla, no se cambia a una API de pago.</p>
                </div>
              )}
              {path === "claude-code" && (
                <div style={{ fontSize: 12, lineHeight: 1.5 }}>
                  {cliInstalled ? (
                    <p style={{ margin: 0, color: "var(--text-2)" }}>
                      ✓ CLI detectado (<code>{claudeCode?.cli?.version ?? "instalado"}</code>).
                      Se usará la sesión de Claude Code de este equipo — tu suscripción, sin API key.
                      Si la prueba falla, abre una terminal, ejecuta <code>claude</code> e inicia sesión.
                    </p>
                  ) : (
                    <p style={{ margin: 0, color: "var(--text-2)" }}>
                      No se detectó el comando <code>claude</code>. Instálalo con{" "}
                      <code>npm install -g @anthropic-ai/claude-code</code>, ejecuta <code>claude</code> para
                      iniciar sesión y reinicia el editor.{" "}
                      <a href="https://claude.com/claude-code" target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>
                        Más info →
                      </a>
                    </p>
                  )}
                  <p style={{ margin: "8px 0 0", fontSize: 11, color: "var(--text-3)" }}>
                    ⚠ Vía local y experimental: consume los límites de tu suscripción (ventanas de 5 h).
                  </p>
                </div>
              )}

              {path === "free" && (
                <p style={{ margin: "0 0 6px", fontSize: 11, color: "var(--text-3)", lineHeight: 1.5 }}>
                  Con <a href="https://ollama.com" target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>Ollama</a> instalado,
                  ejecuta <code>ollama pull llama3.3</code> en una terminal y prueba la conexión.
                  También puedes usar aquí cualquier endpoint OpenAI-compatible.
                </p>
              )}

              {isCustom && (
                <>
                  <label style={labelStyle}>Nombre (para mostrar)</label>
                  <input autoComplete="off" value={customName} onChange={e => setCustomName(e.target.value)} placeholder="Ollama, OpenRouter, Groq…" style={inputStyle} />
                  <label style={labelStyle}>URL base (OpenAI-compatible)</label>
                  <input
                    list="wizard-base-urls"
                    autoComplete="off"
                    value={baseUrl}
                    onChange={e => setBaseUrl(e.target.value)}
                    placeholder="http://localhost:11434/v1"
                    style={inputStyle}
                    spellCheck={false}
                  />
                  <datalist id="wizard-base-urls">
                    {presets.map(p => <option key={p.url} value={p.url}>{p.label}</option>)}
                  </datalist>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                    {presets.slice(0, 6).map(p => (
                      <button
                        key={p.url}
                        type="button"
                        className="settings-chip"
                        onClick={() => { setBaseUrl(p.url); setCustomName(p.label.replace(/ \(.*\)$/, "")); }}
                      >
                        {p.label.replace(/ \(.*\)$/, "")}
                      </button>
                    ))}
                  </div>
                  <label style={labelStyle}>Modelo</label>
                  <input
                    autoComplete="off"
                    list="wizard-models"
                    value={model}
                    onChange={e => setModel(e.target.value)}
                    placeholder="llama3.3, deepseek-chat, gemini-2.5-flash…"
                    style={inputStyle}
                    spellCheck={false}
                  />
                  <datalist id="wizard-models">
                    {(current.suggestions ?? []).map(s => <option key={s.id} value={s.id}>{s.hint ? `${s.label} · ${s.hint}` : s.label}</option>)}
                  </datalist>
                </>
              )}

              {!isCli && (
                <>
                  <label style={labelStyle}>
                    API key de {current.label}{current.keyOptional ? " (opcional para servidores locales)" : ""}
                    {current.docUrl && (
                      <>
                        {" · "}
                        <a href={current.docUrl} target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>obtener key</a>
                      </>
                    )}
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={apiKey}
                    onChange={e => setApiKey(e.target.value)}
                    placeholder={current.configured ? "ya configurada (deja vacío para mantenerla)" : "Pega tu API key"}
                    style={inputStyle}
                  />
                </>
              )}

              {!isCustom && !isCli && (
                <>
                  <label style={labelStyle}>URL base (opcional, solo si usas un proxy)</label>
                  <input autoComplete="off" value={baseUrl} onChange={e => setBaseUrl(e.target.value)} placeholder={current.defaultBaseUrl ?? "por defecto"} style={inputStyle} spellCheck={false} />
                </>
              )}

              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
                <button type="button" className="settings-btn" style={{ whiteSpace: "nowrap" }} disabled={testing} onClick={() => void testConnection()}>
                  {testing ? "Probando…" : "Probar conexión"}
                </button>
                {testMsg && (
                  <span style={{ fontSize: 11, color: testMsg.ok ? "var(--accent)" : "#ff7b7b" }}>
                    {testMsg.ok ? "✓" : "✕"} {testMsg.text}
                  </span>
                )}
              </div>
            </div>

            {path === "api" && selected !== "minimax" && (
              <details style={{ marginBottom: 14, fontSize: 12 }}>
                <summary style={{ cursor: "pointer", color: "var(--text-2)" }}>🌊 Generación de vídeo con IA (MiniMax, opcional)</summary>
                <div style={{ padding: "8px 0 0" }}>
                  <p style={{ fontSize: 11, color: "var(--text-3)", margin: "0 0 6px" }}>
                    Para <strong>IA → Media IA</strong> (texto→vídeo, imagen→vídeo). Key en{" "}
                    <a href="https://platform.minimax.io/" target="_blank" rel="noreferrer" style={{ color: "var(--accent)" }}>platform.minimax.io</a>.
                  </p>
                  <input type="password" autoComplete="new-password" value={minimaxKey} onChange={e => setMinimaxKey(e.target.value)} placeholder="MINIMAX_API_KEY (opcional)" style={inputStyle} />
                </div>
              </details>
            )}
          </>
        )}

        <div style={{
          background: "var(--surface)", border: "1px solid var(--border-soft)",
          borderRadius: 8, padding: 12, marginBottom: 16, fontSize: 11,
        }}>
          <div style={{ color: "var(--text-3)", marginBottom: 4 }}>📁 Carpeta de trabajo</div>
          <div style={{ fontFamily: "monospace", color: "var(--text)", wordBreak: "break-all" }}>
            {userDataDir || "~/AIEditor"}
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, flexDirection: "column" }}>
          {path !== null && (
            <button type="button" className="btn-ia" style={{ width: "100%" }} onClick={() => onSubmit(buildPayload())}>
              {hasAnyConfig ? "Guardar y empezar" : "Empezar (configuraré la IA más tarde)"}
            </button>
          )}
          <button type="button" className="tpl-btn" style={{ width: "100%" }} onClick={onSkip}>
            Saltar configuración →
          </button>
        </div>
      </div>
    </div>
  );
}
