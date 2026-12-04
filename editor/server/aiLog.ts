/**
 * Log estructurado de llamadas a la IA. Una línea por llamada con
 * proveedor, modelo, tarea, duración y resultado. Mantiene además un
 * anillo en memoria con las últimas N llamadas para inspección/debug
 * (expuesto por GET /api/ai/log).
 */
import { runId, type AiUsage } from "./aiExecution.js";
import { classifyAiError, type AiErrorType } from "./aiErrors.js";
export type AiCallLog = {
  runId?: string;
  usage?: AiUsage;
  ts: number;
  kind: "text" | "vision";
  provider: string;
  model: string;
  task?: string;
  ms: number;
  ok: boolean;
  /** Caracteres devueltos (si ok) */
  chars?: number;
  /** Mensaje de error (si !ok) */
  error?: string;
  /**
   * Categoría del error (si !ok && !cancelled) — auth/quota/network/other.
   * Antes solo había el mensaje crudo; para saber de un vistazo si hace falta
   * corregir la API key, esperar y reintentar, o revisar la conexión, sin leer
   * el texto completo, hace falta una categoría (T12 item 5, "errores tipados").
   */
  errorType?: AiErrorType;
  /**
   * true cuando !ok fue por CANCELACIÓN (el usuario cerró el panel/navegó fuera y el
   * fetch abortó — ver el abort controller de /api en index.ts), no por un fallo real
   * del proveedor. Antes ambos casos se veían igual ("FAIL") en el log y en
   * IaActivityPanel, dando la falsa impresión de que la IA estaba fallando cuando en
   * realidad el usuario simplemente canceló (T12).
   */
  cancelled?: boolean;
};

const RING_MAX = 50;
const ring: AiCallLog[] = [];

export function logAiCall(entry: AiCallLog): void {
  const errorType = (!entry.ok && !entry.cancelled && entry.error) ? classifyAiError(entry.error) : undefined;
  entry = {
    ...entry,
    runId: runId(),
    errorType,
    error: entry.error?.replace(/(?:sk-|Bearer\s+)[a-zA-Z0-9_.-]+/g, "[credencial omitida]").slice(0, 500),
  };
  ring.push(entry);
  if (ring.length > RING_MAX) ring.shift();

  const head = `[ia] ${entry.kind} ${entry.provider}/${entry.model}`;
  const task = entry.task ? ` task=${entry.task}` : "";
  if (entry.ok) {
    console.log(`${head}${task} ${entry.ms}ms ok chars=${entry.chars ?? 0}`);
  } else if (entry.cancelled) {
    console.log(`${head}${task} ${entry.ms}ms cancelado por el usuario`);
  } else {
    console.warn(`${head}${task} ${entry.ms}ms FAIL [${errorType ?? "other"}]: ${entry.error ?? "?"}`);
  }
}

export function getAiLog(): AiCallLog[] {
  return [...ring].reverse();
}
