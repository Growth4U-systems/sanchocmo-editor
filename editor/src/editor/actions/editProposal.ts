import type { Clip } from "../../compositions/DynamicSequence";

export type ProposalOperation = { id: string; before?: Clip; after?: Clip };
export type EditProposal = {
  id: string;
  scope: string;
  status: "proposed" | "applied" | "discarded";
  operations: ProposalOperation[];
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export function createEditProposal(scope: string, before: Clip[], after: Clip[]): EditProposal {
  const prev = new Map(before.map(c => [c.id, c]));
  const next = new Map(after.map(c => [c.id, c]));
  const operations = [...new Set([...prev.keys(), ...next.keys()])]
    .filter(id => !same(prev.get(id), next.get(id)))
    .map(id => ({ id, before: prev.get(id), after: next.get(id) }));
  return JSON.parse(JSON.stringify({ id: crypto.randomUUID(), scope, status: "proposed", operations }));
}

/**
 * Resumen "qué hizo la IA" por tipo de clip — contadores visibles antes de aplicar,
 * en vez de una lista de IDs opaca (T05, inspirado en los contadores de Stardeos:
 * dar sensación de control sobre una propuesta generativa antes de aprobarla).
 */
export function summarizeProposalOperations(
  operations: ProposalOperation[],
): { added: number; modified: number; removed: number; byType: Record<string, number> } {
  const byType: Record<string, number> = {};
  let added = 0, modified = 0, removed = 0;
  for (const op of operations) {
    if (op.after && !op.before) added++;
    else if (op.before && !op.after) removed++;
    else modified++;
    const type = (op.after ?? op.before)?.type;
    if (type) byType[type] = (byType[type] ?? 0) + 1;
  }
  return { added, modified, removed, byType };
}

/** Rebase only disjoint changes. Check every precondition before applying any. */
export function applyEditProposal(proposal: EditProposal, scope: string, current: Clip[]): Clip[] {
  if (proposal.status !== "proposed") throw new Error("Esta propuesta ya no está pendiente.");
  if (proposal.scope !== scope) throw new Error("La propuesta pertenece a otra escena o proyecto.");
  const byId = new Map(current.map(c => [c.id, c]));
  for (const op of proposal.operations) {
    const existing = byId.get(op.id);
    if (!same(existing, op.before)) throw new Error(`El clip ${op.id} cambió desde la propuesta. Regenera el cambio para conservar tus ediciones.`);
    if (existing?.locked) throw new Error(`El clip ${op.id} está bloqueado.`);
  }
  for (const op of proposal.operations) {
    if (op.after) byId.set(op.id, JSON.parse(JSON.stringify(op.after)) as Clip);
    else byId.delete(op.id);
  }
  return [...byId.values()];
}
