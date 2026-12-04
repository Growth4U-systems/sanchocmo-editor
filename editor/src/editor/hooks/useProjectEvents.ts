import { useEffect, useRef } from "react";

/**
 * Escucha los avisos del servidor (SSE) de que project.json cambió en disco y
 * entrega cada revisión nueva — también las de los guardados propios, que el
 * llamador descarta comparando con la revisión que ya conoce.
 */
export function useProjectEvents(projectId: string | null, onRevision: (revision: string) => void): void {
  const handler = useRef(onRevision);
  useEffect(() => { handler.current = onRevision; }, [onRevision]);

  useEffect(() => {
    if (!projectId || typeof EventSource === "undefined") return;
    const source = new EventSource(`/api/projects/${encodeURIComponent(projectId)}/events`);
    source.onmessage = e => {
      try {
        const { revision } = JSON.parse(e.data as string) as { revision?: unknown };
        if (typeof revision === "string") handler.current(revision);
      } catch { /* mensaje ajeno al contrato: se ignora */ }
    };
    return () => source.close();
  }, [projectId]);
}
