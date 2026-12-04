import type { Clip, ClipTransform, ClipType } from "../../compositions/DynamicSequence";
import { withDefaultTransform, supportsTransform, blockSummary } from "../../registry";
import { normalizeAiAnimations, normalizeAiTransform } from "../../registry/aiMotion";
import type { CustomElement } from "../customElements";
import { FPS, MIN_CLIP_FRAMES, uid } from "./constants";

// ─── Bloque propuesto por la IA — editable antes de aplicar a la timeline ───
export type ProposedBlock = {
  id: string;
  type: ClipType;
  track: number;
  startSec: number;
  durationSec: number;
  props: Record<string, unknown>;
  summary: string;
  /** Posición/tamaño propuestos por la IA (ya clampados). */
  transform?: ClipTransform;
  /** Keyframes crudos de la IA ({canal: [{sec,value,easing}]}); se normalizan al crear el Clip. */
  aiAnimations?: unknown;
};

/** Clip propuesto por montaje multi-asset (incluye vídeo/audio/imagen) */
export type MontarClipProposal = ProposedBlock & {
  transform?: ClipTransform;
  assetName?: string;
};

export type MontarProyectoProposal = {
  resumen: string;
  cambios: string[];
  clips: MontarClipProposal[];
  duracionTotalSec: number;
};

/** Convierte un ProposedBlock en un Clip listo para la timeline */
export function proposedToClip(p: ProposedBlock): Clip {
  const durationFrames = Math.max(MIN_CLIP_FRAMES, Math.round(p.durationSec * FPS));
  const base: Clip = {
    id: uid(),
    type: p.type,
    track: p.track,
    startFrame: Math.round(p.startSec * FPS),
    durationFrames,
    props: p.props,
  };
  const animations = normalizeAiAnimations(p.aiAnimations, durationFrames, FPS);
  const withAnims = animations ? { ...base, animations } : base;
  if (p.transform && supportsTransform(p.type)) {
    return { ...withAnims, transform: { ...p.transform } };
  }
  return withDefaultTransform(withAnims);
}

export function montarProposalToClip(p: MontarClipProposal): Clip {
  const durationFrames = Math.max(MIN_CLIP_FRAMES, Math.round(p.durationSec * FPS));
  const animations = normalizeAiAnimations(p.aiAnimations, durationFrames, FPS);
  const base: Clip = {
    id: uid(),
    type: p.type,
    track: p.track,
    startFrame: Math.round(p.startSec * FPS),
    durationFrames,
    props: { ...p.props },
    ...(animations ? { animations } : {}),
  };
  if (p.type === "video" || p.type === "audio") {
    return base;
  }
  if (p.transform) {
    return { ...base, transform: { ...p.transform } } as Clip;
  }
  if (supportsTransform(p.type)) {
    return withDefaultTransform(base);
  }
  return base;
}

export function montarProposalsToClips(proposals: MontarClipProposal[]): Clip[] {
  return proposals.map(montarProposalToClip);
}

/** Convierte bloques crudos del API (generar-bloques, generar-proyecto) en ProposedBlock[] */
export function apiBloquesToProposed(bloques: unknown[]): ProposedBlock[] {
  return bloques.map((b) => {
    const row = b as {
      type: ClipType;
      track?: number;
      startSec?: number;
      durationSec?: number;
      props?: Record<string, unknown>;
      transform?: unknown;
      animations?: unknown;
    };
    const props = row.props ?? {};
    return {
      id: uid(),
      type: row.type,
      track: row.track ?? 2,
      startSec: Number(row.startSec) || 0,
      durationSec: Math.max(1, Number(row.durationSec) || 3),
      props,
      summary: blockSummary(row.type, props),
      transform: normalizeAiTransform(row.transform, row.type),
      aiAnimations: row.animations,
    };
  });
}

/** Variante de Clip para mostrar el bloque en preview sin tocar la timeline */
export function proposedBlockAsPreviewClip(b: ProposedBlock): Clip {
  const durationFrames = Math.max(MIN_CLIP_FRAMES, Math.round(b.durationSec * FPS));
  const animations = normalizeAiAnimations(b.aiAnimations, durationFrames, FPS);
  const base: Clip = {
    id: b.id,
    type: b.type,
    track: b.track,
    startFrame: 0,
    durationFrames,
    props: { ...b.props },
    ...(animations ? { animations } : {}),
  };
  if (b.transform && supportsTransform(b.type)) {
    return { ...base, transform: { ...b.transform } };
  }
  return withDefaultTransform(base);
}

// ─── Helpers sobre CustomElement ──────────────────────────────────────────────
export function elementPreviewText(el: CustomElement): string {
  const s = String(el.props?.titulo ?? el.props?.texto ?? el.props?.nombre ?? el.name ?? "Elemento");
  return s.length > 42 ? `${s.slice(0, 42)}…` : s;
}

/** Convierte un CustomElement en un Clip usable en preview / library */
export function customElementToClip(el: CustomElement): Clip {
  const durationFrames = Math.max(MIN_CLIP_FRAMES, Math.round(el.durationSec * FPS));
  const animations = normalizeAiAnimations(el.animations, durationFrames, FPS);
  const base: Clip = {
    id: el.id || `el-${Date.now()}`,
    type: el.clipType,
    track: 2,
    startFrame: 0,
    durationFrames,
    props: { ...el.props },
    ...(animations ? { animations } : {}),
  };
  if (el.clipType === "freeblock" && !base.props.scopeId) {
    base.props.scopeId = base.id;
  }
  if (el.transform) {
    return { ...base, transform: { ...el.transform } } as Clip;
  }
  return withDefaultTransform(base);
}

// ─── Type guards ──────────────────────────────────────────────────────────────
export function isCustomElementArray(value: unknown): value is CustomElement[] {
  return Array.isArray(value)
    && value.every(v => v && typeof v === "object" && "id" in v && "clipType" in v);
}
