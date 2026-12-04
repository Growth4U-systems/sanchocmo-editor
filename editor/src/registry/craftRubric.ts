/**
 * Rúbrica de oficio — comprobaciones deterministas (sin IA, sin tokens) de lo
 * que distingue un montaje hecho con criterio de uno de plantilla: ritmo que
 * varía, entradas que no se repiten, salidas más cortas que las entradas,
 * curvas con carácter, texto que no se pisa ni cae fuera de la zona segura.
 *
 * Son avisos, no errores: orientan a la IA y al usuario, no bloquean nada. Los
 * umbrales son valores de partida (`CRAFT_DEFAULTS`) y se pueden pasar otros.
 */
import type { Clip } from "../compositions/DynamicSequence";
import { readLayers, type LayerKey, type MotionLayer } from "../compositions/motionLayers";
import { resolveMotionProps } from "./aiMotion";
import { readZooms } from "../compositions/videoZoom";
import { supportsTransform } from "./index";
import type { QualityIssue } from "./qualityChecks";

export type CraftIssue = QualityIssue & { rule: string };
export type CraftContext = { width: number; height: number; fps?: number };

export const CRAFT_DEFAULTS = {
  /** Planos de vídeo: por debajo de esta variación (desviación / media) el ritmo se percibe mecánico. */
  minShotVariation: 0.2,
  minShotsForRhythm: 4,
  /** Dos duraciones se consideran "la misma" si difieren en estos frames o menos. */
  sameDurationFrames: 3,
  /** Parte de los cortes que puede llevar transición antes de avisar. */
  maxTransitionShare: 0.34,
  minCutsForTransitions: 3,
  /** Una misma entrada no debería cubrir más de esta parte de los gráficos. */
  maxEntranceShare: 0.4,
  minGraphicsForShare: 5,
  /** Entradas idénticas seguidas a partir de las cuales se avisa. */
  maxEntranceRun: 3,
  /** Escalonado: más de esto entre unidades (con muchas unidades) se hace lento. */
  maxStaggerFrames: 6,
  manyUnits: 6,
  /** Un muelle por debajo de esta amortiguación rebota de forma visible. */
  bouncyDamping: 10,
  /** Segundos sin que empiece nada nuevo en pantalla. */
  maxSecondsWithoutChange: 12,
  /** Zona segura en vertical (interfaz de Reels/Shorts/TikTok), en % del lienzo. */
  safeTop: 6.25,
  safeBottom: 15.6,
  safeRight: 4.4,
  maxCaptionWords: 8,
  /** Parte de la caja más pequeña que debe quedar tapada para considerar que dos textos se pisan. */
  overlapShare: 0.3,
  /** Música por encima de este volumen compite con la voz. */
  maxMusicVolumeUnderVoice: 0.5,
  /** Máximo de avisos de una misma regla (el resto se resume). */
  maxPerRule: 4,
};
export type CraftThresholds = typeof CRAFT_DEFAULTS;

const CAPTION_TYPES = new Set(["lowerthird", "overlay", "wordcaptions"]);
/** Gráficos sin texto que leer: no cuentan para solapes de texto. */
const NON_TEXT_TYPES = new Set(["colorbg", "shape", "imageoverlay", "watermark", "sticker", "transition", "audio", "video"]);

const end = (c: Clip) => c.startFrame + c.durationFrames;
const byStart = (a: Clip, b: Clip) => a.startFrame - b.startFrame || a.track - b.track;
const isGraphic = (c: Clip) => c.track >= 2 && !["audio", "video", "transition"].includes(c.type) && typeof c.props._captionOfClipId !== "string";
const hasHtml = (c: Clip) => typeof c.props.html === "string" && c.props.html.trim().length > 0;

/** Tramos (de un keyframe al siguiente) en los que el valor cambia de verdad. */
function movingSegments(keys: LayerKey[]): { from: LayerKey; to: LayerKey }[] {
  const sorted = [...keys].sort((a, b) => a.frame - b.frame);
  return sorted.slice(0, -1).map((from, i) => ({ from, to: sorted[i + 1]! })).filter(s => s.from.value !== s.to.value);
}

