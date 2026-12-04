/**
 * Motion generado por IA — normalización compartida (cliente + servidor).
 *
 * La IA propone movimiento por tres vías y aquí se valida TODO antes de tocar
 * un clip (los modelos débiles devuelven valores fuera de rango con frecuencia):
 *  1. `transform` del bloque: posición/tamaño en % del canvas → `normalizeAiTransform`.
 *  2. `animations`: keyframes por canal en SEGUNDOS → `normalizeAiAnimations`
 *     (se convierten a frames locales del clip y se clampan).
 *  3. Props de entrada/salida (`entrada`, `salida`, `delayEntrada`…) que anima
 *     el wrapper del clip → `resolveMotionProps` + `motionStateAt`.
 */
import type { ClipTransform } from "../compositions/DynamicSequence";
import type { ClipAnimations, KeyframeChannel, KeyframeEasing } from "../compositions/keyframeResolve";
import { DEFAULT_TRANSFORMS, DEFAULT_TRANSFORM } from "./transforms";
import type { ClipType } from "../compositions/DynamicSequence";
import { DEFAULT_MOTION_STYLE_ID, MOTION_STYLES, type MotionStyle } from "./motionStyle";
import {
  LAYER_NUMERIC_PROPS, LAYER_PROPS, LAYER_SPLITS, STAGGER_ORIGINS, MAX_LAYERS, MAX_LAYER_KEYS, layerTargetsInHtml, splitLayerHtml, staggerOffsets,
  type LayerEase, type LayerKey, type LayerNumericProp, type LayerProp, type LayerSplit, type LayerStagger, type MotionLayer,
} from "../compositions/motionLayers";

// ─── Transform ───────────────────────────────────────────────────────────────

const clampNum = (v: unknown, lo: number, hi: number): number | undefined => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : undefined;
};

/**
 * Valida un transform propuesto por la IA. A diferencia del validador del
 * montaje (que rechaza), aquí CLAMPEAMOS: un buen layout con w=102 no debe
 * perderse por 2 puntos. Solo se descarta si faltan x/y/w/h por completo.
 */
export function normalizeAiTransform(raw: unknown, type: ClipType): ClipTransform | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const t = raw as Record<string, unknown>;
  const x = clampNum(t.x, 0, 100);
  const y = clampNum(t.y, 0, 100);
  const w = clampNum(t.w, 3, 100);
  const h = clampNum(t.h, 3, 100);
  if (x == null || y == null || w == null || h == null) return undefined;
  const def = DEFAULT_TRANSFORMS[type] ?? DEFAULT_TRANSFORM;
  return {
    x, y, w, h,
    rotation: clampNum(t.rotation, -180, 180) ?? def.rotation,
    opacity: clampNum(t.opacity, 0, 1) ?? def.opacity,
    lockAspect: t.lockAspect != null ? Boolean(t.lockAspect) : def.lockAspect,
  };
}

// ─── Keyframes ───────────────────────────────────────────────────────────────

/** Canales que la IA puede animar, con su rango de valores válido. */
const AI_CHANNELS: Record<string, { path: keyof ClipAnimations; min: number; max: number }> = {
  opacity: { path: "transform.opacity", min: 0, max: 1 },
  x: { path: "transform.x", min: -30, max: 130 },
  y: { path: "transform.y", min: -30, max: 130 },
  w: { path: "transform.w", min: 1, max: 130 },
  h: { path: "transform.h", min: 1, max: 130 },
  rotation: { path: "transform.rotation", min: -360, max: 360 },
};

const AI_EASINGS = new Set<KeyframeEasing>(["linear", "hold", "ease-in-out", "ease-in", "ease-out"]);

export type AiKeyframePoint = { sec?: number; value?: number; easing?: unknown };

/**
 * Convierte `animations` de la IA ({ canal: [{sec, value, easing?}] }, tiempos en
 * segundos RELATIVOS al inicio del clip) en ClipAnimations por frames. Devuelve
 * undefined si no hay ningún canal válido.
 */
