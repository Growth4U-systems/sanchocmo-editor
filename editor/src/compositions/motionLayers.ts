/**
 * Capas animadas de un bloque HTML — el motor que permite animar los elementos
 * INTERNOS de un diseño (no solo su caja) con curvas bezier, muelles, entrada
 * escalonada y texto partido por palabra o letra.
 *
 * Una capa apunta a los elementos con `data-layer="<target>"` del HTML del clip
 * y lleva pistas de keyframes por propiedad. Todo se resuelve por frame y se
 * emite como CSS (sin `animation`/`@keyframes`, que el render no sincroniza),
 * así que lo que escribe la IA y lo que edita el usuario es el mismo dato.
 */
import { Easing, interpolateColors, random, spring } from "remotion";
import type { KeyframeEasing } from "./keyframeResolve";
import { readZooms, shiftZooms } from "./videoZoom";

export type LayerEase =
  | KeyframeEasing
  | { bezier: [number, number, number, number] }
  | { spring: { damping: number; stiffness?: number; mass?: number } };

/** `ease` gobierna el tramo que EMPIEZA en este keyframe (igual que los keyframes de caja). */
export type LayerKey = { frame: number; value: number | string; ease?: LayerEase };

/** Propiedades numéricas animables, con su rango y valor de reposo. */
export const LAYER_NUMERIC_PROPS = {
  opacity: { min: 0, max: 1, rest: 1 },
  /** Desplazamiento en % del ancho/alto del BLOQUE. */
  x: { min: -200, max: 200, rest: 0 },
  y: { min: -200, max: 200, rest: 0 },
  /** Desplazamiento en % del tamaño del PROPIO elemento (100 = su ancho/alto). */
  selfX: { min: -400, max: 400, rest: 0 },
  selfY: { min: -400, max: 400, rest: 0 },
  scale: { min: 0, max: 10, rest: 1 },
  scaleX: { min: 0, max: 10, rest: 1 },
  scaleY: { min: 0, max: 10, rest: 1 },
  rotate: { min: -1080, max: 1080, rest: 0 },
  rotateX: { min: -360, max: 360, rest: 0 },
  rotateY: { min: -360, max: 360, rest: 0 },
  /** 10 ≈ 1 % del ancho del bloque: se ve igual en cualquier resolución. */
  blur: { min: 0, max: 100, rest: 0 },
  /** Recorte desde cada borde, en % del propio elemento (100 = oculto del todo). */
  clipTop: { min: 0, max: 100, rest: 0 },
  clipRight: { min: 0, max: 100, rest: 0 },
  clipBottom: { min: 0, max: 100, rest: 0 },
  clipLeft: { min: 0, max: 100, rest: 0 },
} as const;

export const LAYER_COLOR_PROPS = ["color", "background"] as const;

export type LayerNumericProp = keyof typeof LAYER_NUMERIC_PROPS;
export type LayerColorProp = (typeof LAYER_COLOR_PROPS)[number];
export type LayerProp = LayerNumericProp | LayerColorProp;

export const LAYER_PROPS = [...Object.keys(LAYER_NUMERIC_PROPS), ...LAYER_COLOR_PROPS] as LayerProp[];

export const LAYER_SPLITS = ["none", "children", "word", "letter"] as const;
export type LayerSplit = (typeof LAYER_SPLITS)[number];

export const STAGGER_ORIGINS = ["start", "end", "center", "random"] as const;
export type LayerStagger = { frames: number; from?: (typeof STAGGER_ORIGINS)[number]; seed?: string };

export type MotionLayer = {
  /** Valor de `data-layer` en el HTML. Una capa por target. */
  target: string;
  name?: string;
  /** Anima cada hijo, palabra o letra por separado en vez del elemento entero. */
  split?: LayerSplit;
  /** Retraso entre unidades consecutivas cuando hay `split`. */
  stagger?: LayerStagger;
  tracks: Partial<Record<LayerProp, LayerKey[]>>;
  /** `transform-origin` (p. ej. "50% 100%"). */
  origin?: string;
  /** Distancia de perspectiva para rotateX/rotateY, en % del ancho del bloque. */
  perspective?: number;
  /** La capa se conserva pero no anima (para comparar con/sin). */
  hidden?: boolean;
};

export const MAX_LAYERS = 24;
export const MAX_SPLIT_UNITS = 120;
export const MAX_LAYER_KEYS = 12;

// ─── Interpolación ───────────────────────────────────────────────────────────

const NAMED_EASE: Record<KeyframeEasing, (t: number) => number> = {
  linear: t => t,
  hold: () => 0,
  "ease-in": t => t * t * t,
  "ease-out": t => 1 - Math.pow(1 - t, 3),
  "ease-in-out": t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
};

