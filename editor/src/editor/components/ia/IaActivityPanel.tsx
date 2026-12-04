import { useCallback, useEffect, useState } from "react";

type AiErrorType = "auth" | "quota" | "network" | "other";

type AiCallLog = {
  ts: number;
  kind: "text" | "vision";
  provider: string;
  model: string;
  task?: string;
  ms: number;
  ok: boolean;
  chars?: number;
  error?: string;
  errorType?: AiErrorType;
  cancelled?: boolean;
};

/**
 * Icono + etiqueta por categoría de error (T12 item 5, "errores tipados") —
 * antes todo fallo se veía igual (✗ + el mensaje crudo); distinguir de un
 * vistazo "corrige tu API key" de "espera y reintenta" de "sin conexión" sin
 * tener que leer el texto completo.
 */
const ERROR_TYPE_META: Record<AiErrorType, { icon: string; label: string }> = {
  auth: { icon: "🔑", label: "Clave/autenticación" },
  quota: { icon: "⏳", label: "Límite o crédito" },
  network: { icon: "📡", label: "Sin conexión" },
  other: { icon: "✗", label: "Error" },
};

function timeAgo(ts: number): string {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `hace ${s}s`;
  if (s < 3600) return `hace ${Math.round(s / 60)}m`;
  return `hace ${Math.round(s / 3600)}h`;
}

/**
 * Actividad IA — últimas llamadas del servidor (GET /api/ai/log).
 * Para depurar sin abrir la terminal: qué proveedor/modelo respondió, cuánto
 * tardó y el error exacto si falló.
 */
export function IaActivityPanel() {
  const [calls, setCalls] = useState<AiCallLog[] | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(() => {
    setLoading(true);
    fetch("/api/ai/log")
      .then(r => r.json())
      .then((d: { calls?: AiCallLog[] }) => setCalls(d.calls ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <div className="settings-ia-block">
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <h4 className="settings-ia-block-title" style={{ margin: 0 }}>📈 Actividad IA</h4>
        <button type="button" className="tpl-btn" style={{ marginLeft: "auto", fontSize: 10 }} disabled={loading} onClick={refresh}>
          {loading ? "…" : "↻ Actualizar"}
        </button>
      </div>
      <p className="settings-ia-block-desc">
        Últimas llamadas a la IA de esta sesión del servidor (proveedor, modelo, duración y errores).
      </p>
      {calls === null && <p className="settings-note">Cargando…</p>}
      {calls?.length === 0 && <p className="settings-note">Aún no hay llamadas. Usa cualquier función IA y vuelve aquí.</p>}
      {Boolean(calls?.length) && (
        <div style={{ maxHeight: 220, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
          {calls!.map((c, i) => (
            <div
              key={`${c.ts}-${i}`}
              style={{
                display: "flex", flexWrap: "wrap", gap: 6, alignItems: "baseline",
                fontSize: 11, padding: "5px 8px", borderRadius: 6,
                background: "var(--surface)",
                border: `1px solid ${c.ok ? "var(--border-soft)" : c.cancelled ? "var(--border-soft)" : "rgba(255, 100, 100, 0.4)"}`,
              }}
            >
              <span>{c.ok ? "✓" : c.cancelled ? "⏹" : ERROR_TYPE_META[c.errorType ?? "other"].icon}</span>
              <strong>{c.provider}</strong>
              <code style={{ fontSize: 10 }}>{c.model}</code>
              {c.task && <span style={{ color: "var(--text-3)" }}>{c.task}</span>}
              <span style={{ color: "var(--text-3)" }}>{(c.ms / 1000).toFixed(1)}s</span>
              <span style={{ marginLeft: "auto", color: "var(--text-3)" }}>{timeAgo(c.ts)}</span>
              {!c.ok && c.cancelled && (
                <div style={{ width: "100%", color: "var(--text-3)", fontSize: 10, lineHeight: 1.4 }}>Cancelado por el usuario</div>
              )}
              {!c.ok && !c.cancelled && c.error && (
                <div style={{ width: "100%", color: "#ff9b9b", fontSize: 10, lineHeight: 1.4 }}>
                  <strong>{ERROR_TYPE_META[c.errorType ?? "other"].label}:</strong> {c.error}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
