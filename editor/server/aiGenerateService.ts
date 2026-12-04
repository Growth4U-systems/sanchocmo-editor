import { AI_BLOCK_TYPES } from "../src/registry/index.js";
import { validateClipProps } from "../src/registry/clipSchema.js";
import { withAiLayers } from "../src/registry/aiMotion.js";
import { FPS } from "../src/editor/utils/constants.js";
import type { ClipType } from "../src/compositions/DynamicSequence.js";
import { aiBlockSchema } from "../src/registry/clipSchema.js";
import { professionalPacks } from "../src/elements/professionalCatalog.js";
import { z } from "zod";
import { runRoute } from "./aiExecution.js";
import {
  buildGenerarBloquesPrompt,
  buildGenerarElementoPrompt,
  buildGenerarProyectoPrompt,
  buildRefinarElementoPrompt,
} from "../src/registry/aiPrompts.js";
import { normalizeElementPack } from "../src/registry/elementPack.js";
import type { ElementPack } from "../src/registry/elementPack.js";
import { professionalizeFreeblockCss } from "../src/registry/freeblockDefaults.js";
import { generateJson } from "./aiProvider.js";

/** Presupuesto holgado: 3-8 bloques con freeblocks HTML+CSS no caben en los 4096 por defecto. */
const GEN_MAX_TOKENS = 16000;

/**
 * Si el bloque referencia una plantilla del catálogo (`catalogRef`), fusiona su
 * `props`/`transform` como base — lo que el modelo puso explícitamente en
 * `props`/`transform` tiene prioridad (T03: mismo catálogo que `addFromCatalog`
 * del Chat, ahora también en el flujo de un turno de generar-bloques). Un
 * `catalogRef` desconocido se ignora en silencio: el bloque se queda con lo que
 * el modelo ya puso como `type`/`props` propios (fallback razonable).
 */
export function applyCatalogRef<T extends { type: string; props: Record<string, unknown>; transform?: unknown; catalogRef?: string }>(b: T): T {
  if (!b.catalogRef) return b;
  const pack = professionalPacks().find(p => p.id === b.catalogRef);
  if (!pack) return b;
  return {
    ...b,
    type: pack.clipType,
    props: { ...pack.props, ...b.props },
    transform: b.transform ?? pack.transform,
  };
}

/** Refuerza el CSS de bloques/elementos freeblock generados por IA (base segura). */
function withFreeblockBaseline<T extends { clipType?: unknown; type?: unknown; props?: unknown }>(item: T): T {
  const type = item.clipType ?? item.type;
  const props = item.props;
  if (type !== "freeblock" || !props || typeof props !== "object") return item;
  const css = (props as Record<string, unknown>).css;
  if (typeof css !== "string" || !css.trim()) return item;
  return { ...item, props: { ...(props as Record<string, unknown>), css: professionalizeFreeblockCss(css) } };
}

export async function generateTimelineBlocks(
  opts: {
    transcripcion?: string;
    brief?: string;
    duracionSeg: number;
    estiloVisual?: string;
    bookmarks?: { frame: number; label?: string }[];
    sceneContext?: { activeName: string; scenes: { name: string; durationSec: number; clipCount: number }[] };
    formato?: { width: number; height: number };
    timelineResumen?: string;
  },
) {
  const prompt = buildGenerarBloquesPrompt({
    transcripcion: opts.transcripcion,
    brief: opts.brief,
    duracionSeg: opts.duracionSeg,
    bookmarks: opts.bookmarks,
    sceneContext: opts.sceneContext,
    formato: opts.formato,
    timelineResumen: opts.timelineResumen,
  }) + (opts.estiloVisual ?? "");

  return generateJson(prompt, {
    task: "graficos", maxTokens: GEN_MAX_TOKENS, expectKey: "bloques",
    validate: value => {
      const parsed = z.object({ bloques: z.array(aiBlockSchema).min(1).max(40) }).parse(value);
      return parsed.bloques.map(b => {
        const { layers, ...merged } = applyCatalogRef(b);
        const props = withAiLayers(merged.props, layers, Math.round(merged.durationSec * FPS), FPS);
        return withFreeblockBaseline({ ...merged, props: validateClipProps(merged.type as ClipType, props) });
      });
    },
  });
}

export async function generateElementPacks(
  opts: { brief: string; count?: number; estiloVisual?: string; formato?: { width: number; height: number } },
): Promise<ElementPack[]> {
  const prompt = buildGenerarElementoPrompt(opts) + (opts.estiloVisual ?? "");

  return generateJson(prompt, { task: "elementos", maxTokens: GEN_MAX_TOKENS, expectKey: "elementos", validate: value => {
    const { elementos } = z.object({ elementos: z.array(z.unknown()).min(1).max(12) }).parse(value);
    return elementos.map(validateGeneratedPack);
  } });
}

function validateGeneratedPack(item: unknown): ElementPack {
  const normalized = normalizeElementPack(item);
  if (!normalized || normalized.durationSec < 1) throw new Error("Elemento inválido: revisa tipo, nombre, icono, props y duración.");
  const route = runRoute("elementos");
  const pack = withFreeblockBaseline(normalized);
  return { ...pack, source: "user", props: validateClipProps(pack.clipType, pack.props),
    provenance: { kind: "ai", provider: route.provider, model: route.model, createdAt: Date.now() } };
}

