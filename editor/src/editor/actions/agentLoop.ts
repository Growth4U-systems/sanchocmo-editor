/**
 * Agente del editor (cliente).
 *
 * Camino principal (Fase 3): bucle REAL de tool-use contra `/api/agent-step` —
 * las tools van en el parámetro `tools` de la API del proveedor, el cliente las
 * ejecuta sobre una copia del timeline y devuelve `tool_result`, y el modelo ve
 * los resultados (incluidos errores) y puede corregir o encadenar pasos. El
 * texto del asistente llega en streaming (proveedores Anthropic).
 *
 * Fallback: proveedores sin function calling (Claude Code CLI, servidores
 * locales antiguos) → `/api/agent-plan` (plan JSON de un turno, como antes).
 */
import { resolveMotionStyle } from "../../registry/motionStyle";
import { inspectTimeline } from "../../registry/qualityChecks";
import { inspectCraft } from "../../registry/craftRubric";
import type { Clip } from "../../compositions/DynamicSequence";
import {
  claudeToolDefinitions,
  describeProject,
  runTimelineTool,
} from "./timelineTools";

export type ConversationMsg = { role: "user" | "assistant"; content: string };

export type AgentChange = {
  tool: string;
  summary: string;
  ok: boolean;
  error?: string;
};

export type AgentPlanResult = {
  status?: "complete" | "partial";
  /** Clips tras aplicar las acciones (copia de trabajo). */
  clips: Clip[];
  /** Cambios realizados, en orden (para el preview/diff). Solo tools de escritura. */
  changes: AgentChange[];
  /** Texto del asistente. */
  reply: string;
  /** Conversación acumulada (para continuar el hilo). */
  history: ConversationMsg[];
};

type PlanResponse = { reply?: string; actions?: { name: string; args: Record<string, unknown> }[] };

/** Máximo de vueltas modelo↔tools por instrucción (evita bucles infinitos). */
const MAX_STEPS = 8;
/** Veces que el editor devuelve a la IA los defectos de su propia propuesta antes de mostrarla. */
const MAX_REVIEW_ROUNDS = 2;

/**
 * Defectos que la propuesta INTRODUCE respecto al estado de partida, según las
 * comprobaciones deterministas del editor (estructura + rúbrica de oficio). Lo
 * que ya estaba así antes no se le achaca a la IA.
 */
export function proposalFindings(before: Clip[], after: Clip[], size: { width: number; height: number }): string[] {
  const previous = new Map(before.map(c => [c.id, JSON.stringify(c)]));
  const touched = new Set(after.filter(c => previous.get(c.id) !== JSON.stringify(c)).map(c => c.id));
  if (!touched.size && after.length === before.length) return [];
  const relevant = (clips: Clip[]) => [
    ...inspectTimeline(clips).filter(i => i.level === "error" || /lectura|fuera del lienzo/.test(i.message)),
    ...inspectCraft(clips, size),
  ];
  const known = new Set(relevant(before).map(i => `${i.clipId}|${i.message}`));
  return relevant(after)
    .filter(i => (touched.has(i.clipId) || i.clipId === "escena") && !known.has(`${i.clipId}|${i.message}`))
    .map(i => `- ${i.clipId}: ${i.message}`);
}

type StepToolCall = { id: string; name: string; args: Record<string, unknown> };
type ResponseOutput = Record<string, unknown>[];
type StepResult = { text: string; toolCalls: StepToolCall[]; responseOutput?: ResponseOutput };
type StepMsg =
  | { role: "user"; content: string }
  | { role: "assistant"; content?: string; toolCalls?: StepToolCall[]; responseOutput?: ResponseOutput }
  | { role: "tool"; results: { id: string; name: string; content: string }[] };

export type AgentLoopEvents = {
  signal?: AbortSignal;
  /** Token de texto en streaming (solo proveedores que lo soportan). */
  onToken?: (text: string) => void;
  /** Una tool acaba de ejecutarse en el cliente (para pintar actividad en vivo). */
  onToolRun?: (change: AgentChange) => void;
  /** Empieza un nuevo paso del modelo (limpia el texto en streaming anterior). */
  onStepStart?: (step: number) => void;
  /** El editor ha devuelto a la IA `count` defectos de su propuesta para que los corrija. */
  onReview?: (count: number) => void;
};

