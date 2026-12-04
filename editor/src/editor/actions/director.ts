/**
 * Director IA (Fase 4) — cliente. Pide sugerencias proactivas al servidor y
 * cada sugerencia embebe una llamada a tool que se ejecuta con `runTimelineTool`.
 */
import type { Clip } from "../../compositions/DynamicSequence";
import { describeProject, writeToolDefinitions } from "./timelineTools";

export type DirectorSuggestion = {
  id: string;
  title: string;
  reason: string;
  severity: "alta" | "media" | "baja";
  tool: { name: string; args: Record<string, unknown> };
};

export async function fetchSuggestions(clips: Clip[], transcript?: string, aiContext?: string): Promise<DirectorSuggestion[]> {
  const res = await fetch("/api/director", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      projectState: describeProject(clips),
      transcript,
      tools: writeToolDefinitions(),
      aiContext,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  const data = (await res.json()) as { suggestions?: DirectorSuggestion[] };
  return data.suggestions ?? [];
}
