import type { ProviderCreds } from "./llmConfig.js";
import { requestSignal, recordUsage } from "./aiExecution.js";
import { LlmHttpError } from "./openaiCompatible.js";

export type ResponseItem = { type: string; [key: string]: unknown };
export async function createOpenAiResponse(creds: ProviderCreds, body: Record<string, unknown>, timeoutMs: number): Promise<{ output: ResponseItem[]; usage?: unknown }> {
  if (!creds.apiKey) throw new Error("Falta la API key de OpenAI.");
  const response = await fetch(`${creds.baseUrl}/responses`, {
    method: "POST", signal: requestSignal(timeoutMs),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${creds.apiKey}` },
    body: JSON.stringify({ ...body, store: false }),
  });
  if (!response.ok) throw new LlmHttpError(response.status, `OpenAI ${response.status}: ${(await response.text()).slice(0, 250)}`);
  const data = await response.json() as { status?: string; output?: ResponseItem[]; usage?: unknown; error?: { message?: string } };
  recordUsage(data.usage);
  if (data.status !== "completed" || !Array.isArray(data.output)) throw new Error(data.error?.message ?? "OpenAI terminó con una respuesta incompleta.");
  return { output: data.output, usage: data.usage };
}
export function responseText(output: ResponseItem[]): string {
  return output.filter(i => i.type === "message").flatMap(i => Array.isArray(i.content) ? i.content : [])
    .filter((c: { type?: string }) => c.type === "output_text").map((c: { text?: string }) => c.text ?? "").join("");
}