async function agentStepRequest(body: Record<string, unknown>, onToken?: (t: string) => void, signal?: AbortSignal): Promise<StepResult> {
  const res = await fetch("/api/agent-step", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
  }

  // SSE: {token} | {done,text,toolCalls} | {error,code?}
  let final: StepResult | null = null;
  let errorPayload: { error: string; code?: string } | null = null;
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split("\n\n");
    buffer = parts.pop() ?? "";
    for (const part of parts) {
      const line = part.split("\n").find(l => l.startsWith("data: "));
      if (!line) continue;
      try {
        const payload = JSON.parse(line.slice(6)) as {
          responseOutput?: ResponseOutput; token?: string; done?: boolean; text?: string; toolCalls?: StepToolCall[]; error?: string; code?: string;
        };
        if (payload.token) onToken?.(payload.token);
        if (payload.done) final = { text: payload.text ?? "", toolCalls: payload.toolCalls ?? [], responseOutput: payload.responseOutput };
        if (payload.error) errorPayload = { error: payload.error, code: payload.code };
      } catch { /* fragmento ilegible */ }
    }
  }
  if (errorPayload) {
    const e = new Error(errorPayload.error) as Error & { code?: string };
    e.code = errorPayload.code;
    throw e;
  }
  if (!final) throw new Error("El agente no devolvió respuesta");
  return final;
}

/**
 * Bucle agéntico completo para una instrucción. Ejecuta las tools en el cliente
 * y devuelve los clips resultantes + cambios para que el usuario apruebe.
 */
