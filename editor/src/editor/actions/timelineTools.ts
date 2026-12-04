/**
 * Capa de acciones del editor — herramientas tipadas sobre la timeline.
 *
 * Cada tool es una función PURA `(clips, args) → ToolResult` con un esquema Zod.
 * Este módulo es el cimiento del editor IA:
 *   - Lo usa `EditorApp` para mutar el timeline (vía `applyClips`).
 *   - Lo usará el agente conversacional (Fase 2): los esquemas Zod se serializan
 *     a definiciones de tool de Claude con `claudeToolDefinitions()`.
 *   - Se puede exponer por el MCP.
 *
 * Convención: el agente y las tools hablan en SEGUNDOS; la conversión a frames
 * (FPS) es interna. Así el LLM razona en unidades naturales.
 */
import { z } from "zod";
import { validateClipProps, clipPropsSchema } from "../../registry/clipSchema";
import { CLIP_META } from "../../registry/clipMeta";
import { semanticTools } from "./semanticTools";
import { catalogTools } from "./catalogTools";
import type { Clip, ClipType } from "../../compositions/DynamicSequence";
import { AI_BLOCK_TYPES, blockSummary, withDefaultTransform, supportsTransform, DEFAULT_TRANSFORMS, DEFAULT_TRANSFORM } from "../../registry";
import { normalizeAiAnimations, normalizeAiLayers } from "../../registry/aiMotion";
import { MAX_LAYERS, layerTargetsInHtml, readLayers } from "../../compositions/motionLayers";
import { FPS, MIN_CLIP_FRAMES, uid } from "../utils/constants";
import { insertTransitionAtCut, type TransitionSubtipo } from "../utils/clipTransitions";
import type { MotionStyle } from "../../registry/motionStyle";
import { MAX_ZOOMS, normalizeZooms, readZooms } from "../../compositions/videoZoom";
import { SFX_CATALOG, SFX_IDS, sfxUrl } from "../../registry/sfxCatalog";
import {
  computeAddClip,
  computeDeleteClips,
  computeDuplicateClip,
  computeSplitClip,
} from "./clipMutations";

export type ToolResult = {
  /** Nuevo array de clips tras aplicar la acción. */
  clips: Clip[];
  /** Descripción legible de lo que hizo (para el diff/historial del agente). */
  summary: string;
  /** Clip a seleccionar/enfocar tras la acción, si aplica. */
  focusId?: string;
  /** Datos devueltos al modelo (tools de lectura: getClip, findClips…). */
  data?: unknown;
  /** true = no modifica el timeline (no cuenta como "cambio" en el diff). */
  readOnly?: boolean;
};

/** Contexto de proyecto que algunas tools necesitan además de los clips. */
export type ToolContext = {
  /** Dirección de arte: valores por defecto de las capas animadas. */
  motionStyle?: MotionStyle;
};

