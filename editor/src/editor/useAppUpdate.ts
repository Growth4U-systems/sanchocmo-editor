import { useCallback, useState } from "react";

export type UpdateRunState = {
  running: boolean;
  logs: string[];
  done: boolean;
  error: string | null;
  newCommit: string | null;
  alreadyUpToDate: boolean;
};

export async function runAppUpdateStream(
  onLog: (message: string) => void,
): Promise<{ ok: boolean; newCommit: string | null; alreadyUpToDate?: boolean; error?: string }> {
  const res = await fetch("/api/update-stream", { method: "POST" });
  if (!res.ok || !res.body) {
    throw new Error("No se pudo iniciar la actualización");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let newCommit: string | null = null;
  let alreadyUpToDate = false;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
      if (typeof payload.message === "string") onLog(payload.message);
      if (payload.error) return { ok: false, newCommit: null, error: String(payload.error) };
      if (payload.done) {
        newCommit = typeof payload.newCommit === "string" ? payload.newCommit : null;
        alreadyUpToDate = payload.alreadyUpToDate === true;
        return { ok: true, newCommit, alreadyUpToDate };
      }
    }
  }

  return { ok: false, newCommit, error: "La actualización terminó sin confirmación" };
}

export function useAppUpdateRunner() {
  const [state, setState] = useState<UpdateRunState>({
    running: false,
    logs: [],
    done: false,
    error: null,
    newCommit: null,
    alreadyUpToDate: false,
  });

  const reset = useCallback(() => {
    setState({ running: false, logs: [], done: false, error: null, newCommit: null, alreadyUpToDate: false });
  }, []);

  const run = useCallback(async (): Promise<{ ok: boolean; alreadyUpToDate: boolean }> => {
    setState({ running: true, logs: [], done: false, error: null, newCommit: null, alreadyUpToDate: false });
    try {
      const result = await runAppUpdateStream(message => {
        setState(prev => ({ ...prev, logs: [...prev.logs, message] }));
      });
      if (result.ok) {
        setState(prev => ({
          ...prev,
          running: false,
          done: true,
          newCommit: result.newCommit,
          alreadyUpToDate: result.alreadyUpToDate ?? false,
        }));
        return { ok: true, alreadyUpToDate: result.alreadyUpToDate ?? false };
      }
      setState(prev => ({
        ...prev,
        running: false,
        error: result.error ?? "Error al actualizar",
      }));
      return { ok: false, alreadyUpToDate: false };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error al actualizar";
      setState(prev => ({ ...prev, running: false, error: message }));
      return { ok: false, alreadyUpToDate: false };
    }
  }, []);

  return { state, run, reset };
}