export function normalizeAiAnimations(
  raw: unknown,
  durationFrames: number,
  fps: number,
): ClipAnimations | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: ClipAnimations = {};
  let any = false;

  for (const [key, spec] of Object.entries(AI_CHANNELS)) {
    const points = (raw as Record<string, unknown>)[key];
    if (!Array.isArray(points)) continue;
    const kfs = points
      .filter((p): p is AiKeyframePoint => Boolean(p) && typeof p === "object")
      .map(p => {
        const sec = Number(p.sec);
        const value = clampNum(p.value, spec.min, spec.max);
        if (!Number.isFinite(sec) || value == null) return null;
        const frame = Math.round(Math.min(Math.max(sec, 0) * fps, durationFrames));
        const easing = normalizeEase(p.easing);
        return { frame, value, ...(easing ? { easing } : {}) };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null)
      .sort((a, b) => a.frame - b.frame)
      .slice(0, 8);
    // Dedup por frame (la IA a veces repite el mismo tiempo)
    const dedup = kfs.filter((p, i) => i === 0 || p.frame !== kfs[i - 1]!.frame);
    if (dedup.length >= 2) {
      out[spec.path] = { keyframes: dedup } satisfies KeyframeChannel;
      any = true;
    }
  }
  return any ? out : undefined;
}

// ─── Entrada / salida por props (wrapper de cualquier clip con transform) ────

export const MOTION_ENTRADAS = ["none", "fade", "fade-up", "fade-down", "slide-left", "slide-right", "scale-in", "pop"] as const;
export const MOTION_SALIDAS = ["none", "fade", "fade-up", "fade-down", "slide-left", "slide-right", "scale-out"] as const;

export type MotionProps = {
  entrada?: (typeof MOTION_ENTRADAS)[number];
  salida?: (typeof MOTION_SALIDAS)[number];
  /** Segundos desde el inicio del clip hasta que empieza la entrada. */
  delayEntrada: number;
  duracionEntrada: number;
  duracionSalida: number;
};

/**
 * Presets de motion de ciclo completo (entrada + salida + timing) definidos en
 * código. La IA (o el usuario) solo elige un NOMBRE — la vía más robusta con
 * modelos débiles: no pueden equivocarse en los detalles.
 */
export const MOTION_PRESETS: Record<string, Partial<MotionProps>> = {
  hero: { entrada: "fade-up", salida: "fade", duracionEntrada: 0.6, duracionSalida: 0.4 },
  "lower-third": { entrada: "slide-right", salida: "slide-left", duracionEntrada: 0.5, duracionSalida: 0.4 },
  kpi: { entrada: "pop", salida: "scale-out", duracionEntrada: 0.5, duracionSalida: 0.35 },
  panel: { entrada: "slide-left", salida: "slide-right", duracionEntrada: 0.5, duracionSalida: 0.4 },
  cta: { entrada: "scale-in", salida: "fade", duracionEntrada: 0.5, duracionSalida: 0.35 },
  soft: { entrada: "fade", salida: "fade", duracionEntrada: 0.45, duracionSalida: 0.45 },
};

/** Lee las props de motion del clip. Devuelve null si el clip no define movimiento de wrapper. */
export function resolveMotionProps(props: Record<string, unknown> | undefined): MotionProps | null {
  if (!props) return null;
  const preset = typeof props.motion === "string" ? MOTION_PRESETS[props.motion] : undefined;
  const entrada = MOTION_ENTRADAS.includes(props.entrada as never)
    ? (props.entrada as MotionProps["entrada"])
    : preset?.entrada;
  const salida = MOTION_SALIDAS.includes(props.salida as never)
    ? (props.salida as MotionProps["salida"])
    : preset?.salida;
  if (!entrada && !salida) return null;
  const num = (v: unknown, lo: number, hi: number, dflt: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
  };
  return {
    entrada,
    salida,
    delayEntrada: num(props.delayEntrada, 0, 10, preset?.delayEntrada ?? 0),
    duracionEntrada: num(props.duracionEntrada, 0.1, 3, preset?.duracionEntrada ?? 0.45),
    duracionSalida: num(props.duracionSalida, 0.1, 3, preset?.duracionSalida ?? 0.35),
  };
}

function easeOutCubic(t: number): number { return 1 - Math.pow(1 - t, 3); }
function easeInCubic(t: number): number { return t * t * t; }