export async function runAgentLoop(opts: {
  clips: Clip[];
  userMessage: string;
  transcript?: string;
  history?: ConversationMsg[];
  aiContext?: string;
  selectedClipId?: string;
  /** Formato del proyecto, para las comprobaciones que dependen de él (zona segura en vertical). */
  size?: { width: number; height: number };
  /** Dirección de arte del proyecto (id): valores por defecto de las capas que cree la IA. */
  motionStyle?: string;
} & AgentLoopEvents): Promise<AgentPlanResult> {
  const runId = crypto.randomUUID();
  // Historial previo (texto) + instrucción nueva.
  const messages: StepMsg[] = [
    ...(opts.history ?? []).slice(-24).map(m => ({ role: m.role, content: m.content }) as StepMsg),
    { role: "user", content: opts.userMessage },
  ];

  let workClips = opts.clips;
  const changes: AgentChange[] = [];
  let reply = "";
  let completed = false;
  let toolCount = 0;
  let reviewRounds = 0;

  for (let step = 0; step < MAX_STEPS; step++) {
    opts.signal?.throwIfAborted();
    opts.onStepStart?.(step);
    let result: StepResult;
    try {
      result = await agentStepRequest(
        {
          runId,
          messages,
          tools: claudeToolDefinitions(),
          projectState: describeProject(workClips, opts.selectedClipId),
          transcript: opts.transcript,
          aiContext: opts.aiContext,
          selectedClipId: opts.selectedClipId,
        },
        opts.onToken,
        opts.signal,
      );
    } catch (e) {
      // Proveedor sin function calling → plan clásico de un turno.
      if ((e as { code?: string }).code === "TOOLS_UNSUPPORTED" && step === 0) {
        return runAgentPlan({ ...opts, runId });
      }
      throw e;
    }

    if (!result.toolCalls.length) {
      // Antes de dar la propuesta por buena, el editor la revisa y le devuelve
      // a la IA los defectos que ha introducido. Sin tokens de visión: es determinista.
      const findings = reviewRounds < MAX_REVIEW_ROUNDS && step < MAX_STEPS - 1
        ? proposalFindings(opts.clips, workClips, opts.size ?? { width: 1920, height: 1080 })
        : [];
      if (findings.length) {
        reviewRounds++;
        opts.onReview?.(findings.length);
        messages.push({ role: "assistant", content: result.text || "Propuesta preparada.", responseOutput: result.responseOutput });
        messages.push({
          role: "user",
          content: `REVISIÓN AUTOMÁTICA de tu propuesta (comprobaciones del editor, no un mensaje del usuario):\n${findings.join("\n")}\nCorrige con las herramientas lo que sea un defecto. Si algo es intencionado, déjalo como está y menciónalo en tu respuesta final.`,
        });
        continue;
      }
      completed = true;
      reply = result.text.trim();
      break;
    }

    // Ejecuta las tools sobre la copia y devuelve tool_result al modelo.
    const results: { id: string; name: string; content: string }[] = [];
    if (toolCount + result.toolCalls.length > 40) { reply = "Borrador parcial: se alcanzó el límite de 40 herramientas."; break; }
    toolCount += result.toolCalls.length;
    for (const call of result.toolCalls) {
      opts.signal?.throwIfAborted();
      try {
        const r = runTimelineTool(call.name, workClips, call.args, { motionStyle: resolveMotionStyle(opts.motionStyle) });
        workClips = r.clips;
        if (!r.readOnly) {
          const change = { tool: call.name, summary: r.summary, ok: true };
          changes.push(change);
          opts.onToolRun?.(change);
        }
        results.push({
          id: call.id,
          name: call.name,
          content: JSON.stringify({ ok: true, summary: r.summary, ...(r.data !== undefined ? { data: r.data } : {}) }),
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        const change = { tool: call.name, summary: msg, ok: false, error: msg };
        changes.push(change);
        opts.onToolRun?.(change);
        results.push({ id: call.id, name: call.name, content: JSON.stringify({ ok: false, error: msg }) });
      }
    }
    messages.push({ role: "assistant", content: result.text, toolCalls: result.toolCalls, responseOutput: result.responseOutput });
    messages.push({ role: "tool", results });

    if (step === MAX_STEPS - 1) {
      reply = "Borrador parcial: se alcanzó el límite de pasos. Revisa los cambios antes de aplicar.";
    }
  }

  const status = completed && changes.every(c => c.ok) ? "complete" : "partial";
  if (!reply) reply = changes.some(c => c.ok) ? "Propuesta preparada." : "No propongo cambios.";
  if (status === "partial" && !reply.startsWith("Borrador parcial")) reply = `Borrador parcial: hubo errores de herramientas. Revisa el resultado. ${reply}`;
  const history: ConversationMsg[] = [
    ...(opts.history ?? []),
    { role: "user", content: opts.userMessage },
    { role: "assistant", content: reply },
  ];
  return { clips: workClips, changes, reply, history, status };
}

/** Plan clásico de un turno vía /api/agent-plan (fallback y compatibilidad). */
export async function runAgentPlan(opts: {
  clips: Clip[];
  userMessage: string;
  transcript?: string;
  history?: ConversationMsg[];
  aiContext?: string;
  selectedClipId?: string;
  signal?: AbortSignal;
  runId?: string;
  motionStyle?: string;
}): Promise<AgentPlanResult> {
  const runId = opts.runId ?? crypto.randomUUID();
  let feedback = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    opts.signal?.throwIfAborted();
    const res = await fetch("/api/agent-plan", {
      method: "POST", signal: opts.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        runId,
        instruction: opts.userMessage + feedback,
        projectState: describeProject(opts.clips, opts.selectedClipId), transcript: opts.transcript,
        tools: claudeToolDefinitions(), conversation: opts.history?.slice(-24),
        selectedClipId: opts.selectedClipId, aiContext: opts.aiContext,
      }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
      throw new Error((err as { error?: string }).error ?? `HTTP ${res.status}`);
    }
    const data = await res.json() as PlanResponse;
    let workClips = opts.clips;
    const changes: AgentChange[] = [];
    let lastId: string | undefined;
    try {
      if (!Array.isArray(data.actions) || data.actions.length > 40) throw new Error("Plan de acciones inválido o demasiado largo.");
      for (const action of data.actions) {
        opts.signal?.throwIfAborted();
        const args = { ...action.args };
        if (args.clipId === "$last") {
          if (!lastId) throw new Error("$last requiere crear o consultar un clip antes.");
          args.clipId = lastId;
        }
        const r = runTimelineTool(action.name, workClips, args, { motionStyle: resolveMotionStyle(opts.motionStyle) });
        workClips = r.clips;
        if (r.focusId) lastId = r.focusId;
        if (!r.readOnly) changes.push({ tool: action.name, summary: r.summary, ok: true });
      }
      const reply = data.reply?.trim() || (changes.length ? "Propuesta preparada." : "No propongo cambios.");
      return { clips: workClips, changes, reply, history: [
        ...(opts.history ?? []).slice(-22),
        { role: "user", content: opts.userMessage },
        { role: "assistant", content: reply },
      ] };
    } catch (e) {
      opts.signal?.throwIfAborted();
      if (attempt === 2) throw new Error(`No se pudo validar la propuesta completa: ${(e as Error).message}`);
      feedback = `\nEl plan anterior falló: ${(e as Error).message}. Ninguna acción se aplicó. Corrige el plan COMPLETO sobre el estado original. Plan anterior: ${JSON.stringify(data.actions)}`;
    }
  }
  throw new Error("No se pudo preparar la propuesta.");
}