/** Progreso (puede pasarse de 0–1 con muelles o bezier con rebote) del tramo a→b. */
export function segmentProgress(ease: LayerEase | undefined, frame: number, from: number, to: number, fps: number): number {
  const span = to - from;
  if (span <= 0) return 1;
  if (ease && typeof ease === "object" && "spring" in ease) {
    const { damping, stiffness = 100, mass = 1 } = ease.spring;
    // El muelle se estira al tramo: mover el keyframe final cambia cuánto tarda en asentarse.
    return spring({ frame: frame - from, fps, config: { damping, stiffness, mass }, durationInFrames: span });
  }
  const t = (frame - from) / span;
  if (ease && typeof ease === "object") return Easing.bezier(...ease.bezier)(t);
  return NAMED_EASE[ease ?? "linear"](t);
}

/** Valor de una pista en un frame local del clip. Antes del primer keyframe y tras el último, se mantiene. */
export function layerValueAt(keys: LayerKey[], frame: number, fps: number): number | string | undefined {
  if (!keys.length) return undefined;
  const sorted = keys.length > 1 && keys.some((k, i) => i > 0 && k.frame < keys[i - 1]!.frame)
    ? [...keys].sort((a, b) => a.frame - b.frame)
    : keys;
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  if (frame <= first.frame) return first.value;
  if (frame >= last.frame) return last.value;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i]!;
    const b = sorted[i + 1]!;
    if (frame < a.frame || frame > b.frame) continue;
    if (a.ease === "hold") return a.value;
    const p = segmentProgress(a.ease, frame, a.frame, b.frame, fps);
    if (typeof a.value === "number" && typeof b.value === "number") return a.value + p * (b.value - a.value);
    try {
      return interpolateColors(Math.min(1, Math.max(0, p)), [0, 1], [String(a.value), String(b.value)]);
    } catch {
      return p < 1 ? a.value : b.value;
    }
  }
  return last.value;
}

// ─── Escalonado ──────────────────────────────────────────────────────────────

/** Retraso en frames de cada unidad de una capa partida. */
export function staggerOffsets(count: number, stagger: LayerStagger | undefined): number[] {
  const frames = stagger?.frames ?? 0;
  const index = Array.from({ length: count }, (_, i) => i);
  if (!frames || count < 2) return index.map(() => 0);
  switch (stagger?.from ?? "start") {
    case "end": return index.map(i => (count - 1 - i) * frames);
    case "center": {
      const mid = (count - 1) / 2;
      return index.map(i => Math.round(Math.abs(i - mid)) * frames);
    }
    case "random": {
      // Orden barajado con semilla: el mismo en preview, export y entre renders.
      const order = [...index].sort((a, b) => random(`${stagger?.seed ?? "layer"}-${a}`) - random(`${stagger?.seed ?? "layer"}-${b}`));
      const rank = new Map(order.map((unit, position) => [unit, position]));
      return index.map(i => rank.get(i)! * frames);
    }
    default: return index.map(i => i * frames);
  }
}

// ─── CSS por frame ───────────────────────────────────────────────────────────

const n = (v: number, digits = 3): string => String(Number(v.toFixed(digits)));

/** Compone rotateX·rotateY·rotateZ en un eje y un ángulo, para usar la propiedad `rotate` sin tocar `transform`. */
function axisAngle(xDeg: number, yDeg: number, zDeg: number): string {
  if (!xDeg && !yDeg) return `${n(zDeg, 2)}deg`;
  const half = (deg: number) => (deg * Math.PI) / 360;
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(half(xDeg)), Math.cos(half(xDeg)), Math.sin(half(yDeg)), Math.cos(half(yDeg)), Math.sin(half(zDeg)), Math.cos(half(zDeg))];
  // q = qx · qy · qz
  const w = cx * cy * cz - sx * sy * sz;
  const x = sx * cy * cz + cx * sy * sz;
  const y = cx * sy * cz - sx * cy * sz;
  const z = cx * cy * sz + sx * sy * cz;
  const s = Math.sqrt(Math.max(0, 1 - w * w));
  if (s < 1e-6) return "0deg";
  return `${n(x / s, 4)} ${n(y / s, 4)} ${n(z / s, 4)} ${n((2 * Math.acos(Math.min(1, Math.max(-1, w))) * 180) / Math.PI, 2)}deg`;
}