function entranceState(kind: NonNullable<MotionProps["entrada"]>, p: number): { opacity: number; transform: string } {
  const inv = 1 - p;
  switch (kind) {
    case "none": return { opacity: 1, transform: "none" };
    case "fade": return { opacity: p, transform: "none" };
    case "fade-up": return { opacity: p, transform: `translateY(${(inv * 10).toFixed(2)}%)` };
    case "fade-down": return { opacity: p, transform: `translateY(${(-inv * 10).toFixed(2)}%)` };
    case "slide-left": return { opacity: p, transform: `translateX(${(inv * 16).toFixed(2)}%)` };
    case "slide-right": return { opacity: p, transform: `translateX(${(-inv * 16).toFixed(2)}%)` };
    case "scale-in": return { opacity: p, transform: `scale(${(0.9 + p * 0.1).toFixed(3)})` };
    case "pop": {
      const s = p < 0.72 ? 0.82 + (p / 0.72) * 0.23 : 1.05 - ((p - 0.72) / 0.28) * 0.05;
      return { opacity: Math.min(1, p * 1.7), transform: `scale(${s.toFixed(3)})` };
    }
  }
}

function exitState(kind: NonNullable<MotionProps["salida"]>, q: number): { opacity: number; transform: string } {
  // q: 0 = empieza la salida, 1 = fin del clip
  switch (kind) {
    case "none": return { opacity: 1, transform: "none" };
    case "fade": return { opacity: 1 - q, transform: "none" };
    case "fade-up": return { opacity: 1 - q, transform: `translateY(${(-q * 10).toFixed(2)}%)` };
    case "fade-down": return { opacity: 1 - q, transform: `translateY(${(q * 10).toFixed(2)}%)` };
    case "slide-left": return { opacity: 1 - q, transform: `translateX(${(-q * 16).toFixed(2)}%)` };
    case "slide-right": return { opacity: 1 - q, transform: `translateX(${(q * 16).toFixed(2)}%)` };
    case "scale-out": return { opacity: 1 - q, transform: `scale(${(1 - q * 0.1).toFixed(3)})` };
  }
}

/** Estado de motion del wrapper en un frame local del clip. */
export function motionStateAt(
  motion: MotionProps,
  frame: number,
  durationInFrames: number,
  fps: number,
): { opacity: number; transform: string } {
  let opacity = 1;
  const transforms: string[] = [];

  if (motion.entrada && motion.entrada !== "none") {
    const start = Math.round(motion.delayEntrada * fps);
    const dur = Math.max(2, Math.round(motion.duracionEntrada * fps));
    const raw = Math.min(1, Math.max(0, (frame - start) / dur));
    if (raw < 1) {
      const st = entranceState(motion.entrada, easeOutCubic(raw));
      opacity *= st.opacity;
      if (st.transform !== "none") transforms.push(st.transform);
    }
  }

  if (motion.salida && motion.salida !== "none") {
    const dur = Math.max(2, Math.round(motion.duracionSalida * fps));
    const start = durationInFrames - dur;
    const raw = Math.min(1, Math.max(0, (frame - start) / dur));
    if (raw > 0) {
      const st = exitState(motion.salida, easeInCubic(raw));
      opacity *= st.opacity;
      if (st.transform !== "none") transforms.push(st.transform);
    }
  }

  return { opacity, transform: transforms.length ? transforms.join(" ") : "none" };
}

// ─── Capas animadas (elementos internos de un bloque HTML) ───────────────────

/** Curvas con nombre que la IA (o el usuario) puede pedir sin dar números. */
export const LAYER_EASE_PRESETS: Record<string, LayerEase> = {
  // Entra rápido y frena largo: el carácter por defecto de una entrada.
  snap: { bezier: [0.16, 1, 0.3, 1] },
  soft: { bezier: [0.2, 0, 0, 1] },
  emphasized: { bezier: [0.05, 0.7, 0.1, 1] },
  // Para salidas: arranca despacio y se va rápido.
  accelerate: { bezier: [0.3, 0, 0.8, 0.15] },
  spring: { spring: { damping: 20, stiffness: 200 } },
  "spring-soft": { spring: { damping: 200 } },
  "spring-bouncy": { spring: { damping: 12, stiffness: 180 } },
};