export async function refineElementPack(
  opts: {
    brief: string;
    base: {
      id?: string;
      name?: string;
      icon?: string;
      clipType?: string;
      props?: Record<string, unknown>;
      transform?: Record<string, unknown>;
      durationSec?: number;
      description?: string;
      createdAt?: number;
    };
    estiloVisual?: string;
  },
): Promise<ElementPack> {
  const prompt = buildRefinarElementoPrompt({ brief: opts.brief, base: opts.base }) + (opts.estiloVisual ?? "");
  const pack = await generateJson(prompt, { task: "elementos", maxTokens: GEN_MAX_TOKENS, expectKey: "elementos", validate: value => {
    const { elementos } = z.object({ elementos: z.array(z.unknown()).length(1) }).parse(value);
    return validateGeneratedPack(elementos[0]);
  } });
  return { ...pack, id: opts.base.id ?? pack.id };
}

export type ProjectProposalOptions = {
  transcripcion: string;
  segmentos?: { inicio: number; fin: number; texto: string }[];
  duracionSeg: number;
  plantilla?: "leccion" | "pildora" | "testimonio";
  intro?: boolean;
  outro?: boolean;
  captions?: "none" | "lowerthird" | "overlay";
  bloques?: boolean;
  trimSilencios?: boolean;
  silencios?: { inicio: number; fin: number }[];
};

export type ProjectProposal = {
  resumen: string;
  cambios: string[];
  bloques: unknown[];
  textos?: Record<string, string>;
  trimSugerido?: { inicio: number; fin: number };
};

export async function generateProjectProposal(opts: ProjectProposalOptions): Promise<ProjectProposal> {
  const prompt = buildGenerarProyectoPrompt(opts);
  const parsed = await generateJson<{
    resumen?: string;
    cambios?: string[];
    bloques?: unknown[];
    textos?: Record<string, string>;
    trimSugerido?: { inicio?: number; fin?: number };
  }>(prompt, { maxTokens: 12000, task: "montaje", expectKey: "bloques" });

  const allowed = new Set(AI_BLOCK_TYPES);
  const bloques = (parsed.bloques ?? [])
    .filter((b: unknown) => {
      if (!b || typeof b !== "object") return false;
      const type = (b as { type?: string }).type;
      return typeof type === "string" && allowed.has(type as typeof AI_BLOCK_TYPES[number]);
    })
    .map(b => withFreeblockBaseline(b as Record<string, unknown>));

  const extraBloques: unknown[] = [];

  if (opts.intro !== false) {
    const titulo = parsed.textos?.titulo ?? "Tu lección";
    const subtitulo = parsed.textos?.subtitulo ?? "";
    extraBloques.push({
      type: "text",
      track: 2,
      startSec: 0,
      durationSec: 3,
      props: { titulo, subtitulo },
    });
  }

  if (opts.outro !== false) {
    const cta = parsed.textos?.cta ?? parsed.textos?.conceptoClave ?? "Sigue aprendiendo";
    extraBloques.push({
      type: "cta",
      track: 2,
      startSec: Math.max(0, opts.duracionSeg - 4),
      durationSec: 4,
      props: { titulo: cta, subtitulo: "", estilo: "pill" },
    });
  }

  if (opts.captions && opts.captions !== "none" && opts.segmentos?.length) {
    for (const seg of opts.segmentos) {
      const text = seg.texto.trim();
      if (!text) continue;
      if (opts.captions === "lowerthird") {
        extraBloques.push({
          type: "lowerthird",
          track: 3,
          startSec: seg.inicio,
          durationSec: Math.max(1, seg.fin - seg.inicio),
          props: { nombre: text, cargo: "", posicion: "bottom" },
        });
      } else {
        extraBloques.push({
          type: "overlay",
          track: 3,
          startSec: seg.inicio,
          durationSec: Math.max(1, seg.fin - seg.inicio),
          props: { texto: text, acento: "", posicion: "bottom" },
        });
      }
    }
  }

  let trimSugerido: { inicio: number; fin: number } | undefined;
  if (opts.trimSilencios && opts.silencios?.length) {
    const inicio = opts.silencios[0]?.inicio ?? 0;
    const fin = opts.silencios[opts.silencios.length - 1]?.fin ?? opts.duracionSeg;
    trimSugerido = parsed.trimSugerido?.inicio != null
      ? { inicio: Number(parsed.trimSugerido.inicio), fin: Number(parsed.trimSugerido.fin) }
      : { inicio: 0, fin: Math.max(0, opts.duracionSeg - (fin - inicio) * 0.1) };
  } else if (parsed.trimSugerido?.inicio != null) {
    trimSugerido = {
      inicio: Number(parsed.trimSugerido.inicio),
      fin: Number(parsed.trimSugerido.fin),
    };
  }

  const cambios = [...(parsed.cambios ?? [])];
  if (opts.intro !== false) cambios.push("Intro con título generado");
  if (opts.outro !== false) cambios.push("CTA de cierre al final");
  if (opts.captions && opts.captions !== "none") {
    cambios.push(`Subtítulos automáticos (${opts.captions})`);
  }
  if (trimSugerido) cambios.push("Recorte de silencios sugerido");

  return {
    resumen: parsed.resumen ?? "Propuesta de edición generada por IA",
    cambios,
    bloques: opts.bloques !== false ? [...bloques, ...extraBloques] : extraBloques,
    textos: parsed.textos,
    trimSugerido,
  };
}