function declarations(layer: MotionLayer, frame: number, fps: number): string {
  const at = (prop: LayerProp) => {
    const keys = layer.tracks[prop];
    return keys?.length ? layerValueAt(keys, frame, fps) : undefined;
  };
  const num = (prop: LayerNumericProp): number | undefined => {
    const v = at(prop);
    return typeof v === "number" && Number.isFinite(v) ? v : undefined;
  };
  const has = (...props: LayerProp[]) => props.some(p => layer.tracks[p]?.length);
  const out: string[] = [];
  const important = (prop: string, value: string) => out.push(`${prop}:${value}!important`);

  const opacity = num("opacity");
  if (opacity != null) important("opacity", n(Math.min(1, Math.max(0, opacity))));

  if (has("x", "y", "selfX", "selfY")) {
    const axis = (block: number | undefined, self: number | undefined, unit: string) =>
      `calc(${n(block ?? 0)}${unit} + ${n(self ?? 0)}%)`;
    important("translate", `${axis(num("x"), num("selfX"), "cqw")} ${axis(num("y"), num("selfY"), "cqh")}`);
  }
  if (has("scale", "scaleX", "scaleY")) {
    const s = num("scale") ?? 1;
    important("scale", `${n(Math.max(0, s * (num("scaleX") ?? 1)))} ${n(Math.max(0, s * (num("scaleY") ?? 1)))}`);
  }
  if (has("rotate", "rotateX", "rotateY")) {
    important("rotate", axisAngle(num("rotateX") ?? 0, num("rotateY") ?? 0, num("rotate") ?? 0));
  }
  const blur = num("blur");
  if (blur != null) important("filter", blur > 0.01 ? `blur(calc(${n(blur)} * 0.1cqw))` : "none");
  if (has("clipTop", "clipRight", "clipBottom", "clipLeft")) {
    const side = (prop: LayerNumericProp) => `${n(Math.min(100, Math.max(0, num(prop) ?? 0)), 2)}%`;
    important("clip-path", `inset(${side("clipTop")} ${side("clipRight")} ${side("clipBottom")} ${side("clipLeft")})`);
  }
  const color = at("color");
  if (typeof color === "string") important("color", color);
  const background = at("background");
  if (typeof background === "string") important("background-color", background);

  if (out.length) {
    if (layer.origin) out.push(`transform-origin:${layer.origin}`);
    out.push("will-change:transform,opacity");
  }
  return out.join(";");
}