type PresetTrack = [prop: LayerNumericProp, from: number, to: number];

/** Entradas con nombre: pistas desde el estado oculto hasta el de reposo. */
export const LAYER_IN_PRESETS: Record<string, { tracks: PresetTrack[]; ease?: string }> = {
  fade: { tracks: [["opacity", 0, 1]] },
  rise: { tracks: [["opacity", 0, 1], ["selfY", 60, 0]] },
  drop: { tracks: [["opacity", 0, 1], ["selfY", -60, 0]] },
  "slide-left": { tracks: [["opacity", 0, 1], ["selfX", 40, 0]] },
  "slide-right": { tracks: [["opacity", 0, 1], ["selfX", -40, 0]] },
  "scale-in": { tracks: [["opacity", 0, 1], ["scale", 0.88, 1]] },
  pop: { tracks: [["opacity", 0, 1], ["scale", 0.6, 1]], ease: "spring" },
  "blur-in": { tracks: [["opacity", 0, 1], ["blur", 24, 0]] },
  // Revelados por máscara: el elemento no se mueve, se descubre.
  "wipe-up": { tracks: [["clipTop", 100, 0]] },
  "wipe-down": { tracks: [["clipBottom", 100, 0]] },
  "wipe-right": { tracks: [["clipRight", 100, 0]] },
  "wipe-left": { tracks: [["clipLeft", 100, 0]] },
  "flip-up": { tracks: [["opacity", 0, 1], ["rotateX", -80, 0]] },
};

/** Salidas con nombre: del reposo al estado oculto. */
export const LAYER_OUT_PRESETS: Record<string, PresetTrack[]> = {
  fade: [["opacity", 1, 0]],
  rise: [["opacity", 1, 0], ["selfY", 0, -40]],
  drop: [["opacity", 1, 0], ["selfY", 0, 40]],
  "slide-left": [["opacity", 1, 0], ["selfX", 0, -40]],
  "slide-right": [["opacity", 1, 0], ["selfX", 0, 40]],
  "scale-out": [["opacity", 1, 0], ["scale", 1, 0.9]],
  "blur-out": [["opacity", 1, 0], ["blur", 0, 24]],
  "wipe-up": [["clipBottom", 0, 100]],
  "wipe-down": [["clipTop", 0, 100]],
  "wipe-left": [["clipRight", 0, 100]],
  "wipe-right": [["clipLeft", 0, 100]],
};

