import type { ProviderCreds } from "./llmConfig.js";
import { requestSignal } from "./aiExecution.js";
import { setTimeout as delay } from "node:timers/promises";

/** HTTP failures never become JSON repair attempts. Only transport retries here. */
export class LlmHttpError extends Error {
  readonly retryable = false;
  constructor(public status: number, message: string) { super(message); }
}
type Quirks = { completion?: boolean; noJson?: boolean };
const learned = new Map<string, Quirks>();

export async function compatibleRequest(creds: ProviderCreds, body: Record<string, unknown>, timeoutMs: number): Promise<Response> {
  const signal = requestSignal(timeoutMs);
  const key = `${creds.baseUrl}/${String(body.model)}`;
  const quirks = { ...learned.get(key) };
  let transportRetries = 0;
  // At most two parameter corrections and one transport retry, one deadline.
  for (let attempt = 0; attempt < 4; attempt++) {
    signal.throwIfAborted();
    const adapted = { ...body };
    if (quirks.completion && "max_tokens" in adapted) { adapted.max_completion_tokens = adapted.max_tokens; delete adapted.max_tokens; }
    if (quirks.noJson) delete adapted.response_format;
    let res: Response;
    try {
      res = await fetch(`${creds.baseUrl}/chat/completions`, {
        method: "POST", signal, body: JSON.stringify(adapted),
        headers: { "Content-Type": "application/json", ...(creds.apiKey ? { Authorization: `Bearer ${creds.apiKey}` } : {}) },
      });
    } catch (e) {
      signal.throwIfAborted();
      if (transportRetries++ === 0) { await delay(500, undefined, { signal }); continue; }
      throw new LlmHttpError(0, `${creds.name}: no se pudo conectar (${e instanceof Error ? e.name : "red"}).`);
    }
    if (res.ok) return res;
    const text = (await res.text()).slice(0, 800);
    if (res.status === 400) {
      if (!quirks.completion && /max_completion_tokens/i.test(text)) quirks.completion = true;
      else if (!quirks.noJson && body.response_format && /response_format|json_object/i.test(text)) quirks.noJson = true;
      else throw new LlmHttpError(res.status, `${creds.name} ${res.status}: ${text}`);
      if (learned.size >= 100) learned.delete(learned.keys().next().value!);
      learned.set(key, { ...quirks });
      continue;
    }
    if ([502, 503, 504].includes(res.status) && transportRetries++ === 0) { await delay(500, undefined, { signal }); continue; }
    throw new LlmHttpError(res.status, `${creds.name} ${res.status}: ${text}`);
  }
  throw new LlmHttpError(0, `${creds.name}: se agotó el límite de adaptación de la conexión.`);
}