export type TimelineTool = {
  name: string;
  description: string;
  schema: z.ZodType;
  apply: (clips: Clip[], args: unknown, ctx?: ToolContext) => ToolResult;
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

const secToFrames = (sec: number): number => Math.max(0, Math.round(sec * FPS));
const framesToSec = (frames: number): number => Math.round((frames / FPS) * 100) / 100;

function requireClip(clips: Clip[], id: string): Clip {
  const clip = clips.find(c => c.id === id);
  if (!clip) throw new Error(`No existe ningún clip con id "${id}"`);
  return clip;
}

function assertUnlocked(clip: Clip): void {
  if (clip.locked) throw new Error(`El clip "${clip.id}" está bloqueado`);
}

/** Tipos de clip que el agente puede crear con `addClip` (gráficos, no media). */
const ADDABLE_TYPES = new Set<string>([...AI_BLOCK_TYPES, "intro", "outro"]);

/**
 * Define una tool con esquema Zod tipado y apply que recibe args ya parseados.
 * El `apply` externo (en el registro) parsea con el esquema antes de delegar.
 */
function defineTool<S extends z.ZodType>(def: {
  name: string;
  description: string;
  schema: S;
  apply: (clips: Clip[], args: z.infer<S>, ctx: ToolContext) => ToolResult;
}): TimelineTool {
  return {
    name: def.name,
    description: def.description,
    schema: def.schema,
    apply: (clips, raw, ctx) => def.apply(clips, def.schema.parse(raw) as z.infer<S>, ctx ?? {}),
  };
}

// ─── Tools ───────────────────────────────────────────────────────────────────

const addClip = defineTool({
  name: "addClip",
  description:
    "Añade un bloque gráfico (título, badge, lista, CTA, stat…) a una pista de gráficos (track ≥ 2). No sirve para vídeo/audio (esos vienen de assets). Las props exactas de cada tipo van en el prompt del sistema (BLOQUES DISPONIBLES) — usa EXACTAMENTE esas claves, nunca claves inventadas.",
  schema: z.object({
    type: z.enum([...ADDABLE_TYPES] as [string, ...string[]]).describe("Tipo de bloque — ver BLOQUES DISPONIBLES en el prompt del sistema para sus props exactas"),
    startSec: z.number().min(0).describe("Segundo de inicio en la timeline"),
    durationSec: z.number().min(0.5).describe("Duración en segundos"),
    track: z.number().int().min(2).optional().describe("Pista de gráficos (≥2). Por defecto 2."),
    props: z.record(z.string(), z.unknown()).optional().describe("Propiedades del bloque — SOLO las claves documentadas para este tipo (texto, estilo, colores…)"),
    layers: z.array(z.record(z.string(), z.unknown())).max(MAX_LAYERS).optional().describe("Capas animadas para un diseño HTML (freeblock con props.html y elementos data-layer). Mismo formato que setLayerMotion."),
  }),
  apply: (clips, a, ctx) => {
    if (!ADDABLE_TYPES.has(a.type)) {
      throw new Error(`Tipo "${a.type}" no se puede crear con addClip. Válidos: ${[...ADDABLE_TYPES].join(", ")}`);
    }
    const durationFrames = Math.max(MIN_CLIP_FRAMES, secToFrames(a.durationSec));
    const props = validateClipProps(a.type as ClipType, a.props ?? {});
    if (a.layers?.length) {
      const html = typeof props.html === "string" ? props.html : "";
      const { layers, unknownTargets } = normalizeAiLayers(a.layers, { durationFrames, fps: FPS, html, style: ctx.motionStyle });
      if (!html.trim() || unknownTargets.length) {
        throw new Error(`Las capas necesitan elementos data-layer en props.html${unknownTargets.length ? `: faltan "${unknownTargets.join('", "')}"` : ""}`);
      }
      props.layers = layers;
    }
    const clip = withDefaultTransform({
      id: uid(),
      type: a.type as ClipType,
      track: a.track ?? 2,
      startFrame: secToFrames(a.startSec),
      durationFrames,
      props: { ...CLIP_META[a.type as ClipType].defaultProps, ...props },
    });
    return {
      clips: computeAddClip(clips, clip),
      summary: `Añadido ${blockSummary(clip.type, clip.props)} en ${framesToSec(clip.startFrame)}s`,
      focusId: clip.id,
    };
  },
});

const moveClip = defineTool({
  name: "moveClip",
  description: "Mueve un clip a otro momento de la timeline y/o a otra pista.",
  schema: z.object({
    clipId: z.string(),
    startSec: z.number().min(0).optional().describe("Nuevo segundo de inicio"),
    track: z.number().int().min(0).optional().describe("Nueva pista"),
  }),
  apply: (clips, a) => {
    const src = requireClip(clips, a.clipId);
    assertUnlocked(src);
    const startFrame = a.startSec != null ? secToFrames(a.startSec) : src.startFrame;
    const track = a.track != null ? a.track : src.track;
    return {
      clips: clips.map(c => (c.id === a.clipId ? { ...c, startFrame, track } : c)),
      summary: `Movido a ${framesToSec(startFrame)}s (pista ${track})`,
      focusId: a.clipId,
    };
  },
});

const trimClip = defineTool({
  name: "trimClip",
  description: "Cambia la duración (y opcionalmente el inicio) de un clip en la timeline.",
  schema: z.object({
    clipId: z.string(),
    durationSec: z.number().min(0.5).optional().describe("Nueva duración en segundos"),
    startSec: z.number().min(0).optional().describe("Nuevo inicio en segundos"),
  }),
  apply: (clips, a) => {
    const src = requireClip(clips, a.clipId);
    assertUnlocked(src);
    const startFrame = a.startSec != null ? secToFrames(a.startSec) : src.startFrame;
    const durationFrames = a.durationSec != null
      ? Math.max(MIN_CLIP_FRAMES, secToFrames(a.durationSec))
      : src.durationFrames;
    return {
      clips: clips.map(c => (c.id === a.clipId ? { ...c, startFrame, durationFrames } : c)),
      summary: `Ajustado a ${framesToSec(durationFrames)}s`,
      focusId: a.clipId,
    };
  },
});

const setClipProps = defineTool({
  name: "setClipProps",
  description: "Modifica propiedades de un clip (texto, estilo, colores, volumen…). Hace merge con las existentes.",
  schema: z.object({
    clipId: z.string(),
    props: z.record(z.string(), z.unknown()).describe("Propiedades a fusionar"),
  }),
  apply: (clips, a) => {
    const src = requireClip(clips, a.clipId);
    assertUnlocked(src);
    const props = validateClipProps(src.type, a.props);
    return {
      clips: clips.map(c =>
        c.id === a.clipId ? { ...c, props: { ...c.props, ...props } } : c,
      ),
      summary: `Propiedades actualizadas (${Object.keys(a.props).join(", ")})`,
      focusId: a.clipId,
    };
  },
});

const deleteClip = defineTool({
  name: "deleteClip",
  description: "Elimina un clip. Con ripple=true, desplaza los clips posteriores para cerrar el hueco.",
  schema: z.object({
    clipId: z.string(),
    ripple: z.boolean().optional().describe("Cerrar el hueco desplazando clips posteriores"),
  }),
  apply: (clips, a) => {
    const src = requireClip(clips, a.clipId);
    return {
      clips: computeDeleteClips(clips, [src], a.ripple ?? false),
      summary: `Eliminado clip ${blockSummary(src.type, src.props)}`,
    };
  },
});

const duplicateClip = defineTool({
  name: "duplicateClip",
  description: "Duplica un clip justo después del original.",
  schema: z.object({ clipId: z.string() }),
  apply: (clips, a) => {
    const r = computeDuplicateClip(clips, a.clipId);
    if (!r) throw new Error(`No se pudo duplicar el clip "${a.clipId}"`);
    return { clips: r.clips, summary: "Clip duplicado", focusId: r.newId };
  },
});

const splitClip = defineTool({
  name: "splitClip",
  description: "Divide un clip en dos en el segundo indicado.",
  schema: z.object({
    clipId: z.string(),
    atSec: z.number().min(0).describe("Segundo (absoluto en timeline) donde cortar"),
  }),
  apply: (clips, a) => {
    const r = computeSplitClip(clips, a.clipId, secToFrames(a.atSec));
    if (!r) throw new Error(`No se pudo dividir el clip "${a.clipId}" en ${a.atSec}s`);
    return { clips: r.clips, summary: `Dividido en ${a.atSec}s`, focusId: r.focusId };
  },
});

const removeGaps = defineTool({
  name: "removeGaps",
  description: "Cierra los huecos entre clips de una pista para que queden contiguos (útil tras borrar clips).",
  schema: z.object({
    track: z.number().int().min(0).optional().describe("Pista a compactar (por defecto 0 = vídeo)"),
  }),
  apply: (clips, a) => {
    const track = a.track ?? 0;
    const onTrack = clips.filter(c => c.track === track).sort((x, y) => x.startFrame - y.startFrame);
    if (onTrack.length < 2) return { clips, summary: `Sin huecos que cerrar en la pista ${track}` };
    const moved = new Map<string, number>();
    let cursor = onTrack[0]!.startFrame;
    for (const c of onTrack) {
      moved.set(c.id, cursor);
      cursor += c.durationFrames;
    }
    return {
      clips: clips.map(c => (moved.has(c.id) ? { ...c, startFrame: moved.get(c.id)! } : c)),
      summary: `Huecos cerrados en la pista ${track}`,
    };
  },
});

// ─── Media y transiciones ─────────────────────────────────────────────────────

const MEDIA_CLIP_TYPE = { video: "video", image: "imageoverlay", audio: "audio" } as const;
/** Solo URLs servidas por el propio editor: un asset inventado no pasa de aquí. */
const MEDIA_URL = /^(https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?)?\/(project-assets|user-assets|uploads)\//;

const addMediaClip = defineTool({
  name: "addMediaClip",
  description:
    "Coloca en la timeline un vídeo, imagen o audio YA subido al proyecto. `url` debe ser exactamente la de la lista de assets (nunca inventada). Vídeo → pista 0 por defecto; imagen/audio → pista nueva por encima. Sin durationSec se usa la duración real del archivo cuando se conoce.",
  schema: z.object({
    kind: z.enum(["video", "image", "audio"]),
    url: z.string().regex(MEDIA_URL, "La url debe ser un asset del editor (/project-assets/…, /user-assets/… o /uploads/…)"),
    startSec: z.number().min(0).describe("Segundo de inicio en la timeline"),
    durationSec: z.number().min(0.5).optional().describe("Duración en la timeline"),
    track: z.number().int().min(0).optional(),
    startAtSec: z.number().min(0).optional().describe("Vídeo/audio: segundo del archivo original donde empieza"),
    backgroundMusic: z.boolean().optional().describe("Audio: música de fondo (volumen bajo, ducking bajo la voz y fundidos)"),
  }),
  apply: (clips, a) => {
    const type = MEDIA_CLIP_TYPE[a.kind];
    const meta = CLIP_META[type];
    const maxTrack = Math.max(2, ...clips.map(c => c.track));
    const base = {
      id: uid(),
      type,
      track: a.track ?? (a.kind === "video" ? 0 : maxTrack + 1),
      startFrame: secToFrames(a.startSec),
      durationFrames: a.durationSec != null ? Math.max(MIN_CLIP_FRAMES, secToFrames(a.durationSec)) : meta.defaultDuration,
    };
    const startAt = a.startAtSec != null ? { startAt: a.startAtSec } : {};
    const clip: Clip = a.kind === "video"
      ? { ...base, props: { src: a.url, serverSrc: a.url, startAt: a.startAtSec ?? 0 } }
      : withDefaultTransform({
          ...base,
          props: a.kind === "audio" && a.backgroundMusic
            ? { ...meta.defaultProps, src: a.url, ...startAt, rolAudio: "musica", volume: 0.35, duckLevel: 0.3, fadeIn: 30, fadeOut: 30 }
            : { ...meta.defaultProps, src: a.url, ...(a.kind === "audio" ? startAt : {}) },
        });
    return {
      clips: computeAddClip(clips, clip),
      summary: `Añadido ${meta.label.toLowerCase()} en ${framesToSec(clip.startFrame)}s (pista ${clip.track})`,
      focusId: clip.id,
    };
  },
});

const addSfx = defineTool({
  name: "addSfx",
  description:
    "Coloca un efecto de sonido sincronizado con un momento visual. `atSec` es el instante del GOLPE en pantalla (el frame donde el elemento entra, cambia el plano o aparece la cifra): el clip se adelanta lo necesario para que el pico del sonido caiga justo ahí. " +
    SFX_CATALOG.map(s => `${s.id}: ${s.description}`).join(" ") +
    " Úsalos como acento en los cambios de idea, no en cada elemento: demasiados efectos delatan una plantilla. Volumen 0.3–0.6, siempre por debajo de la voz.",
  schema: z.object({
    kind: z.enum(SFX_IDS),
    atSec: z.number().min(0).describe("Momento del golpe visual en la timeline"),
    volume: z.number().min(0).max(1).optional().describe("0.45 por defecto"),
    track: z.number().int().min(2).optional(),
  }),
  apply: (clips, a) => {
    const sfx = SFX_CATALOG.find(s => s.id === a.kind)!;
    // El pico del archivo cae en el frame pedido; si el efecto empezaría antes de 0, se recorta su inicio.
    const startFrame = secToFrames(a.atSec) - Math.round(sfx.peakSec * FPS);
    const clip: Clip = {
      id: uid(),
      type: "audio",
      track: a.track ?? Math.max(4, ...clips.filter(c => c.type === "audio").map(c => c.track)),
      startFrame: Math.max(0, startFrame),
      // Mínimo de un segundo del editor; el archivo es más corto y el resto es silencio.
      durationFrames: Math.max(MIN_CLIP_FRAMES, Math.ceil(sfx.durationSec * FPS)),
      props: {
        ...CLIP_META.audio.defaultProps, src: sfxUrl(sfx.id), rolAudio: "efecto", volume: a.volume ?? 0.45,
        startAt: startFrame < 0 ? -startFrame / FPS : 0,
      },
    };
    return {
      clips: computeAddClip(clips, clip),
      summary: `Efecto ${sfx.label.toLowerCase()} en ${a.atSec}s`,
      focusId: clip.id,
    };
  },
});

const addTransition = defineTool({
  name: "addTransition",
  description:
    "Inserta una transición en el corte entre un clip y su vecino contiguo de la misma pista. Úsala solo cuando el cambio de plano lo pida (cambio de sección, de tema o de ritmo); el corte seco es lo normal. Entre dos vídeos, crossfade (disolvencia), slideover (el plano nuevo entra deslizando) y zoomthrough (zoom entre planos) mezclan de verdad las dos imágenes; el resto de subtipos son cortinillas que tapan el corte.",
  schema: z.object({
    clipId: z.string(),
    subtipo: z.string().describe("Tipo de transición — consulta getClipSchema('transition')"),
    direction: z.enum(["after", "before"]).optional().describe("Corte de salida (after, por defecto) o de entrada (before) del clip"),
  }),
  apply: (clips, a) => {
    requireClip(clips, a.clipId);
    const { subtipo } = validateClipProps("transition", { subtipo: a.subtipo }) as { subtipo: TransitionSubtipo };
    const next = insertTransitionAtCut(clips, a.clipId, subtipo, a.direction ?? "after");
    if (!next) throw new Error(`El clip "${a.clipId}" no tiene un clip contiguo en ese corte donde poner la transición`);
    return { clips: next, summary: `Transición ${subtipo} en el corte`, focusId: next[next.length - 1]!.id };
  },
});

const setVideoZoom = defineTool({
  name: "setVideoZoom",
  description:
    "Añade zooms / punch-ins a un clip de vídeo: tramos en los que la imagen se acerca a un punto. Úsalo para subrayar una frase clave, cambiar de 'plano' sin cortar o dar ritmo a una toma larga de alguien hablando. " +
    "Cada zoom: atSec y durationSec (segundos desde el inicio DEL CLIP), scale (1.1–1.25 habitual), x/y = punto de interés en % de la imagen (la cara suele estar en y≈35) y style: \"corte\" (salto seco, lo normal en formato corto) o \"suave\" (transición de 6 frames). " +
    "Alterna tramos con y sin zoom y no los hagas todos iguales. replace=true sustituye los zooms existentes; zooms=[] con replace los quita.",
  schema: z.object({
    clipId: z.string(),
    zooms: z.array(z.object({
      atSec: z.number().min(0),
      durationSec: z.number().min(0.1).optional(),
      scale: z.number().min(1).max(3).optional(),
      x: z.number().min(0).max(100).optional(),
      y: z.number().min(0).max(100).optional(),
      style: z.enum(["corte", "suave"]).optional(),
    })).max(MAX_ZOOMS),
    replace: z.boolean().optional(),
  }),
  apply: (clips, a) => {
    const src = requireClip(clips, a.clipId);
    assertUnlocked(src);
    if (src.type !== "video") throw new Error(`El clip "${src.id}" no es un vídeo: el zoom se aplica a clips de vídeo`);
    const added = normalizeZooms(a.zooms, src.durationFrames, FPS);
    const zooms = [...(a.replace ? [] : readZooms(src.props.zooms)), ...added].sort((x, y) => x.start - y.start).slice(0, MAX_ZOOMS);
    return {
      clips: clips.map(c => (c.id === a.clipId ? { ...c, props: { ...c.props, zooms } } : c)),
      summary: added.length ? `${added.length} zoom(s) en el vídeo` : "Zooms del vídeo eliminados",
      focusId: a.clipId,
      data: { zooms },
    };
  },
});

// ─── Motion: posición y keyframes ─────────────────────────────────────────────

const setTransform = defineTool({
  name: "setTransform",
  description:
    "Posiciona y dimensiona un clip en pantalla. Coordenadas en % del canvas: x/y = CENTRO de la caja (0-100), w/h = tamaño (3-100). Solo los campos que pases; el resto se conserva.",
  schema: z.object({
    clipId: z.string(),
    x: z.number().min(0).max(100).optional(),
    y: z.number().min(0).max(100).optional(),
    w: z.number().min(3).max(100).optional(),
    h: z.number().min(3).max(100).optional(),
    rotation: z.number().min(-180).max(180).optional(),
    opacity: z.number().min(0).max(1).optional(),
  }),
  apply: (clips, a) => {
    const src = requireClip(clips, a.clipId);
    assertUnlocked(src);
    if (!supportsTransform(src.type)) {
      throw new Error(`El tipo "${src.type}" no soporta transform (vídeo/audio ocupan todo el lienzo)`);
    }
    const base = src.transform ?? DEFAULT_TRANSFORMS[src.type] ?? DEFAULT_TRANSFORM;
    const next = {
      ...base,
      ...(a.x != null ? { x: a.x } : {}),
      ...(a.y != null ? { y: a.y } : {}),
      ...(a.w != null ? { w: a.w } : {}),
      ...(a.h != null ? { h: a.h } : {}),
      ...(a.rotation != null ? { rotation: a.rotation } : {}),
      ...(a.opacity != null ? { opacity: a.opacity } : {}),
    };
    return {
      clips: clips.map(c => (c.id === a.clipId ? { ...c, transform: next } : c)),
      summary: `Colocado en x=${next.x} y=${next.y} (${next.w}×${next.h}%)`,
      focusId: a.clipId,
    };
  },
});

const kfPointSchema = z.object({
  sec: z.number().min(0).describe("Segundos desde el inicio DEL CLIP"),
  value: z.number(),
  easing: z.union([
    z.enum(["linear", "hold", "ease-in", "ease-out", "ease-in-out", "snap", "soft", "emphasized", "accelerate", "spring", "spring-soft", "spring-bouncy"]),
    z.object({ bezier: z.array(z.number()).length(4) }),
    z.object({ spring: z.object({ damping: z.number(), stiffness: z.number().optional(), mass: z.number().optional() }) }),
  ]).optional().describe("Curva del tramo que empieza en este punto. snap = entra rápido y frena (entradas); accelerate = salidas; spring = muelle"),
});

const setKeyframes = defineTool({
  name: "setKeyframes",
  description:
    "Anima un clip con keyframes (motion graphics). Canales: opacity (0-1), x, y (% centro), w, h (% tamaño), rotation (grados). Cada canal es una lista de puntos {sec, value, easing?} con sec relativo al inicio del clip; el último punto es el estado de reposo. Reemplaza los canales que pases; los demás se conservan. Movimientos sutiles (2-10%).",
  schema: z.object({
    clipId: z.string(),
    opacity: z.array(kfPointSchema).optional(),
    x: z.array(kfPointSchema).optional(),
    y: z.array(kfPointSchema).optional(),
    w: z.array(kfPointSchema).optional(),
    h: z.array(kfPointSchema).optional(),
    rotation: z.array(kfPointSchema).optional(),
  }),
  apply: (clips, a) => {
    const src = requireClip(clips, a.clipId);
    assertUnlocked(src);
    const channels = { opacity: a.opacity, x: a.x, y: a.y, w: a.w, h: a.h, rotation: a.rotation };
    const normalized = normalizeAiAnimations(channels, src.durationFrames, FPS);
    if (!normalized) {
      throw new Error("Cada canal necesita al menos 2 puntos {sec, value} válidos");
    }
    const merged = { ...src.animations, ...normalized };
    const names = Object.keys(normalized).map(k => k.replace("transform.", "")).join(", ");
    return {
      clips: clips.map(c => (c.id === a.clipId ? { ...c, animations: merged } : c)),
      summary: `Animado ${names} con keyframes`,
      focusId: a.clipId,
    };
  },
});

const setLayerMotion = defineTool({
  name: "setLayerMotion",
  description:
    "Anima los elementos INTERNOS de un clip con diseño HTML (freeblock o cualquier clip con props.html). Marca en el HTML cada elemento a animar con data-layer=\"nombre\" y pasa una capa por nombre. Cada capa admite: " +
    "`preset` de entrada (fade, rise, drop, slide-left, slide-right, scale-in, pop, blur-in, wipe-up/down/left/right, flip-up) con `at` y `duration` en segundos y `ease` (snap, soft, emphasized, spring, spring-soft, spring-bouncy, o {bezier:[x1,y1,x2,y2]} / {spring:{damping,stiffness}}); " +
    "`out` de salida ({preset: fade|rise|drop|slide-left|slide-right|scale-out|blur-out|wipe-*, duration}); " +
    "`split` (word, letter, children) con `stagger` en frames (2-4 habitual) para que cada palabra, letra o hijo entre escalonado; " +
    "y `tracks` con keyframes propios por propiedad ({sec|frame|beat, value, ease?}) sobre opacity, x, y (% del bloque), selfX, selfY (% del propio elemento), scale, scaleX, scaleY, rotate, rotateX, rotateY, blur, clipTop/Right/Bottom/Left (0-100), color, background. " +
    "Con capas, el bloque deja de usar su entrada enlatada: el movimiento lo definen ellas. Las capas se fusionan por nombre con las existentes; replace=true las sustituye todas. " +
    "Ejemplo: [{target:\"titulo\", split:\"word\", stagger:3, preset:\"rise\", at:0.2, duration:0.5, out:{preset:\"fade\"}}, {target:\"barra\", tracks:{scaleX:[{sec:0.4,value:0,ease:\"snap\"},{sec:1,value:1}]}, origin:\"0% 50%\"}]. " +
    "Los elementos inline (span) no admiten transformaciones: usa display:inline-block o un div.",
  schema: z.object({
    clipId: z.string(),
    layers: z.array(z.record(z.string(), z.unknown())).max(MAX_LAYERS),
    replace: z.boolean().optional().describe("Sustituye todas las capas del clip en vez de fusionar por nombre"),
    bpm: z.number().min(40).max(240).optional().describe("Tempo para los tiempos en `beat` (120 por defecto)"),
  }),
  apply: (clips, a, ctx) => {
    const src = requireClip(clips, a.clipId);
    assertUnlocked(src);
    const html = typeof src.props.html === "string" ? src.props.html : "";
    if (!html.trim()) throw new Error(`El clip "${src.id}" no tiene diseño HTML (props.html): las capas animan elementos data-layer de ese HTML`);
    const { layers, unknownTargets } = normalizeAiLayers(a.layers, { durationFrames: src.durationFrames, fps: FPS, bpm: a.bpm, html, style: ctx.motionStyle });
    if (unknownTargets.length) {
      const available = layerTargetsInHtml(html);
      throw new Error(`No hay elementos data-layer="${unknownTargets.join('", "')}" en el HTML del clip. ${available.length ? `Disponibles: ${available.join(", ")}` : "El HTML no tiene ningún data-layer: añádelos con setClipProps"}`);
    }
    if (!layers.length && a.layers.length) throw new Error("Ninguna capa válida: cada una necesita target y un preset, out o tracks con al menos un keyframe");
    const existing = a.replace ? [] : readLayers(src.props.layers).filter(l => !layers.some(n => n.target === l.target));
    const next = [...existing, ...layers].slice(0, MAX_LAYERS);
    return {
      clips: clips.map(c => (c.id === a.clipId ? { ...c, props: { ...c.props, layers: next } } : c)),
      summary: layers.length ? `Capas animadas: ${layers.map(l => l.target).join(", ")}` : "Capas animadas eliminadas",
      focusId: a.clipId,
      data: { layers: next },
    };
  },
});

// ─── Tools de lectura (el agente consulta antes de actuar) ────────────────────

const getClip = defineTool({
  name: "getClip",
  description: "Devuelve los detalles completos de un clip (props, transform, tiempos). Útil antes de modificarlo. No cambia nada.",
  schema: z.object({ clipId: z.string() }),
  apply: (clips, a) => {
    const c = requireClip(clips, a.clipId);
    return {
      clips,
      readOnly: true,
      focusId: c.id,
      summary: `Consultado clip ${blockSummary(c.type, c.props)}`,
      data: {
        id: c.id,
        type: c.type,
        track: c.track,
        startSec: framesToSec(c.startFrame),
        durationSec: framesToSec(c.durationFrames),
        props: c.props,
        transform: c.transform,
        animations: c.animations,
        ...(c.locked ? { locked: true } : {}),
      },
    };
  },
});

const findClips = defineTool({
  name: "findClips",
  description: "Busca clips por tipo, pista, rango de tiempo o texto contenido en sus props. Devuelve resúmenes con sus id. No cambia nada.",
  schema: z.object({
    type: z.string().optional().describe("Tipo de clip, p.ej. 'video', 'text', 'badge', 'cta'"),
    track: z.number().int().min(0).optional(),
    fromSec: z.number().min(0).optional().describe("Solo clips que solapen desde este segundo"),
    toSec: z.number().min(0).optional().describe("Solo clips que solapen hasta este segundo"),
    textContains: z.string().optional().describe("Texto a buscar dentro de las props (insensible a mayúsculas)"),
  }),
  apply: (clips, a) => {
    const needle = a.textContains?.toLowerCase();
    const found = clips.filter(c => {
      if (a.type && c.type !== a.type) return false;
      if (a.track != null && c.track !== a.track) return false;
      const start = framesToSec(c.startFrame);
      const end = framesToSec(c.startFrame + c.durationFrames);
      if (a.fromSec != null && end < a.fromSec) return false;
      if (a.toSec != null && start > a.toSec) return false;
      if (needle && !JSON.stringify(c.props ?? {}).toLowerCase().includes(needle)) return false;
      return true;
    });
    return {
      clips,
      readOnly: true,
      summary: `Encontrados ${found.length} clip(s)`,
      data: found.map(c => ({
        id: c.id,
        type: c.type,
        track: c.track,
        startSec: framesToSec(c.startFrame),
        durationSec: framesToSec(c.durationFrames),
        summary: blockSummary(c.type, c.props),
        ...(c.locked ? { locked: true } : {}),
      })),
    };
  },
});

// ─── Registro y dispatch ───────────────────────────────────────────────────────

export const TIMELINE_TOOLS: TimelineTool[] = [
  defineTool({ name: "getClipSchema", description: "Consulta props admitidas, defaults y controles de un tipo antes de generar o editar. No modifica clips.",
    schema: z.object({ type: z.enum(Object.keys(CLIP_META) as [ClipType, ...ClipType[]]) }),
    apply: (clips, a) => ({ clips, readOnly: true, summary: `Contrato de ${a.type}`, data: {
      defaults: CLIP_META[a.type].defaultProps, fields: CLIP_META[a.type].fields, schema: z.toJSONSchema(clipPropsSchema(a.type)),
    } }) }),
  getClip,
  findClips,
  addClip,
  addMediaClip,
  addSfx,
  addTransition,
  moveClip,
  trimClip,
  setClipProps,
  setTransform,
  setKeyframes,
  setLayerMotion,
  setVideoZoom,
  deleteClip,
  duplicateClip,
  splitClip,
  removeGaps,
  ...semanticTools(runTimelineTool),
  ...catalogTools(runTimelineTool),
];

const TOOLS_BY_NAME = new Map(TIMELINE_TOOLS.map(t => [t.name, t]));

/** Ejecuta una tool por nombre. Lanza si no existe o si los args no validan. */
export function runTimelineTool(name: string, clips: Clip[], args: unknown, ctx?: ToolContext): ToolResult {
  const tool = TOOLS_BY_NAME.get(name);
  if (!tool) throw new Error(`Tool desconocida: "${name}"`);
  const result = tool.apply(clips, args, ctx);
  if (!result.readOnly) {
    const after = new Map(result.clips.map(c => [c.id, c]));
    for (const clip of clips) {
      if (clip.locked && JSON.stringify(clip) !== JSON.stringify(after.get(clip.id))) assertUnlocked(clip);
    }
    if (JSON.stringify(result.clips) === JSON.stringify(clips)) throw new Error("La operación no produce cambios.");
    for (const c of result.clips) {
      // Las transiciones son overlays de corte (ver qualityChecks.ts): no están
      // sujetas al mínimo de 1s, o cualquier acción de IA en un proyecto con una
      // transición existente fallaría aunque la transición no sea el clip tocado.
      const minFrames = c.type === "transition" ? 1 : MIN_CLIP_FRAMES;
      if (!Number.isSafeInteger(c.startFrame) || c.startFrame < 0 || !Number.isSafeInteger(c.durationFrames) || c.durationFrames < minFrames) throw new Error("Tiempos de clip inválidos (mínimo 1 segundo).");
    }
  }
  return result.focusId ? { ...result, data: { ...(result.data as object ?? {}), clipId: result.focusId } } : result;
}

/**
 * Definiciones de tool para la API de Claude (tool-use). Se genera el JSON Schema
 * desde el esquema Zod (Zod 4 · `z.toJSONSchema`). Fase 2 lo enviará como `tools`.
 */
export function claudeToolDefinitions(): { name: string; description: string; input_schema: unknown }[] {
  return TIMELINE_TOOLS.map(t => ({
    name: t.name,
    description: t.description,
    input_schema: z.toJSONSchema(t.schema),
  }));
}

/** Nombres de las tools de solo lectura (no proponen cambios; el Director las excluye). */
export const READ_ONLY_TOOL_NAMES = new Set(["getClip", "findClips", "getClipSchema", "searchDesignCatalog"]);

/** Solo tools de escritura — para el Director, cuyas sugerencias deben ser acciones. */
export function writeToolDefinitions(): { name: string; description: string; input_schema: unknown }[] {
  return claudeToolDefinitions().filter(t => !READ_ONLY_TOOL_NAMES.has(t.name));
}

// ─── Lectura del estado (contexto para el agente) ──────────────────────────────

export type ClipSummary = {
  id: string;
  type: ClipType;
  track: number;
  startSec: number;
  durationSec: number;
  summary: string;
  locked?: boolean;
  props?: Record<string, unknown>;
  transform?: Clip["transform"];
  animations?: Clip["animations"];
  detailsOmitted?: boolean;
};

export type ProjectSummary = {
  totalSec: number;
  clipCount: number;
  clips: ClipSummary[];
};

/** Resumen compacto del proyecto para inyectar como contexto del agente. */
export function describeProject(clips: Clip[], selectedClipId?: string): ProjectSummary {
  const sorted = [...clips].sort((a, b) =>
    a.track !== b.track ? a.track - b.track : a.startFrame - b.startFrame,
  );
  const totalFrames = clips.reduce((max, c) => Math.max(max, c.startFrame + c.durationFrames), 0);
  const details = new Set<string>();
  let budget = 48_000;
  for (const c of [...sorted].sort((a, b) => Number(b.id === selectedClipId) - Number(a.id === selectedClipId))) {
    const length = JSON.stringify({ props: c.props, transform: c.transform, animations: c.animations }).length;
    if (length <= budget) { details.add(c.id); budget -= length; }
  }
  return {
    totalSec: framesToSec(totalFrames),
    clipCount: clips.length,
    clips: sorted.map(c => ({
      id: c.id,
      type: c.type,
      track: c.track,
      startSec: framesToSec(c.startFrame),
      durationSec: framesToSec(c.durationFrames),
      summary: blockSummary(c.type, c.props).slice(0, 160),
      ...(details.has(c.id) ? { props: c.props, transform: c.transform, animations: c.animations } : { detailsOmitted: true }),
      ...(c.locked ? { locked: true } : {}),
    })),
  };
}