const COLOR_VALUE = /^(#[0-9a-fA-F]{3,8}|(rgb|hsl)a?\([0-9.,%\s/deg-]+\)|[a-zA-Z]{3,20})$/;

function normalizeEase(raw: unknown): LayerEase | undefined {
  if (typeof raw === "string") {
    if (AI_EASINGS.has(raw as KeyframeEasing)) return raw as KeyframeEasing;
    return LAYER_EASE_PRESETS[raw];
  }
  if (!raw || typeof raw !== "object") return undefined;
  const e = raw as { bezier?: unknown; spring?: unknown };
  if (Array.isArray(e.bezier) && e.bezier.length === 4 && e.bezier.every(v => Number.isFinite(Number(v)))) {
    const [x1, y1, x2, y2] = e.bezier.map(Number) as [number, number, number, number];
    // x fuera de 0–1 no es una curva de tiempo válida; y puede pasarse (anticipación/rebote).
    return { bezier: [Math.min(1, Math.max(0, x1)), Math.min(3, Math.max(-2, y1)), Math.min(1, Math.max(0, x2)), Math.min(3, Math.max(-2, y2))] };
  }
  if (e.spring && typeof e.spring === "object") {
    const s = e.spring as Record<string, unknown>;
    const damping = clampNum(s.damping, 1, 300);
    if (damping == null) return undefined;
    const stiffness = clampNum(s.stiffness, 1, 1000);
    const mass = clampNum(s.mass, 0.1, 10);
    return { spring: { damping, ...(stiffness != null ? { stiffness } : {}), ...(mass != null ? { mass } : {}) } };
  }
  return undefined;
}

export type AiLayersContext = {
  durationFrames: number;
  fps: number;
  /** Para tiempos en golpes (`beat`). */
  bpm?: number;
  /** Si se pasa, las capas cuyo target no exista en el HTML se devuelven en `unknownTargets`. */
  html?: string;
  /** Dirección de arte del proyecto: curvas, duración y escalonado por defecto. */
  style?: MotionStyle;
};

/**
 * Convierte las capas que escribe la IA — tiempos en segundos, frames o golpes,
 * presets de entrada/salida con nombre, curvas con nombre — en `MotionLayer[]`
 * con keyframes EXPLÍCITOS por frame. Esa forma es la que se guarda: es lo que
 * el usuario puede seguir editando a mano en el inspector y en el timeline.
 */
export function normalizeAiLayers(raw: unknown, ctx: AiLayersContext): { layers: MotionLayer[]; unknownTargets: string[] } {
  const list = Array.isArray(raw) ? raw : [];
  const known = ctx.html != null ? new Set(layerTargetsInHtml(ctx.html)) : null;
  const unknownTargets: string[] = [];
  const byTarget = new Map<string, MotionLayer>();
  const style = ctx.style ?? MOTION_STYLES[DEFAULT_MOTION_STYLE_ID];
  const max = Math.max(1, Math.round(ctx.durationFrames));
  const beatFrames = (ctx.fps * 60) / (ctx.bpm && ctx.bpm > 0 ? ctx.bpm : 120);
  const toFrame = (p: Record<string, unknown>): number | null => {
    const v = p.frame != null ? Number(p.frame) : p.sec != null ? Number(p.sec) * ctx.fps : p.beat != null ? Number(p.beat) * beatFrames : NaN;
    return Number.isFinite(v) ? Math.round(Math.min(max, Math.max(0, v))) : null;
  };
  const sec = (v: unknown, fallback: number, lo: number, hi: number) => Math.round((clampNum(v, lo, hi) ?? fallback) * ctx.fps);

  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const l = item as Record<string, unknown>;
    const target = typeof l.target === "string" ? l.target.trim() : "";
    if (!target || target.length > 60) continue;
    if (known && !known.has(target)) { unknownTargets.push(target); continue; }

    const split = LAYER_SPLITS.includes(l.split as LayerSplit) && l.split !== "none" ? l.split as LayerSplit : undefined;
    const st = typeof l.stagger === "number" ? { frames: l.stagger } : l.stagger && typeof l.stagger === "object" ? l.stagger as Record<string, unknown> : null;
    // Partida y sin escalonado indicado: el del estilo. Un 0 explícito se respeta.
    const staggerFrames = !split ? 0 : st ? Math.round(clampNum(st.frames, 0, 60) ?? 0) : style.staggerFrames;
    const stagger: LayerStagger | undefined = staggerFrames ? {
      frames: staggerFrames,
      ...(st && STAGGER_ORIGINS.includes(st.from as never) && st.from !== "start" ? { from: st.from as LayerStagger["from"] } : {}),
      ...(st && typeof st.seed === "string" && st.seed ? { seed: st.seed.slice(0, 40) } : {}),
    } : undefined;
    // Con escalonado, la última unidad va `tail` frames por detrás: la salida se
    // adelanta eso para que también ella termine antes de que acabe el clip.
    const units = split && stagger && ctx.html != null ? splitLayerHtml(ctx.html, [{ target, split, tracks: {} }]).unitCounts[target] ?? 0 : 0;
    const tail = units > 1 ? Math.max(...staggerOffsets(units, stagger)) : 0;

    const tracks: MotionLayer["tracks"] = {};
    const merge = (prop: LayerProp, keys: LayerKey[]) => {
      const all = [...(tracks[prop] ?? []), ...keys].sort((a, b) => a.frame - b.frame);
      // Mismo frame dos veces: gana el último escrito.
      tracks[prop] = all.filter((k, i) => i === all.length - 1 || k.frame !== all[i + 1]!.frame).slice(0, MAX_LAYER_KEYS);
    };

    // 1) Entrada con nombre.
    const inPreset = typeof l.preset === "string" ? LAYER_IN_PRESETS[l.preset] : undefined;
    if (inPreset) {
      const start = Math.min(max - 2, sec(l.at, 0, 0, 3600));
      const end = Math.min(max, start + Math.max(2, sec(l.duration, style.enterSec, 0.05, 10)));
      const ease = normalizeEase(l.ease) ?? (inPreset.ease === "spring" ? style.emphasis : style.ease);
      for (const [prop, from, to] of inPreset.tracks) merge(prop, [{ frame: Math.max(0, start), value: from, ease }, { frame: end, value: to }]);
    }
    // 2) Salida con nombre: por defecto termina con el clip y dura menos que la entrada.
    const out = l.out && typeof l.out === "object" ? l.out as Record<string, unknown> : typeof l.out === "string" ? { preset: l.out } : null;
    const outPreset = out && typeof out.preset === "string" ? LAYER_OUT_PRESETS[out.preset] : undefined;
    if (out && outPreset) {
      const length = Math.max(2, sec(out.duration, style.enterSec * style.exitRatio, 0.05, 10));
      const end = out.at != null ? Math.min(max, sec(out.at, 0, 0, 3600) + length) : Math.max(length, max - tail);
      const ease = normalizeEase(out.ease) ?? style.outEase;
      for (const [prop, from, to] of outPreset) merge(prop, [{ frame: Math.max(0, end - length), value: from, ease }, { frame: end, value: to }]);
    }
    // 3) Pistas explícitas: sustituyen a la del preset en esa propiedad.
    if (l.tracks && typeof l.tracks === "object" && !Array.isArray(l.tracks)) {
      for (const prop of LAYER_PROPS) {
        const points = (l.tracks as Record<string, unknown>)[prop];
        if (!Array.isArray(points)) continue;
        const range = (LAYER_NUMERIC_PROPS as Record<string, { min: number; max: number } | undefined>)[prop];
        const keys = points.flatMap((point): LayerKey[] => {
          if (!point || typeof point !== "object") return [];
          const p = point as Record<string, unknown>;
          const frame = toFrame(p);
          const value = range
            ? clampNum(p.value, range.min, range.max)
            : typeof p.value === "string" && COLOR_VALUE.test(p.value.trim()) ? p.value.trim() : undefined;
          if (frame == null || value == null) return [];
          const ease = normalizeEase(p.ease ?? p.easing);
          return [{ frame, value, ...(ease ? { ease } : {}) }];
        });
        if (keys.length) { delete tracks[prop]; merge(prop, keys); }
      }
    }
    if (!Object.keys(tracks).length) continue;

    const perspective = clampNum(l.perspective, 20, 1000);
    const origin = typeof l.origin === "string" && /^[a-z0-9%.\s-]{1,40}$/i.test(l.origin.trim()) ? l.origin.trim() : undefined;

    byTarget.set(target, {
      target,
      ...(typeof l.name === "string" && l.name.trim() ? { name: l.name.trim().slice(0, 60) } : {}),
      ...(split ? { split } : {}),
      ...(stagger ? { stagger } : {}),
      tracks,
      ...(origin ? { origin } : {}),
      ...(perspective != null ? { perspective } : {}),
      ...(l.hidden === true ? { hidden: true } : {}),
    });
  }
  return { layers: [...byTarget.values()].slice(0, MAX_LAYERS), unknownTargets };
}

/**
 * Lleva las capas que la IA escribe junto a un bloque (o dentro de sus props) a
 * `props.layers` ya normalizado. Para los flujos que generan clips enteros:
 * aquí no se rechaza nada, lo que no encaja con el HTML simplemente se descarta.
 */
export function withAiLayers(props: Record<string, unknown>, rawLayers: unknown, durationFrames: number, fps: number, style?: MotionStyle): Record<string, unknown> {
  const raw = rawLayers ?? props.layers;
  if (raw == null) return props;
  const rest = { ...props };
  delete rest.layers;
  const html = typeof props.html === "string" ? props.html : "";
  const { layers } = html.trim() ? normalizeAiLayers(raw, { durationFrames, fps, html, style }) : { layers: [] };
  return layers.length ? { ...rest, layers } : rest;
}