/** Cómo entra un gráfico, reducido a una etiqueta comparable; null si no lo declara. */
function entranceSignature(clip: Clip, layers: MotionLayer[]): string | null {
  if (layers.length) {
    const first = layers[0]!;
    const props = Object.entries(first.tracks).filter(([, keys]) => movingSegments(keys ?? []).length).map(([prop]) => prop).sort();
    return props.length ? `capas: ${props.join("+")}${first.split ? ` por ${first.split}` : ""}` : null;
  }
  if (typeof clip.props.motion === "string" && clip.props.motion) return `preset «${clip.props.motion}»`;
  if (typeof clip.props.entrada === "string" && clip.props.entrada && clip.props.entrada !== "none") return `entrada «${clip.props.entrada}»`;
  if (hasHtml(clip) && typeof clip.props.animacion === "string" && clip.props.animacion !== "none") return `entrada «${clip.props.animacion}»`;
  return null;
}

/** ¿Algún tramo final lleva la capa a un estado oculto? */
function layerHasExit(layer: MotionLayer, durationFrames: number): boolean {
  return Object.entries(layer.tracks).some(([prop, keys]) => {
    const moving = movingSegments(keys ?? []);
    const last = moving[moving.length - 1];
    if (!last || last.to.frame < durationFrames * 0.5) return false;
    if (prop === "opacity" || prop === "scale") return Number(last.to.value) < Number(last.from.value);
    if (prop.startsWith("clip")) return Number(last.to.value) > Number(last.from.value);
    return true;
  });
}