const attr = (value: string) => value.replace(/["\\]/g, "\\$&");

/**
 * CSS de todas las capas en un frame local del clip. `unitCounts` es el número de
 * unidades de cada capa partida (lo da `splitLayerHtml`).
 */
export function layersCss(layers: MotionLayer[], frame: number, fps: number, scopeId: string, unitCounts: Record<string, number> = {}): string {
  const scope = `[data-clip-scope="${attr(scopeId)}"]`;
  const rules: string[] = [];
  for (const layer of layers.slice(0, MAX_LAYERS)) {
    if (layer.hidden) continue;
    const target = `${scope} [data-layer="${attr(layer.target)}"]`;
    if (layer.tracks.rotateX?.length || layer.tracks.rotateY?.length) {
      rules.push(`${scope} :has(> [data-layer="${attr(layer.target)}"]){perspective:calc(${n(layer.perspective ?? 100)} * 1cqw)}`);
    }
    const split = layer.split && layer.split !== "none";
    if (!split) {
      const css = declarations(layer, frame, fps);
      if (css) rules.push(`${target}{${css}}`);
      continue;
    }
    const count = Math.min(unitCounts[layer.target] ?? 0, MAX_SPLIT_UNITS);
    const offsets = staggerOffsets(count, layer.stagger);
    // Las unidades con el mismo retraso comparten estado: una sola regla para todas.
    const byOffset = new Map<number, number[]>();
    offsets.forEach((offset, unit) => byOffset.set(offset, [...(byOffset.get(offset) ?? []), unit]));
    for (const [offset, units] of byOffset) {
      const css = declarations(layer, frame - offset, fps);
      if (css) rules.push(`${units.map(u => `${target} [data-u="${u}"]`).join(",")}{${css}}`);
    }
  }
  return rules.join("\n");
}

// ─── Partir el HTML en unidades ──────────────────────────────────────────────

const VOID_TAGS = new Set(["br", "img", "hr", "input", "wbr", "source", "path", "circle", "rect", "line", "polyline", "polygon", "stop"]);
const UNIT_STYLE = 'style="display:inline-block"';
const WORD_STYLE = 'style="display:inline-block;white-space:nowrap"';

/**
 * Marca con `data-u="<índice>"` las unidades animables de cada capa partida:
 * los hijos directos (`children`) o cada palabra/letra de su texto, envuelta en
 * un `<span>`. Recibe HTML ya saneado (bien formado) y es puro: mismo resultado
 * en el editor, en el render y en los tests.
 */
export function splitLayerHtml(html: string, layers: MotionLayer[]): { html: string; unitCounts: Record<string, number> } {
  const splits = new Map(layers.filter(l => l.split && l.split !== "none").map(l => [l.target, l.split!]));
  const unitCounts: Record<string, number> = {};
  if (!splits.size) return { html, unitCounts };

  let out = "";
  // Pila de etiquetas abiertas; `layer` marca el elemento raíz de una capa partida.
  const stack: { tag: string; layer?: string }[] = [];
  const active = (): { target: string; split: LayerSplit; depth: number } | null => {
    for (let i = stack.length - 1; i >= 0; i--) {
      const target = stack[i]!.layer;
      if (target) return { target, split: splits.get(target)!, depth: stack.length - 1 - i };
    }
    return null;
  };
  const nextUnit = (target: string): number | null => {
    const index = unitCounts[target] ?? 0;
    if (index >= MAX_SPLIT_UNITS) return null;
    unitCounts[target] = index + 1;
    return index;
  };
  const splitText = (text: string, target: string, split: LayerSplit): string =>
    text.replace(/[^\s]+/g, word => {
      if (split === "word") {
        const u = nextUnit(target);
        return u == null ? word : `<span data-u="${u}" ${UNIT_STYLE}>${word}</span>`;
      }
      // Una entidad (&amp;) es una sola letra.
      const letters = word.match(/&[a-zA-Z#0-9]+;|[\s\S]/gu) ?? [];
      const spans = letters.map(letter => {
        const u = nextUnit(target);
        return u == null ? letter : `<span data-u="${u}" ${UNIT_STYLE}>${letter}</span>`;
      });
      return `<span ${WORD_STYLE}>${spans.join("")}</span>`;
    });

  const token = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|[^<]+|</g;
  for (const match of html.matchAll(token)) {
    const [raw, tagName, attrs = ""] = match;
    if (!tagName) {
      const ctx = raw.startsWith("<") ? null : active();
      out += ctx && (ctx.split === "word" || ctx.split === "letter") ? splitText(raw, ctx.target, ctx.split) : raw;
      continue;
    }
    const tag = tagName.toLowerCase();
    if (raw.startsWith("</")) {
      const open = stack.map(s => s.tag).lastIndexOf(tag);
      if (open >= 0) stack.length = open;
      out += raw;
      continue;
    }
    const ctx = active();
    const selfClosing = VOID_TAGS.has(tag) || attrs.trimEnd().endsWith("/");
    let tagOut = raw;
    if (ctx?.split === "children" && ctx.depth === 0) {
      const u = nextUnit(ctx.target);
      if (u != null) tagOut = `<${tagName} data-u="${u}"${attrs}>`;
    }
    out += tagOut;
    if (selfClosing) continue;
    const layer = /\bdata-layer\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(attrs);
    const target = layer?.[1] ?? layer?.[2];
    // Una capa partida dentro de otra no se vuelve a partir: manda la exterior.
    stack.push({ tag, layer: !ctx && target && splits.has(target) ? target : undefined });
  }
  return { html: out, unitCounts };
}

/** Targets (`data-layer`) presentes en un HTML. */
export function layerTargetsInHtml(html: string): string[] {
  return [...new Set([...html.matchAll(/\bdata-layer\s*=\s*(?:"([^"]+)"|'([^']+)')/g)].map(m => m[1] ?? m[2]!))];
}

/** Desplaza todos los keyframes (al partir o recortar un clip por la izquierda). */
export function shiftLayers(layers: MotionLayer[] | undefined, deltaFrames: number): MotionLayer[] | undefined {
  if (!layers?.length || deltaFrames === 0) return layers;
  return layers.map(layer => ({
    ...layer,
    tracks: Object.fromEntries(Object.entries(layer.tracks).map(([prop, keys]) => [prop, keys!.map(k => ({ ...k, frame: k.frame + deltaFrames }))])),
  }));
}

/**
 * `props` con lo que va anclado al tiempo del clip (capas animadas y zooms de
 * vídeo) desplazado. Misma referencia si no hay nada que mover.
 */
export function shiftLayersInProps(props: Record<string, unknown>, deltaFrames: number, durationFrames?: number): Record<string, unknown> {
  // Sin desplazamiento pero con duración nueva (el trozo izquierdo de un corte):
  // aún hay que soltar los zooms que ya no caben.
  if (deltaFrames === 0 && durationFrames == null) return props;
  const layers = readLayers(props.layers);
  const zooms = readZooms(props.zooms);
  if (!zooms.length && (!layers.length || deltaFrames === 0)) return props;
  return {
    ...props,
    ...(layers.length && deltaFrames !== 0 ? { layers: shiftLayers(layers, deltaFrames) } : {}),
    ...(zooms.length ? { zooms: shiftZooms(zooms, deltaFrames, durationFrames) } : {}),
  };
}

/** Lee `props.layers` de un clip descartando lo que no tenga forma de capa. */
export function readLayers(raw: unknown): MotionLayer[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((l): l is MotionLayer =>
    Boolean(l) && typeof l === "object" && typeof (l as MotionLayer).target === "string"
    && Boolean((l as MotionLayer).tracks) && typeof (l as MotionLayer).tracks === "object");
}
