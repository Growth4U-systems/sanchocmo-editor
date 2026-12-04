import { useState } from "react";
import type { ProviderStatus } from "../ia/iaTasks";

export type ProviderDraft = { apiKey: string; baseUrl: string; name?: string };

type Props = {
  provider: Pick<ProviderStatus, "id" | "label" | "vendor" | "desc" | "docUrl" | "freeModel" | "keyOptional"> & Partial<ProviderStatus>;
  /** Estado real (desde /api/ai/models). Puede faltar si aún carga. */
  status?: ProviderStatus;
  draft: ProviderDraft;
  textModel: string;
  visionModel: string;
  onDraftChange: (patch: Partial<ProviderDraft>) => void;
  onTextModelChange: (v: string) => void;
  onVisionModelChange: (v: string) => void;
  onTest: () => Promise<{ ok: boolean; message: string }>;
  /** true = esta IA mueve el editor (proveedor predeterminado). */
  isDefault?: boolean;
  onRefresh?: () => Promise<void>;
  /** Marca esta IA como predeterminada. */
  onMakeDefault?: () => void;
};

function SourceBadge({ source, what }: { source?: string; what: string }) {
  if (source === "env") {
    return <span className="settings-badge settings-badge--env" title={`${what} definida en .env; lo que guardes aquí tendrá prioridad`}>.env</span>;
  }
  if (source === "config") return <span className="settings-badge settings-badge--ok" title={`${what} guardada en Ajustes`}>guardada</span>;
  return null;
}

/**
 * Tarjeta de un proveedor de IA. Cerrada solo muestra nombre + estado;
 * al seleccionarla se despliega lo mínimo para conectar (key o CLI) + probar.
 */
