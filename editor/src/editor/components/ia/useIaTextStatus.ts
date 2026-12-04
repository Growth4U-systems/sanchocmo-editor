import { useEffect, useState } from "react";
import { providerDisplayName, type AiTaskId, type AiTextProvider, type ProviderStatus } from "./iaTasks";

type IaTaskStatus = {
  provider: AiTextProvider;
  modelLabel: string;
  keyReady: boolean;
  providerName: string;
};

/** Estado del proveedor/modelo configurado para una tarea IA concreta */
export function useIaTaskStatus(task: AiTaskId): IaTaskStatus | null {
  const [status, setStatus] = useState<IaTaskStatus | null>(null);

  useEffect(() => {
    fetch("/api/ai/models")
      .then(r => r.json())
      .then((models: {
        tasks?: Record<string, { provider?: AiTextProvider; label?: string; ready?: boolean }>;
        labels?: { text?: string };
        providers?: ProviderStatus[];
        active?: { textProvider?: AiTextProvider };
      }) => {
        const taskInfo = models.tasks?.[task];
        const provider = taskInfo?.provider ?? models.active?.textProvider ?? "claude";
        const p = models.providers?.find(x => x.id === provider);
        setStatus({
          provider,
          modelLabel: taskInfo?.label ?? models.labels?.text ?? providerDisplayName(provider, models.providers),
          keyReady: taskInfo?.ready ?? Boolean(p?.configured),
          providerName: providerDisplayName(provider, models.providers),
        });
      })
      .catch(() => {});
  }, [task]);

  return status;
}

/** @deprecated Usa useIaTaskStatus(task) */
export function useIaTextStatus(): IaTaskStatus | null {
  return useIaTaskStatus("graficos");
}
