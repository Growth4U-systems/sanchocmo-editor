import { AsyncLocalStorage } from "node:async_hooks";
import { resolveTaskModel, type AiTaskId } from "./aiModels.js";
import { llmRequestContext } from "./llmRequestContext.js";

type Run = { id: string; route: ReturnType<typeof resolveTaskModel>; created: number; calls: number; busy: boolean; tokensUsed: number };
const runs = new Map<string, Run>();
const active = new AsyncLocalStorage<Run>();

/**
 * IDs de sesiones ya expiradas (T12 item 4: "manejar expiración del registro
 * sin recrear silenciosamente la misma sesión con otra ruta"). Entre pasos del
 * bucle agéntico, el cliente ejecuta tools localmente (p.ej. un render) antes
 * de reenviar el tool_result — si eso tarda más de 15 min, la sesión se borra
 * de `runs` mientras el cliente sigue creyendo que continúa la MISMA
 * conversación. Sin esta lista, el siguiente round-trip con ese mismo id caía
 * en la rama de "sesión nueva" y resolvía la ruta/modelo otra vez con los
 * ajustes ACTUALES — mezclando en silencio dos proveedores/modelos distintos
 * dentro de lo que el usuario ve como un solo chat. Con esta lista, ese
 * round-trip falla con un error claro en vez de continuar con otra ruta.
 */
const evictedRuns = new Map<string, number>();
const EVICTED_TTL = 30 * 60_000;
const EVICTED_MAX = 500;

/**
 * Presupuesto de tokens acumulados por sesión de agente (T12, item 2: "límites
 * de tiempo/pasos/tokens"). El límite de `calls` (12 pasos) ya existía pero no
 * protegía contra un agente que hace pocos pasos con prompts/contexto enormes
 * (p.ej. un proyecto largo repetido en cada tool_result). 200k tokens es
 * generoso para una sesión normal y barato de calcular: no bloquea el uso
 * normal, solo corta un runaway antes de que se vuelva carísimo.
 */
export const MAX_TOKENS_PER_RUN = 200_000;

/** Suma el uso de la llamada actual al presupuesto de la sesión de agente activa (si hay una). */
export function accumulateRunTokens(usage: AiUsage | undefined): void {
  const run = active.getStore();
  if (!run || !usage) return;
  run.tokensUsed += (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0);
}

export function requestSignal(timeoutMs: number): AbortSignal {
  const signal = llmRequestContext.getStore();
  return signal ? AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]) : AbortSignal.timeout(timeoutMs);
}
/** true si el error viene de que el cliente canceló (cerró/navegó fuera), no de un fallo real del proveedor. */
export function isCancelledError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}
export function terminalAiError(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError"
    || ("retryable" in error && error.retryable === false)
    || /^(Falta |Configura )|401|403|429|cuota|límite|crédito|no es válida|tiempo de espera/i.test(error.message));
}
export function runRoute(task: AiTaskId) { return active.getStore()?.route ?? resolveTaskModel(task); }
export function runId() { return active.getStore()?.id; }

export type AiUsage = { inputTokens: number | null; outputTokens: number | null; costUsd: null };
const callContext = new AsyncLocalStorage<{ usage?: AiUsage }>();
let activeCalls = 0;
const queue: (() => void)[] = [];
export function recordUsage(raw: unknown): void {
  const store = callContext.getStore();
  if (!store || !raw || typeof raw !== "object") return;
  const o = raw as Record<string, unknown>;
  const numeric = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
  store.usage = { inputTokens: numeric(o.input_tokens ?? o.prompt_tokens), outputTokens: numeric(o.output_tokens ?? o.completion_tokens), costUsd: null };
}

/** Two active requests, eight queued; cancellation also removes queued work. */
export async function withAiCall<T>(work: () => Promise<T>): Promise<{ result: T; usage?: AiUsage }> {
  const signal = requestSignal(5 * 60_000);
  signal.throwIfAborted();
  if (activeCalls >= 2) {
    if (queue.length >= 8) throw new Error("La cola de IA está llena. Espera a que termine una solicitud.");
    await new Promise<void>((resolve, reject) => {
      const ready = () => { signal.removeEventListener("abort", abort); resolve(); };
      const abort = () => { const i = queue.indexOf(ready); if (i >= 0) queue.splice(i, 1); reject(signal.reason); };
      queue.push(ready);
      signal.addEventListener("abort", abort, { once: true });
    });
  } else activeCalls++;
  const state: { usage?: AiUsage } = {};
  try {
    const result = await llmRequestContext.run(signal, () => callContext.run(state, work));
    return { result, usage: state.usage };
  } finally {
    const next = queue.shift();
    if (next) next(); else activeCalls--;
  }
}
export function aiQueueStatus() { return { active: activeCalls, queued: queue.length, maxActive: 2, maxQueued: 8 }; }

/** Bounded session registry pins the route across client tool-result round trips. */
export async function withAiRun<T>(id: unknown, task: AiTaskId, work: () => Promise<T>): Promise<T> {
  const key = typeof id === "string" && /^[a-zA-Z0-9-]{8,80}$/.test(id) ? id : crypto.randomUUID();
  const now = Date.now();
  for (const [k, run] of runs) if (!run.busy && now - run.created > 15 * 60_000) { runs.delete(k); evictedRuns.set(k, now); }
  for (const [k, ts] of evictedRuns) if (now - ts > EVICTED_TTL) evictedRuns.delete(k);
  if (!runs.has(key) && evictedRuns.has(key)) {
    throw new Error("Esta conversación caducó por inactividad (15 min). Empieza un chat nuevo para continuar.");
  }
  let run = runs.get(key);
  if (!run) {
    if (runs.size >= 200) throw new Error("Demasiadas sesiones de IA. Espera antes de iniciar otra.");
    if (evictedRuns.size >= EVICTED_MAX) {
      const oldest = evictedRuns.keys().next().value;
      if (oldest !== undefined) evictedRuns.delete(oldest);
    }
    run = { id: key, route: resolveTaskModel(task), created: now, calls: 0, busy: false, tokensUsed: 0 };
    runs.set(key, run);
  }
  if (run.busy) throw new Error("Esta solicitud de IA ya está en curso.");
  if (run.calls >= 12) throw new Error("La solicitud alcanzó el límite de pasos. Revisa la propuesta antes de continuar.");
  if (run.tokensUsed >= MAX_TOKENS_PER_RUN) {
    throw new Error(`Esta conversación alcanzó el presupuesto de tokens (~${Math.round(MAX_TOKENS_PER_RUN / 1000)}k). Empieza un chat nuevo para continuar.`);
  }
  run.calls++;
  run.busy = true;
  try { return await active.run(run, work); }
  finally { run.busy = false; }
}

/** Solo para tests: fuerza la antigüedad de una sesión ya creada, para probar la expiración sin esperar 15 min de verdad. */
export function __forceRunAgeForTest(id: string, ageMs: number): void {
  const run = runs.get(id);
  if (run) run.created = Date.now() - ageMs;
}
