import { parseLines, parseLinesString } from "./parseLines";

export type BarDatum = { label: string; value: number; color?: string };

function parseBarColor(raw?: string): string | undefined {
  if (!raw) return undefined;
  const c = raw.trim();
  return /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c) ? c : undefined;
}

export function parseBars(raw: unknown, fallback = "A|50\nB|75\nC|90"): BarDatum[] {
  const text = parseLinesString(raw, fallback);
  return text.split(/\n/).map(s => s.trim()).filter(Boolean).map(line => {
    if (line.includes("|")) {
      const parts = line.split("|").map(x => x.trim());
      const [label, val, colorRaw] = parts;
      return {
        label: label || "?",
        value: Number(val) || 0,
        color: parseBarColor(colorRaw),
      };
    }
    const m = line.match(/^(.+?)[:\s]+(\d+(?:\.\d+)?)$/);
    return m ? { label: m[1].trim(), value: Number(m[2]) } : { label: line, value: 50 };
  });
}

export type IconItem = { emoji: string; label: string };

export function parseIconItems(raw: unknown, fallback = "✨|Elemento"): IconItem[] {
  const text = parseLinesString(raw, fallback);
  return text.split(/\n/).map(s => s.trim()).filter(Boolean).map(line => {
    if (line.includes("|")) {
      const [emoji, label] = line.split("|").map(x => x.trim());
      return { emoji: emoji || "✨", label: label || line };
    }
    const m = line.match(/^(\S+)\s+(.+)$/);
    return m ? { emoji: m[1], label: m[2] } : { emoji: "✨", label: line };
  });
}

export type Milestone = { label: string; sub?: string };

export function parseMilestones(raw: unknown, fallback = "Inicio|Paso 1"): Milestone[] {
  const text = parseLinesString(raw, fallback);
  return text.split(/\n/).map(s => s.trim()).filter(Boolean).map(line => {
    if (line.includes("|")) {
      const [label, sub] = line.split("|").map(x => x.trim());
      return { label: label || "?", sub: sub || undefined };
    }
    return { label: line };
  });
}

/** Convierte arrays u otros valores en string multilínea antes del render. */
export function coerceMultilineProp(raw: unknown): string {
  return parseLines(raw).join("\n");
}
