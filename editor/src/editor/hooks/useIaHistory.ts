import { useCallback, useState } from "react";
import { uid } from "../utils/constants";

export type IaHistoryEntry<T> = {
  id: string;
  timestamp: number;
  briefLabel: string;
  data: T;
};

/** Historial en memoria de sesión (no persiste al recargar) */
export function useIaHistory<T>(maxItems = 5) {
  const [history, setHistory] = useState<IaHistoryEntry<T>[]>([]);

  const push = useCallback((data: T, briefLabel: string) => {
    setHistory(prev => [
      { id: uid(), timestamp: Date.now(), briefLabel, data },
      ...prev.slice(0, maxItems - 1),
    ]);
  }, [maxItems]);

  const clear = useCallback(() => setHistory([]), []);

  return { history, push, clear };
}

export function formatHistoryAge(ts: number): string {
  const sec = Math.round((Date.now() - ts) / 1000);
  if (sec < 60) return "ahora";
  if (sec < 3600) return `hace ${Math.round(sec / 60)}m`;
  return `hace ${Math.round(sec / 3600)}h`;
}
