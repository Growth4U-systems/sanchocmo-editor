import { useEffect, useState } from "react";

type ProviderId = "claude" | "claude-code" | "codex" | "openai" | "minimax" | "custom" | "higgsfield" | "heygen" | "whisper";

const PROVIDERS: { id: ProviderId; name: string; logo: string }[] = [
  { id: "claude", name: "Claude", logo: "/assets/ai/claude.svg" },
  { id: "openai", name: "OpenAI", logo: "/assets/ai/openai.svg" },
  { id: "minimax", name: "MiniMax", logo: "/assets/ai/minimax.svg" },
  { id: "higgsfield", name: "Higgsfield", logo: "/assets/ai/higgsfield.svg" },
  { id: "whisper", name: "Whisper", logo: "/assets/ai/whisper.svg" },
];

type StatusPayload = {
  anthropic?: boolean;
  claudeCode?: boolean;
  codex?: boolean;
  openai?: boolean;
  minimax?: boolean;
  custom?: boolean;
  customName?: string;
  higgsfield?: boolean;
  heygen?: boolean;
  whisper?: { available?: boolean; modelReady?: boolean };
};

function isReady(id: ProviderId, status: StatusPayload): boolean {
  switch (id) {
    case "claude": return !!status.anthropic;
    case "claude-code": return !!status.claudeCode;
    case "codex": return !!status.codex;
    case "openai": return !!status.openai;
    case "minimax": return !!status.minimax;
    case "custom": return !!status.custom;
    case "higgsfield": return !!status.higgsfield;
    case "heygen": return !!status.heygen;
    case "whisper": return status.whisper?.available !== false;
  }
}

export function HomeAiProviders({ onOpenSettings }: { onOpenSettings: () => void }) {
  const [status, setStatus] = useState<StatusPayload | null>(null);

  useEffect(() => {
    fetch("/api/status")
      .then(r => r.json())
      .then((d: StatusPayload) => setStatus(d))
      .catch(() => {});
  }, []);

  // Custom y Claude Code solo se muestran si están configurados/detectados (evita avisos permanentes).
  let providers = status?.custom
    ? [...PROVIDERS.slice(0, 3), { id: "custom" as const, name: status.customName || "Custom", logo: "/assets/ai/custom.svg" }, ...PROVIDERS.slice(3)]
    : PROVIDERS;
  if (status?.claudeCode) {
    providers = [providers[0]!, { id: "claude-code" as const, name: "Claude Code", logo: "/assets/ai/claude.svg" }, ...providers.slice(1)];
  }
  if (status?.codex) providers = [...providers, { id: "codex", name: "Codex local", logo: "/assets/ai/openai.svg" }];
  if (status?.heygen) providers = [...providers, { id: "heygen", name: "HeyGen", logo: "/assets/ai/heygen.svg" }];
  const readyCount = status
    ? providers.filter(p => isReady(p.id, status)).length
    : null;

  return (
    <div className="home-ai" aria-label="Integraciones de IA">
      <span className="home-ai-label">
        IA{readyCount !== null && (
          <span className="home-ai-count">{readyCount}/{providers.length}</span>
        )}
      </span>
      <div className="home-ai-chips">
        {providers.map(p => {
          const ready = status ? isReady(p.id, status) : null;
          return (
            <span
              key={p.id}
              className={`home-ai-chip${ready === true ? " ok" : ready === false ? " warn" : ""}`}
              title={
                ready === false
                  ? `${p.name}: falta configurar`
                  : ready
                    ? `${p.name}: listo`
                    : p.name
              }
            >
              <img src={p.logo} alt="" className="home-ai-logo" width={14} height={14} />
              <span className="home-ai-chip-name">{p.name}</span>
              <span className="home-ai-dot" aria-hidden />
            </span>
          );
        })}
      </div>
      <button type="button" className="home-ai-link" onClick={onOpenSettings}>
        Configurar
      </button>
    </div>
  );
}