export function inspectCraft(clips: Clip[], ctx: CraftContext, thresholds: Partial<CraftThresholds> = {}): CraftIssue[] {
  const t = { ...CRAFT_DEFAULTS, ...thresholds };
  const fps = ctx.fps ?? 30;
  const found: CraftIssue[] = [];
  const add = (rule: string, clipId: string, message: string) => found.push({ rule, clipId, level: "warning", message });
  const sec = (frames: number) => `${(frames / fps).toFixed(1)} s`;
  const valid = clips.filter(c => c && typeof c.id === "string" && c.props && typeof c.props === "object"
    && Number.isFinite(c.startFrame) && Number.isFinite(c.durationFrames));
  const sceneEnd = Math.max(0, ...valid.map(end));

  // ── Ritmo de los planos ───────────────────────────────────────────────────
  const shots = valid.filter(c => c.type === "video" && c.track === 0).sort(byStart);
  if (shots.length >= t.minShotsForRhythm) {
    const lengths = shots.map(c => c.durationFrames);
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const deviation = Math.sqrt(lengths.reduce((a, b) => a + (b - mean) ** 2, 0) / lengths.length);
    if (mean > 0 && deviation / mean < t.minShotVariation) {
      add("ritmo-uniforme", "escena", `Los ${shots.length} planos duran casi lo mismo (~${sec(mean)}): el ritmo se percibe mecánico. Alarga los que respiran y acorta los de transición.`);
    }
    for (let i = 2; i < shots.length; i++) {
      const [a, b, c] = [shots[i - 2]!, shots[i - 1]!, shots[i]!];
      if (Math.abs(a.durationFrames - b.durationFrames) <= t.sameDurationFrames && Math.abs(b.durationFrames - c.durationFrames) <= t.sameDurationFrames) {
        add("planos-iguales", c.id, `Tres planos seguidos de la misma duración (${sec(c.durationFrames)}).`);
      }
    }
  }

  // Transiciones: el corte seco es lo normal; si casi todos los cortes llevan una, parece plantilla.
  const transitions = valid.filter(c => c.type === "transition").length;
  const cuts = Math.max(0, shots.length - 1);
  if (cuts >= t.minCutsForTransitions && transitions / cuts > t.maxTransitionShare) {
    add("muchas-transiciones", "escena", `${transitions} de ${cuts} cortes llevan transición. Resérvalas para los cambios de sección; el resto, por corte.`);
  }

  // ── Entradas ──────────────────────────────────────────────────────────────
  const graphics = valid.filter(isGraphic).sort(byStart);
  const layersOf = new Map(graphics.map(c => [c.id, readLayers(c.props.layers).filter(l => !l.hidden)]));
  const signed = graphics.map(c => ({ clip: c, signature: entranceSignature(c, layersOf.get(c.id)!) })).filter(s => s.signature);
  if (signed.length >= t.minGraphicsForShare) {
    const counts = new Map<string, number>();
    for (const s of signed) counts.set(s.signature!, (counts.get(s.signature!) ?? 0) + 1);
    for (const [signature, count] of counts) {
      if (count / signed.length > t.maxEntranceShare) {
        add("entrada-dominante", "escena", `${count} de ${signed.length} gráficos entran igual (${signature}). Varía la entrada según lo que sea cada uno.`);
      }
    }
  }
  let run = 1;
  for (let i = 1; i < signed.length; i++) {
    run = signed[i]!.signature === signed[i - 1]!.signature ? run + 1 : 1;
    if (run === t.maxEntranceRun) add("entrada-repetida", signed[i]!.clip.id, `${run} gráficos seguidos con la misma entrada (${signed[i]!.signature}).`);
  }

  for (const clip of graphics) {
    const layers = layersOf.get(clip.id)!;
    const wrapper = resolveMotionProps(clip.props);

    // ── Salida más corta que la entrada ─────────────────────────────────────
    if (wrapper?.entrada && wrapper.salida && wrapper.entrada !== "none" && wrapper.salida !== "none" && wrapper.duracionSalida > wrapper.duracionEntrada + 0.01) {
      add("salida-larga", clip.id, `La salida (${wrapper.duracionSalida} s) dura más que la entrada (${wrapper.duracionEntrada} s). Lo que se va debe irse rápido.`);
    } else if (layers.some(l => Object.values(l.tracks).some(keys => {
      const moving = movingSegments(keys ?? []);
      if (moving.length < 2) return false;
      const [first, last] = [moving[0]!, moving[moving.length - 1]!];
      return last.to.frame - last.from.frame > first.to.frame - first.from.frame;
    }))) {
      add("salida-larga", clip.id, "Hay capas cuya salida dura más que su entrada. Lo que se va debe irse rápido.");
    }

    if (!layers.length) continue;

    // ── Desaparece de golpe ─────────────────────────────────────────────────
    const hasExit = (wrapper?.salida && wrapper.salida !== "none") || layers.some(l => layerHasExit(l, clip.durationFrames));
    if (!hasExit && end(clip) < sceneEnd - fps / 2) {
      add("sin-salida", clip.id, "Termina antes que la escena y ninguna capa tiene salida: desaparece de golpe.");
    }

    // ── Escalonado ──────────────────────────────────────────────────────────
    for (const layer of layers) {
      if (!layer.split || layer.split === "none") continue;
      const frames = layer.stagger?.frames ?? 0;
      if (frames === 0) add("sin-escalonado", clip.id, `La capa «${layer.target}» está partida por ${layer.split} pero todas las unidades entran a la vez. Un escalonado de 2–4 frames guía la lectura.`);
      else if (frames > t.maxStaggerFrames && layer.split !== "children") add("escalonado-lento", clip.id, `La capa «${layer.target}» escalona ${frames} frames entre unidades: con texto largo tarda demasiado en leerse.`);
    }

    // ── Curvas ──────────────────────────────────────────────────────────────
    const linear = layers.filter(l => Object.entries(l.tracks).some(([prop, keys]) =>
      prop !== "color" && prop !== "background" && movingSegments(keys ?? []).some(s => !s.from.ease || s.from.ease === "linear")));
    if (linear.length) add("curva-lineal", clip.id, `Movimiento lineal en ${linear.map(l => `«${l.target}»`).join(", ")}: sin aceleración ni frenada se ve artificial. Usa una curva (rápida y frena, suave, muelle).`);
    const bouncy = layers.filter(l => Object.values(l.tracks).some(keys => (keys ?? []).some(k =>
      typeof k.ease === "object" && "spring" in k.ease && k.ease.spring.damping < t.bouncyDamping)));
    if (bouncy.length > 1) add("rebote", clip.id, `${bouncy.length} capas con muelle de rebote en el mismo gráfico. El rebote funciona como acento en un elemento, no en todos.`);
  }

  // Keyframes de caja (posición/tamaño) sin curva.
  for (const clip of valid) {
    const linearBox = Object.entries(clip.animations ?? {}).some(([path, channel]) =>
      path !== "transform.opacity" && (channel?.keyframes ?? []).slice(0, -1).some((k, i) =>
        (!k.easing || k.easing === "linear") && k.value !== channel!.keyframes[i + 1]!.value));
    if (linearBox) add("curva-lineal", clip.id, "La caja se mueve con interpolación lineal. Elige una curva en el keyframe (frenada para entradas, arranque para salidas).");
  }

  // ── Subtítulos: zona segura y longitud ────────────────────────────────────
  const captions = valid.filter(c => CAPTION_TYPES.has(c.type) || typeof c.props._captionOfClipId === "string");
  if (ctx.height > ctx.width) {
    for (const clip of captions) {
      const box = clip.transform;
      if (!box) continue;
      const out = [
        box.y - box.h / 2 < t.safeTop && "arriba",
        box.y + box.h / 2 > 100 - t.safeBottom && "abajo",
        box.x + box.w / 2 > 100 - t.safeRight && "a la derecha",
      ].filter(Boolean);
      if (out.length) add("zona-segura", clip.id, `En vertical, este texto queda ${out.join(" y ")} bajo la interfaz de la red social. Súbelo a la franja central-baja.`);
    }
  }
  const long = captions.filter(c => String(c.props.nombre ?? c.props.texto ?? c.props.titulo ?? "").trim().split(/\s+/).filter(Boolean).length > t.maxCaptionWords);
  if (long.length) add("caption-larga", "escena", `${long.length} subtítulo(s) con más de ${t.maxCaptionWords} palabras a la vez. En formato corto se leen mejor en grupos de 2–4.`);

  // ── Textos que se pisan ───────────────────────────────────────────────────
  const texts = graphics.filter(c => !NON_TEXT_TYPES.has(c.type) && supportsTransform(c.type) && c.transform && !(c.transform.w >= 95 && c.transform.h >= 95));
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const [a, b] = [texts[i]!, texts[j]!];
      if (Math.min(end(a), end(b)) - Math.max(a.startFrame, b.startFrame) < fps / 2) continue;
      const [ta, tb] = [a.transform!, b.transform!];
      const w = Math.min(ta.x + ta.w / 2, tb.x + tb.w / 2) - Math.max(ta.x - ta.w / 2, tb.x - tb.w / 2);
      const h = Math.min(ta.y + ta.h / 2, tb.y + tb.h / 2) - Math.max(ta.y - ta.h / 2, tb.y - tb.h / 2);
      if (w > 0 && h > 0 && (w * h) / Math.min(ta.w * ta.h, tb.w * tb.h) >= t.overlapShare) {
        add("solape-texto", b.id, `Se superpone con «${a.id}» en pantalla a la vez (desde ${sec(Math.max(a.startFrame, b.startFrame))}).`);
      }
    }
  }

  // ── Tramos sin novedad ────────────────────────────────────────────────────
  // Un punch-in sobre el vídeo también es una novedad, aunque no empiece ningún clip.
  const zoomStarts = valid.flatMap(c => readZooms(c.props.zooms).map(z => c.startFrame + z.start));
  const visualStarts = [...new Set([...valid.filter(c => c.type !== "audio").map(c => c.startFrame), ...zoomStarts])].sort((a, b) => a - b);
  [...visualStarts, sceneEnd].forEach((frame, i, all) => {
    if (i > 0 && frame - all[i - 1]! > t.maxSecondsWithoutChange * fps) {
      add("sin-novedad", "escena", `De ${sec(all[i - 1]!)} a ${sec(frame)} no empieza nada nuevo en pantalla. Un cambio de plano, un gráfico o un zoom mantiene la atención.`);
    }
  });

  // ── Música compitiendo con la voz ─────────────────────────────────────────
  const voiced = valid.filter(c => c.type === "video" && !c.props.muted && Number(c.props.volume ?? 1) > 0);
  for (const music of valid.filter(c => c.type === "audio" && c.props.rolAudio === "musica" && !c.props.muted)) {
    const underVoice = Number(music.props.volume ?? 1) * Math.min(1, Number(music.props.duckLevel ?? 1));
    if (underVoice > t.maxMusicVolumeUnderVoice && voiced.some(v => Math.min(end(v), end(music)) > Math.max(v.startFrame, music.startFrame))) {
      add("musica-alta", music.id, `La música suena al ${Math.round(underVoice * 100)} % bajo la voz. Baja su volumen o el nivel de ducking para que la voz mande.`);
    }
  }

  // Tope por regla, con resumen de lo que no se lista.
  const out: CraftIssue[] = [];
  const perRule = new Map<string, number>();
  for (const issue of found) {
    const n = (perRule.get(issue.rule) ?? 0) + 1;
    perRule.set(issue.rule, n);
    if (n <= t.maxPerRule) out.push(issue);
  }
  for (const [rule, n] of perRule) {
    if (n > t.maxPerRule) out.push({ rule, clipId: "escena", level: "warning", message: `…y ${n - t.maxPerRule} aviso(s) más de «${rule}».` });
  }
  return out;
}
