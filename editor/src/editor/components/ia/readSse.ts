export async function readSseStream(
  res: Response,
  onEvent: (payload: Record<string, unknown>) => void,
) {
  if (!res.ok) {
    let detail = "";
    try {
      const errJson = await res.json() as { error?: string };
      detail = errJson.error ?? "";
    } catch {
      detail = await res.text().catch(() => "");
    }
    throw new Error(detail || `Error del servidor (${res.status})`);
  }
  if (!res.body) throw new Error("Sin respuesta del servidor");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
      onEvent(payload);
      if (payload.error) throw new Error(String(payload.error));
    }
  }
}
