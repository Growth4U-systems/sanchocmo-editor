import { useCallback, useEffect, useState } from "react";
import { providerDisplayName, type AiTaskId, type AiTextProvider, type ProviderStatus } from "./iaTasks";
import { IaEngineBadge } from "./IaEngineBadge";

type ModelsPayload = {
  tasks?: Record<string, { provider?: AiTextProvider; model?: string; label?: string }>;
  providers?: ProviderStatus[];
  active?: { textProvider?: AiTextProvider; taskProviders?: Partial<Record<AiTaskId, AiTextProvider>> };
};

/**
 * Selector de IA de la función actual: muestra qué modelo la mueve y permite
 * cambiar de proveedor sin salir del panel (se guarda en config al momento).
 */
export function IaTaskBanner({ task }: { task: AiTaskId }) {
  const [data, setData] = useState<ModelsPayload | null>(null);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(() => {
    fetch("/api/ai/models")
      .then(r => r.json())
      .then((d: ModelsPayload) => setData(d))
      .catch(() => {});
  }, []);

  useEffect(() => { refresh(); }, [refresh, task]);

  if (!data) return null;

  const taskInfo = data.tasks?.[task];
  const provider = taskInfo?.provider ?? data.active?.textProvider ?? "claude";
  const providers = data.providers ?? [];
  const current = providers.find(p => p.id === provider);
  const keyReady = Boolean(current?.configured);
  const explicit = data.active?.taskProviders?.[task];

  const changeProvider = async (id: string) => {
    setSaving(true);
    try {
      // El servidor reemplaza taskProviders entero → enviamos el mapa completo fusionado.
      const map: Record<string, string> = {};
      for (const [k, v] of Object.entries(data.active?.taskProviders ?? {})) {
        if (typeof v === "string" && v) map[k] = v;
      }
      if (id) map[task] = id;
      else delete map[task];
      await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preferences: { aiModels: { taskProviders: map } } }),
      });
      refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <IaEngineBadge
      title="La IA que ejecuta esta función. Cámbiala aquí o afínala en ⚙ Ajustes → IA."
      keyReady={keyReady}
      value={explicit ?? ""}
      disabled={saving}
      defaultOption={{ label: `Predeterminada · ${providerDisplayName(data.active?.textProvider ?? "claude", providers)}` }}
      options={providers.map(p => ({ id: p.id, label: providerDisplayName(p.id, providers), keyReady: p.configured }))}
      modelLabel={taskInfo?.label?.split("·").slice(-1)[0]?.trim()}
      onChange={id => void changeProvider(id)}
    />
  );
}
