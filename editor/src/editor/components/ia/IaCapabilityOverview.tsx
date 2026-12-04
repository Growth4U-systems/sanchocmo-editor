import { IA_CAPABILITIES, NEED_LABELS, type IaNeed } from "./iaCapabilities";

type KeyStatus = {
  hasAnthropic?: boolean;
  hasOpenAI?: boolean;
  hasMinimax?: boolean;
  hasCustom?: boolean;
  hasHiggsfield?: boolean;
  hasHeygen?: boolean;
  /** Proveedor de texto predeterminado listo (lo calcula el servidor) */
  textProviderReady?: boolean;
  visionProviderReady?: boolean;
};

function anyTextProvider(keys: KeyStatus): boolean {
  return keys.textProviderReady ?? !!(keys.hasAnthropic || keys.hasOpenAI || keys.hasMinimax || keys.hasCustom);
}

function needReady(need: IaNeed, keys: KeyStatus): boolean {
  switch (need) {
    case "text":
      return anyTextProvider(keys);
    case "vision":
      return keys.visionProviderReady ?? anyTextProvider(keys);
    case "whisper":
      return true;
    case "minimax-video":
      return !!keys.hasMinimax;
    case "higgsfield-image":
    case "higgsfield-video":
      return !!keys.hasHiggsfield;
    case "heygen-avatar":
      return !!keys.hasHeygen;
    default:
      return false;
  }
}

/** Resumen «N de M funciones listas» para cabeceras compactas. */
export function countReadyCapabilities(keys: KeyStatus): { ready: number; total: number } {
  const total = IA_CAPABILITIES.length;
  const ready = IA_CAPABILITIES.filter(cap => cap.needs.every(n => needReady(n, keys))).length;
  return { ready, total };
}

type Props = {
  compact?: boolean;
  keys?: KeyStatus;
  activeLabels?: {
    text?: string;
    vision?: string;
    media?: string;
    whisper?: string;
  };
};

export function IaCapabilityOverview({ compact, keys = {}, activeLabels }: Props) {
  return (
    <div className={`ia-cap-overview${compact ? " ia-cap-overview--compact" : ""}`}>
      {!compact && (
        <p className="ia-cap-overview-intro">
          Cada función del panel IA usa un <strong>proveedor</strong> y un <strong>modelo</strong>.
          Configúralos abajo o en <span className="ia-cap-link">⚙ Ajustes → IA</span>.
        </p>
      )}

      {(activeLabels?.text || activeLabels?.vision || activeLabels?.media) && (
        <div className="ia-cap-active-row">
          {activeLabels.text && <span className="ia-cap-active-chip">📝 {activeLabels.text}</span>}
          {activeLabels.vision && <span className="ia-cap-active-chip">👁 {activeLabels.vision}</span>}
          {activeLabels.media && <span className="ia-cap-active-chip">🌊 {activeLabels.media}</span>}
          {activeLabels.whisper && <span className="ia-cap-active-chip">🎙 {activeLabels.whisper}</span>}
        </div>
      )}

      <div className="ia-cap-grid">
        {IA_CAPABILITIES.map(cap => {
          const ready = cap.needs.every(n => needReady(n, keys));
          return (
            <article key={cap.id} className={`ia-cap-card${ready ? "" : " ia-cap-card--blocked"}`}>
              <div className="ia-cap-card-head">
                <span className="ia-cap-icon" aria-hidden>{cap.icon}</span>
                <div>
                  <div className="ia-cap-title">{cap.title}</div>
                  <div className="ia-cap-where">{cap.where}</div>
                </div>
                <span className={`ia-cap-status${ready ? " ok" : ""}`} title={ready ? "Listo" : "Falta conectar un proveedor"}>
                  {ready ? "✓" : "!"}
                </span>
              </div>
              {!compact && <p className="ia-cap-what">{cap.what}</p>}
              <div className="ia-cap-needs">
                {cap.optionalNeeds?.map(n => (
                  <span key={n} className="ia-cap-need-tag" title={needReady(n, keys) ? "Disponible" : "Configura un proveedor para usar referencias visuales"}>
                    {NEED_LABELS[n].label} · opcional
                  </span>
                ))}
                {cap.needs.map(n => (
                  <span key={n} className="ia-cap-need-tag" title={NEED_LABELS[n].keyName}>
                    {NEED_LABELS[n].label}
                  </span>
                ))}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
