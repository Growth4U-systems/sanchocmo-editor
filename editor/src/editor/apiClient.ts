/** Respuesta JSON del API con mensaje de error legible si el servidor devuelve HTML (p. ej. desactualizado). */
export async function readApiJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trimStart();

  if (trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html")) {
    throw new Error(
      "El servidor IA está desactualizado o no está en marcha. Para arreglarlo: para el editor (Ctrl+C) y ejecuta de nuevo npm run dev.",
    );
  }

  if (!trimmed) {
    throw new Error(res.ok ? "Respuesta vacía del servidor" : `Error del servidor (${res.status})`);
  }

  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(
      res.ok
        ? "Respuesta inválida del servidor"
        : `Error del servidor (${res.status}): ${text.slice(0, 120)}`,
    );
  }
}

export async function checkServerReady(): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const res = await fetch("/api/workspace");
    const data = await readApiJson<{ workspaceDir?: string }>(res);
    if (!res.ok) {
      return { ok: false, reason: "No se pudo conectar con la carpeta de trabajo" };
    }
    if (!data.workspaceDir) {
      return { ok: false, reason: "Respuesta incompleta del servidor" };
    }
    return { ok: true };
  } catch (e: unknown) {
    return {
      ok: false,
      reason: e instanceof Error ? e.message : "Servidor no disponible",
    };
  }
}