export function ProviderCard({
  provider, status, draft, textModel, visionModel,
  onDraftChange, onTextModelChange, onVisionModelChange, onTest,
  isDefault, onMakeDefault, onRefresh,
}: Props) {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  // Todas cerradas al entrar: los campos de key/URL solo aparecen al seleccionar la tarjeta.
  const [open, setOpen] = useState(false);

  const configured = status?.configured ?? false;
  const isCustom = provider.id === "custom";
  const isCodex = provider.id === "codex";
  const isCli = provider.id === "claude-code" || isCodex;
  const displayName = status?.name && isCustom ? status.name : provider.label;
  const presets = status?.baseUrlPresets ?? [];
  const suggestions = status?.suggestions ?? [];

  const runTest = async () => {
    setTesting(true);
    setResult(null);
    try {
      setResult(await onTest());
    } catch {
      setResult({ ok: false, message: "No se pudo comprobar la conexión" });
    } finally {
      setTesting(false);
    }
  };

  const testRow = (
    <div className="settings-provider-actions">
      <button type="button" className="settings-btn" disabled={testing} onClick={() => void runTest()}>
        {testing ? "Probando…" : "Probar conexión"}
      </button>
      {result && (
        <span className={`settings-test-result ${result.ok ? "ok" : "err"}`}>{result.ok ? "✓" : "✕"} {result.message}</span>
      )}
      {!result && draft.apiKey.trim() !== "" && (
        <span className="settings-field-hint">Pulsa «Guardar cambios» abajo para conservar la key.</span>
      )}
    </div>
  );

  // Control «predeterminada»: la IA marcada mueve todo el editor.
  const defaultControl = onMakeDefault && (
    <div className="settings-default-row">
      {isDefault ? (
        <span className="settings-note" style={{ margin: 0 }}>★ Es tu IA predeterminada: mueve todo el editor.</span>
      ) : (
        <button
          type="button"
          className="settings-btn"
          disabled={!configured}
          title={configured ? "Todas las funciones IA usarán esta IA" : "Conéctala y prueba la conexión para poder elegirla"}
          onClick={onMakeDefault}
        >
          ★ Usar esta IA
        </button>
      )}
    </div>
  );

  return (
    <div className={`settings-key-row settings-provider-card${configured ? " configured" : ""}`}>
      <button type="button" className="settings-key-header settings-provider-toggle" onClick={() => setOpen(v => !v)} aria-expanded={open}>
        <span className="settings-provider-chevron" aria-hidden>{open ? "▾" : "▸"}</span>
        <div>
          <div className="settings-key-label">
            {displayName} <span className="settings-provider-vendor">{provider.vendor}</span>
            {isDefault && <span className="settings-default-badge">★ Predeterminada</span>}
          </div>
          {open && <div className="settings-key-desc">{provider.desc}</div>}
        </div>
        <span className={`settings-status-pill ${configured ? "ok" : "warn"}`}>
          {configured ? (isCli ? "● Sesión detectada" : "● Configurada") : "○ Sin conectar"}
        </span>
      </button>

      {open && status?.capabilities && <p className="settings-note">
        {status.capabilities.textTest ? `Texto probado con ${status.capabilities.textTest.model} (${status.capabilities.textTest.ms} ms).` : "Esta conexión aún no se ha probado en esta sesión."}
        {" "}{status.capabilities.adapter.tools === "plan-with-repair" ? "Edita el vídeo mediante propuestas que revisas antes de aplicar." : status.capabilities.adapter.tools === "native" ? "Puede editar el vídeo paso a paso, viendo cada cambio antes del siguiente." : "Aún no se ha comprobado cómo edita el vídeo esta conexión."}
        {" "}{status.capabilities.adapter.vision === "unsupported" ? "No puede analizar imágenes con esta conexión." : "La prueba de texto no comprueba si puede analizar imágenes."}
      </p>}
      {open && isCli && (
        <div className="settings-provider-body">
          {isCodex ? (
            <>
              <p className="settings-note">
                {status?.cli?.error ?? `Sesión de ChatGPT detectada · ${status?.cli?.version ?? "Codex"}.`}
              </p>
              <p className="settings-note">
                Instala Codex CLI y ejecuta <code>codex login</code> en una terminal.
                Después pulsa «Comprobar sesión».
                {" "}<a href="https://developers.openai.com/codex/cli" target="_blank" rel="noreferrer" className="settings-link">Guía de instalación →</a>
              </p>
              <p className="settings-note">
                Consume los límites de tu cuenta de ChatGPT y necesita internet.
                Si falla, no cambia a una API de pago. Para referencias visuales, elige otro proveedor en «Modelo por función».
              </p>
              <label className="settings-field">
                <span className="settings-field-label">Modelo de Codex (opcional)</span>
                <input className="settings-input" value={textModel} spellCheck={false} placeholder="Predeterminado de Codex" onChange={e => onTextModelChange(e.target.value)} />
              </label>
              <button type="button" className="settings-btn" disabled={testing} onClick={async () => {
                setTesting(true); setResult(null);
                try { await onRefresh?.(); }
                catch { setResult({ ok: false, message: "No se pudo comprobar la sesión de Codex" }); }
                finally { setTesting(false); }
              }}>Comprobar sesión</button>
            </>
          ) : status?.cli?.installed ? (
            <p className="settings-note">
              {status.cli.error ?? `Sesión detectada · ${status.cli.version ?? "Claude Code"}.`}
              Si la prueba falla, ejecuta <code>claude</code> en una terminal e inicia sesión.
            </p>
          ) : (
            <p className="settings-note">
              {status?.cli?.error ?? "No se encontró el comando `claude`."}
              {" "}
              {provider.docUrl && (
                <a href={provider.docUrl} target="_blank" rel="noreferrer" className="settings-link">Instalar Claude Code →</a>
              )}
            </p>
          )}
          {!isCodex && <button type="button" className="settings-btn" disabled={testing} onClick={async () => {
            setTesting(true); setResult(null);
            try { await onRefresh?.(); } catch { setResult({ ok: false, message: "No se pudo comprobar la sesión." }); }
            finally { setTesting(false); }
          }}>Comprobar sesión</button>}
          {testRow}
          {defaultControl}
        </div>
      )}

      {open && !isCli && (
        <div className="settings-provider-body">
          {isCustom && (
            <label className="settings-field">
              <span className="settings-field-label"><span>Nombre</span><span className="settings-field-hint">solo para mostrar</span></span>
              <input
                className="settings-input"
                value={draft.name ?? ""}
                placeholder="Ollama, OpenRouter, Mi servidor…"
                onChange={e => onDraftChange({ name: e.target.value })}
              />
            </label>
          )}

          <label className="settings-field">
            <span className="settings-field-label">
              <span>API key {provider.keyOptional && <em className="settings-field-hint">(opcional en servidores locales)</em>}</span>
              <SourceBadge source={status?.keySource} what="Key" />
            </span>
            <input
              type="password"
              className="settings-input"
              value={draft.apiKey}
              autoComplete="new-password"
              onChange={e => onDraftChange({ apiKey: e.target.value })}
              placeholder={status?.keyMask ? `••••••••${status.keyMask.slice(-4)}` : status?.keySource === "env" ? "definida en .env" : "Pega tu API key"}
            />
            {provider.docUrl && (
              <a href={provider.docUrl} target="_blank" rel="noreferrer" className="settings-link">Obtener API key →</a>
            )}
          </label>

          {isCustom ? (
            <label className="settings-field">
              <span className="settings-field-label">
                <span>URL base</span>
                <SourceBadge source={status?.baseUrlSource} what="URL" />
              </span>
              <input
                className="settings-input"
                autoComplete="off"
                list={`provider-base-urls-${provider.id}`}
                value={draft.baseUrl}
                spellCheck={false}
                placeholder="http://localhost:11434/v1"
                onChange={e => onDraftChange({ baseUrl: e.target.value })}
              />
              {presets.length > 0 && (
                <datalist id={`provider-base-urls-${provider.id}`}>
                  {presets.map(p => <option key={p.url} value={p.url}>{p.hint ? `${p.label} · ${p.hint}` : p.label}</option>)}
                </datalist>
              )}
              {presets.length > 0 && (
                <div className="settings-preset-row">
                  {presets.slice(0, 6).map(p => (
                    <button key={p.url} type="button" className="settings-chip" onClick={() => onDraftChange({ baseUrl: p.url, name: draft.name || p.label.replace(/ \(.*\)$/, "") })}>
                      {p.label.replace(/ \(.*\)$/, "")}
                    </button>
                  ))}
                </div>
              )}
            </label>
          ) : (
            <details className="settings-adv-inline">
              <summary>Opciones avanzadas</summary>
              <label className="settings-field" style={{ marginTop: 8 }}>
                <span className="settings-field-label">
                  <span>URL base <em className="settings-field-hint">(solo si usas un proxy)</em></span>
                  <SourceBadge source={status?.baseUrlSource} what="URL" />
                </span>
                <input
                  className="settings-input"
                  autoComplete="off"
                  value={draft.baseUrl}
                  spellCheck={false}
                  placeholder={status?.defaultBaseUrl ?? "por defecto"}
                  onChange={e => onDraftChange({ baseUrl: e.target.value })}
                />
              </label>
            </details>
          )}

          {provider.freeModel && (
            <div className="ia-select-row">
              <label className="settings-field">
                <span className="settings-field-label"><span>Modelo (texto)</span></span>
                <input
                  className="settings-input"
                  autoComplete="off"
                  list="custom-model-suggestions"
                  value={textModel}
                  spellCheck={false}
                  placeholder="llama3.3, deepseek-chat, gemini-2.5-flash…"
                  onChange={e => onTextModelChange(e.target.value)}
                />
              </label>
              <label className="settings-field">
                <span className="settings-field-label"><span>Modelo (visión)</span><span className="settings-field-hint">vacío = mismo que texto</span></span>
                <input
                  className="settings-input"
                  autoComplete="off"
                  list="custom-model-suggestions"
                  value={visionModel}
                  spellCheck={false}
                  placeholder="llava, gemma3:12b, gemini-2.5-flash…"
                  onChange={e => onVisionModelChange(e.target.value)}
                />
              </label>
              <datalist id="custom-model-suggestions">
                {suggestions.map(s => <option key={s.id} value={s.id}>{s.hint ? `${s.label} · ${s.hint}` : s.label}</option>)}
              </datalist>
            </div>
          )}

          {testRow}
          {defaultControl}
        </div>
      )}
    </div>
  );
}
