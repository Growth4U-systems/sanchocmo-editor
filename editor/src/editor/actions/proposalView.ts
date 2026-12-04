import type { Clip } from "../../compositions/DynamicSequence";
import { CLIP_META } from "../../registry/clipMeta";
import { blockSummary } from "../../registry";
import type { EditProposal, ProposalOperation } from "./editProposal";

const FPS = 30;

export type ProposalChangeKind = "added" | "modified" | "removed";

/** Un cambio de la propuesta contado como lo diría una persona, no como una llamada a una tool. */
export type ProposalChange = {
  /** Id del clip afectado (también el id de la operación). */
  id: string;
  kind: ProposalChangeKind;
  /** «Título «Bienvenida»» — tipo de clip y su texto principal. */
  subject: string;
  /** «dura 8 s → 5 s · cambia Título» / «en 0:03, 4 s». */
  detail: string;
  /** Frame al que ir para verlo. */
  frame: number;
};

function time(frames: number): string {
  const total = Math.max(0, frames) / FPS;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  const text = Number.isInteger(s) ? String(s).padStart(2, "0") : s.toFixed(1).padStart(4, "0");
  return `${m}:${text}`;
}

function seconds(frames: number): string {
  const s = frames / FPS;
  return `${Number.isInteger(s) ? s : s.toFixed(1)} s`;
}

/** «Título «Bienvenida»» — cómo nombrar un clip ante el usuario. */
export function clipSubject(clip: Clip): string {
  const meta = CLIP_META[clip.type];
  const label = meta?.label ?? clip.type;
  const text = blockSummary(clip.type, clip.props).trim();
  if (!text || text.toLowerCase() === label.toLowerCase()) return label;
  return `${label} «${text.length > 40 ? `${text.slice(0, 40)}…` : text}»`;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Props internas que se cuentan como un concepto, no como un campo del formulario. */
const PROP_CONCEPTS: Record<string, string> = {
  layers: "animación de capas",
  keyframes: "animación",
  zooms: "zoom",
  html: "diseño",
  css: "diseño",
  words: "subtítulos",
};

function changedProps(before: Clip, after: Clip): string[] {
  const fields = new Map((CLIP_META[after.type]?.fields ?? []).map(f => [f.key, f.label]));
  const keys = new Set([...Object.keys(before.props ?? {}), ...Object.keys(after.props ?? {})]);
  const out: string[] = [];
  for (const key of keys) {
    if (same(before.props?.[key], after.props?.[key])) continue;
    const name = PROP_CONCEPTS[key] ?? fields.get(key) ?? key;
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

export function describeOperation(op: ProposalOperation): ProposalChange {
  const { before, after } = op;
  if (after && !before) {
    return {
      id: op.id, kind: "added", subject: clipSubject(after), frame: after.startFrame,
      detail: `en ${time(after.startFrame)}, ${seconds(after.durationFrames)}`,
    };
  }
  if (before && !after) {
    return {
      id: op.id, kind: "removed", subject: clipSubject(before), frame: before.startFrame,
      detail: `estaba en ${time(before.startFrame)}`,
    };
  }
  const a = before!, b = after!;
  const parts: string[] = [];
  if (a.startFrame !== b.startFrame) parts.push(`empieza en ${time(a.startFrame)} → ${time(b.startFrame)}`);
  if (a.durationFrames !== b.durationFrames) parts.push(`dura ${seconds(a.durationFrames)} → ${seconds(b.durationFrames)}`);
  if (a.track !== b.track) parts.push(`pasa a la pista ${b.track}`);
  if (!same(a.transform, b.transform)) parts.push("posición o tamaño");
  const props = changedProps(a, b);
  if (props.length) {
    const shown = props.slice(0, 3).join(", ");
    parts.push(`cambia ${shown}${props.length > 3 ? ` y ${props.length - 3} más` : ""}`);
  }
  return {
    id: op.id, kind: "modified", subject: clipSubject(b), frame: b.startFrame,
    detail: parts.join(" · ") || "ajustes internos",
  };
}

export function describeProposal(proposal: EditProposal): ProposalChange[] {
  return proposal.operations
    .map(describeOperation)
    .sort((x, y) => x.frame - y.frame);
}

/** La propuesta sin los cambios que el usuario ha desmarcado. */
export function filterProposal(proposal: EditProposal, excluded: ReadonlySet<string>): EditProposal {
  if (excluded.size === 0) return proposal;
  return { ...proposal, operations: proposal.operations.filter(op => !excluded.has(op.id)) };
}

export type ProposalGhost = {
  clip: Clip;
  kind: "added" | "moved";
  /** false cuando el fantasma pisa a su propio clip (un recorte): basta el contorno, la etiqueta se montaría encima. */
  labeled: boolean;
};

/** Qué pintar sobre el timeline real: clips marcados y «fantasmas» de lo que aún no existe. */
export type ProposalOverlay = {
  marks: Record<string, "modified" | "removed">;
  ghosts: ProposalGhost[];
  /** Último frame que ocupa algún fantasma, para alargar el timeline si hace falta. */
  endFrame: number;
};

export function buildProposalOverlay(proposal: EditProposal): ProposalOverlay {
  const marks: ProposalOverlay["marks"] = {};
  const ghosts: ProposalGhost[] = [];
  for (const { id, before, after } of proposal.operations) {
    if (after && !before) ghosts.push({ clip: after, kind: "added", labeled: true });
    else if (before && !after) marks[id] = "removed";
    else if (before && after) {
      marks[id] = "modified";
      const moved = before.startFrame !== after.startFrame
        || before.durationFrames !== after.durationFrames
        || before.track !== after.track;
      const overlapsOriginal = before.track === after.track
        && after.startFrame < before.startFrame + before.durationFrames
        && before.startFrame < after.startFrame + after.durationFrames;
      if (moved) ghosts.push({ clip: after, kind: "moved", labeled: !overlapsOriginal });
    }
  }
  const endFrame = ghosts.reduce((m, g) => Math.max(m, g.clip.startFrame + g.clip.durationFrames), 0);
  return { marks, ghosts, endFrame };
}
