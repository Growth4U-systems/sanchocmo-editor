/** Convierte props multilínea (string, array o valor suelto) en líneas no vacías. */
export function parseLines(raw: unknown, fallback = ""): string[] {
  if (raw == null || raw === "") {
    if (!fallback) return [];
    return fallback.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  }
  if (Array.isArray(raw)) {
    return raw.map(v => String(v).trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    return raw.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  }
  return [String(raw).trim()].filter(Boolean);
}

export function parseLinesString(raw: unknown, fallback = ""): string {
  const lines = parseLines(raw, fallback);
  return lines.length > 0 ? lines.join("\n") : fallback;
}
