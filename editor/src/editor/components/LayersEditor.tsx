import { useEffect, useId, useRef, useState } from "react";
import type { Clip } from "../../compositions/DynamicSequence";
import {
  LAYER_NUMERIC_PROPS, LAYER_PROPS, MAX_LAYERS, MAX_LAYER_KEYS, layerTargetsInHtml, layerValueAt, readLayers,
  type LayerKey, type LayerProp, type LayerSplit, type LayerStagger, type MotionLayer,
} from "../../compositions/motionLayers";
import { LAYER_EASE_PRESETS, LAYER_IN_PRESETS, LAYER_OUT_PRESETS, normalizeAiLayers } from "../../registry/aiMotion";
import { MOTION_STYLES, resolveMotionStyle } from "../../registry/motionStyle";
import { EASE_OPTIONS, easeFromOptionId, easeOptionId } from "../utils/easeOptions";
import { EaseEditor } from "./EaseEditor";
import { FPS } from "../utils/constants";

const PROP_LABELS: Record<LayerProp, string> = {
  opacity: "Opacidad", x: "X (% bloque)", y: "Y (% bloque)", selfX: "X (% propio)", selfY: "Y (% propio)",
  scale: "Escala", scaleX: "Escala X", scaleY: "Escala Y", rotate: "Giro", rotateX: "Giro 3D X", rotateY: "Giro 3D Y",
  blur: "Desenfoque", clipTop: "Recorte arriba", clipRight: "Recorte derecha", clipBottom: "Recorte abajo", clipLeft: "Recorte izquierda",
  color: "Color de texto", background: "Color de fondo",
};

const PRESET_LABELS: Record<string, string> = {
  fade: "Fundido", rise: "Sube", drop: "Baja", "slide-left": "Desliza ←", "slide-right": "Desliza →", "scale-in": "Escala",
  "scale-out": "Escala", pop: "Pop", "blur-in": "Desenfoque", "blur-out": "Desenfoque", "wipe-up": "Cortina ↑", "wipe-down": "Cortina ↓",
  "wipe-left": "Cortina ←", "wipe-right": "Cortina →", "flip-up": "Giro 3D",
};

const isColorProp = (prop: LayerProp) => prop === "color" || prop === "background";
const restValue = (prop: LayerProp): number | string =>
  isColorProp(prop) ? "#ffffff" : LAYER_NUMERIC_PROPS[prop as keyof typeof LAYER_NUMERIC_PROPS].rest;

type Props = {
  clip: Clip;
  /** Frame del playhead relativo al inicio del clip. */
  localFrame: number;
  onChange: (layers: MotionLayer[]) => void;
  /** Capa a abrir (y traer a la vista) porque se eligió en el lienzo. */
  focusedLayer?: { target: string; at: number } | null;
  /** Dirección de arte del proyecto: curvas, duración y escalonado de los presets. */
  motionStyleId?: string;
  onChangeMotionStyle?: (id: string) => void;
};

/**
 * Edición manual de las capas animadas de un diseño HTML: las mismas pistas y
 * keyframes que escribe la IA (`setLayerMotion`), para seguir a mano donde ella lo dejó.
 */
export function LayersEditor({ clip, localFrame, onChange, focusedLayer, motionStyleId, onChangeMotionStyle }: Props) {
  const style = resolveMotionStyle(motionStyleId);
  const html = typeof clip.props.html === "string" ? clip.props.html : "";
  const layers = readLayers(clip.props.layers);
  const targets = layerTargetsInHtml(html);
  const free = targets.filter(t => !layers.some(l => l.target === t));
  const [open, setOpen] = useState<string | null>(layers[0]?.target ?? null);
  const [presetIn, setPresetIn] = useState("rise");
  const [presetOut, setPresetOut] = useState("fade");
  const fieldId = useId();
  const root = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!focusedLayer) return;
    setOpen(focusedLayer.target);
    root.current?.scrollIntoView({ block: "nearest" });
  }, [focusedLayer]);
  // Keyframe cuya curva se está editando a mano: "target/prop/índice".
  const [curveOpen, setCurveOpen] = useState<string | null>(null);
  if (!targets.length && !layers.length) return null;

  const locked = !!clip.locked;
  const frame = Math.max(0, Math.min(clip.durationFrames, Math.round(localFrame)));
  const update = (target: string, patch: (layer: MotionLayer) => MotionLayer) =>
    onChange(layers.map(l => (l.target === target ? patch(l) : l)));
  const setKeys = (target: string, prop: LayerProp, keys: LayerKey[]) =>
    update(target, l => {
      const tracks = { ...l.tracks };
      if (keys.length) tracks[prop] = [...keys].sort((a, b) => a.frame - b.frame).slice(0, MAX_LAYER_KEYS);
      else delete tracks[prop];
      return { ...l, tracks };
    });

  /** Genera las pistas de una entrada/salida con nombre, igual que lo haría la IA. */
  const fromPreset = (layer: Pick<MotionLayer, "target" | "split" | "stagger">): MotionLayer | undefined =>
    normalizeAiLayers([{
      target: layer.target, split: layer.split, stagger: layer.stagger,
      preset: presetIn || undefined, at: 0.2, out: presetOut ? { preset: presetOut } : undefined,
    }], { durationFrames: clip.durationFrames, fps: FPS, html, style }).layers[0];

  const toggleKey = (layer: MotionLayer, prop: LayerProp) => {
    const keys = layer.tracks[prop] ?? [];
    if (keys.some(k => k.frame === frame)) return setKeys(layer.target, prop, keys.filter(k => k.frame !== frame));
    // El keyframe nuevo toma el valor que la pista ya tiene en ese instante: añadirlo no cambia nada hasta que se edite.
    const value = layerValueAt(keys, frame, FPS) ?? restValue(prop);
    setKeys(layer.target, prop, [...keys, { frame, value: typeof value === "number" ? Number(value.toFixed(3)) : value }]);
  };

  return (
    <details ref={root} className="r-section inspector-details" open>
      <summary>Capas animadas{layers.length ? ` · ${layers.length}` : ""}</summary>
      <p className="field-hint layers-hint">
        Cada capa anima los elementos <code>data-layer</code> del diseño. Mueve el cursor de la línea de tiempo y pulsa ◆ para fijar un valor en ese instante.
      </p>

      {layers.map((layer, index) => {
        const isOpen = open === layer.target;
        const id = (name: string) => `${fieldId}-${index}-${name}`;
        const split = layer.split ?? "none";
        return (
          <div key={layer.target} className={`layer-card${layer.hidden ? " is-muted" : ""}`}>
            <div className="layer-head">
              <button type="button" className="layer-name" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : layer.target)}>
                <span aria-hidden>{isOpen ? "▾" : "▸"}</span> {layer.name || layer.target}
                <small>{Object.keys(layer.tracks).length} pistas</small>
              </button>
              <button type="button" className="tpl-btn" disabled={locked} title={layer.hidden ? "Reactivar la animación de esta capa" : "Pausar la animación de esta capa (se conserva)"}
                onClick={() => update(layer.target, l => ({ ...l, hidden: !l.hidden }))}>
                {layer.hidden ? "Activar" : "Pausar"}
              </button>
              <button type="button" className="tpl-btn danger" disabled={locked} title="Quitar la animación de esta capa" aria-label={`Quitar capa ${layer.target}`}
                onClick={() => onChange(layers.filter(l => l.target !== layer.target))}>✕</button>
            </div>

            {isOpen && (
              <div className="layer-body">
                <div className="field-row">
                  <div className="field">
                    <label htmlFor={id("split")}>Animar por</label>
                    <select id={id("split")} value={split} disabled={locked} onChange={e => update(layer.target, l => {
                      const next = e.target.value as LayerSplit;
                      return next === "none" ? { ...l, split: undefined, stagger: undefined } : { ...l, split: next, stagger: l.stagger ?? { frames: style.staggerFrames } };
                    })}>
                      <option value="none">Elemento entero</option>
                      <option value="word">Palabra</option>
                      <option value="letter">Letra</option>
                      <option value="children">Cada hijo</option>
                    </select>
                  </div>
                  {split !== "none" && (
                    <div className="field">
                      <label htmlFor={id("stagger")}>Escalonado (frames)</label>
                      <input id={id("stagger")} type="number" min={0} max={60} step={1} disabled={locked} value={layer.stagger?.frames ?? 0}
                        onChange={e => update(layer.target, l => ({ ...l, stagger: { ...l.stagger, frames: Math.max(0, Math.min(60, Math.round(+e.target.value || 0))) } }))} />
                    </div>
                  )}
                </div>
                {split !== "none" && (
                  <div className="field">
                    <label htmlFor={id("from")}>Orden del escalonado</label>
                    <select id={id("from")} value={layer.stagger?.from ?? "start"} disabled={locked}
                      onChange={e => update(layer.target, l => ({ ...l, stagger: { frames: l.stagger?.frames ?? 3, ...l.stagger, from: e.target.value as LayerStagger["from"] } }))}>
                      <option value="start">Del primero al último</option>
                      <option value="end">Del último al primero</option>
                      <option value="center">Del centro hacia fuera</option>
                      <option value="random">Aleatorio (fijo)</option>
                    </select>
                  </div>
                )}

                {(Object.keys(layer.tracks) as LayerProp[]).map(prop => {
                  const keys = layer.tracks[prop] ?? [];
                  const atPlayhead = keys.some(k => k.frame === frame);
                  return (
                    <div key={prop} className="layer-track">
                      <div className="layer-track-head">
                        <span>{PROP_LABELS[prop]}</span>
                        <button type="button" className={`kf-toggle ${atPlayhead ? "active" : ""}`} disabled={locked || (!atPlayhead && keys.length >= MAX_LAYER_KEYS)}
                          title={atPlayhead ? "Quitar keyframe en el cursor" : "Añadir keyframe en el cursor"} onClick={() => toggleKey(layer, prop)}>◆</button>
                      </div>
                      {keys.map((key, i) => (
                        <div key={i} className={`layer-key${key.frame === frame ? " is-current" : ""}`}>
                          <input type="number" aria-label={`${PROP_LABELS[prop]}: frame del keyframe ${i + 1}`} title="Frame dentro del clip" step={1} disabled={locked} value={key.frame}
                            onChange={e => setKeys(layer.target, prop, keys.map((k, j) => (j === i ? { ...k, frame: Math.round(+e.target.value || 0) } : k)))} />
                          {isColorProp(prop) ? (
                            <input type="text" aria-label={`${PROP_LABELS[prop]}: color del keyframe ${i + 1}`} disabled={locked} value={String(key.value)}
                              onChange={e => setKeys(layer.target, prop, keys.map((k, j) => (j === i ? { ...k, value: e.target.value } : k)))} />
                          ) : (
                            <input type="number" aria-label={`${PROP_LABELS[prop]}: valor del keyframe ${i + 1}`} title="Valor" step={prop === "opacity" || prop.startsWith("scale") ? 0.05 : 1} disabled={locked} value={Number(key.value)}
                              onChange={e => setKeys(layer.target, prop, keys.map((k, j) => (j === i ? { ...k, value: +e.target.value || 0 } : k)))} />
                          )}
                          {i < keys.length - 1 && (
                            <>
                              <select aria-label={`${PROP_LABELS[prop]}: curva hasta el siguiente keyframe`} title="Curva hasta el siguiente keyframe" disabled={locked} value={easeOptionId(key.ease)}
                                onChange={e => {
                                  const ease = easeFromOptionId(e.target.value);
                                  if (ease) setKeys(layer.target, prop, keys.map((k, j) => (j === i ? { ...k, ease } : k)));
                                }}>
                                {easeOptionId(key.ease) === "custom" && <option value="custom">A medida</option>}
                                {EASE_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                              </select>
                              <button type="button" className={`tpl-btn layer-key-curve${curveOpen === `${layer.target}/${prop}/${i}` ? " primary" : ""}`}
                                aria-expanded={curveOpen === `${layer.target}/${prop}/${i}`} aria-label={`${PROP_LABELS[prop]}: editar la curva del keyframe ${i + 1}`} title="Editar la curva a mano"
                                onClick={() => setCurveOpen(c => (c === `${layer.target}/${prop}/${i}` ? null : `${layer.target}/${prop}/${i}`))}>✎</button>
                              {curveOpen === `${layer.target}/${prop}/${i}` && (
                                <EaseEditor ease={key.ease} disabled={locked}
                                  onChange={ease => setKeys(layer.target, prop, keys.map((k, j) => (j === i ? { ...k, ease } : k)))} />
                              )}
                            </>
                          )}
                          <button type="button" className="tpl-btn danger" disabled={locked} aria-label={`Quitar keyframe ${i + 1} de ${PROP_LABELS[prop]}`}
                            onClick={() => setKeys(layer.target, prop, keys.filter((_, j) => j !== i))}>✕</button>
                        </div>
                      ))}
                    </div>
                  );
                })}

                <div className="field">
                  <label htmlFor={id("add")}>Añadir propiedad</label>
                  <select id={id("add")} value="" disabled={locked} onChange={e => {
                    const prop = e.target.value as LayerProp;
                    if (!prop) return;
                    const rest = restValue(prop);
                    setKeys(layer.target, prop, [{ frame, value: rest, ease: LAYER_EASE_PRESETS.snap }, { frame: Math.min(clip.durationFrames, frame + 15), value: rest }]);
                  }}>
                    <option value="">Elegir…</option>
                    {LAYER_PROPS.filter(p => !layer.tracks[p]).map(p => <option key={p} value={p}>{PROP_LABELS[p]}</option>)}
                  </select>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {!locked && (free.length > 0 || layers.length > 0) && (
        <div className="layer-preset">
          {onChangeMotionStyle && (
            <div className="field">
              <label htmlFor={`${fieldId}-style`}>Dirección de arte del proyecto</label>
              <select id={`${fieldId}-style`} value={style.id} onChange={e => onChangeMotionStyle(e.target.value)}>
                {Object.values(MOTION_STYLES).map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
              <span className="field-hint">{style.description} Se aplica a las entradas y salidas que crees a partir de ahora.</span>
            </div>
          )}
          <div className="field-row">
            <div className="field">
              <label htmlFor={`${fieldId}-in`}>Entrada</label>
              <select id={`${fieldId}-in`} value={presetIn} onChange={e => setPresetIn(e.target.value)}>
                <option value="">Sin entrada</option>
                {Object.keys(LAYER_IN_PRESETS).map(p => <option key={p} value={p}>{PRESET_LABELS[p] ?? p}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor={`${fieldId}-out`}>Salida</label>
              <select id={`${fieldId}-out`} value={presetOut} onChange={e => setPresetOut(e.target.value)}>
                <option value="">Sin salida</option>
                {Object.keys(LAYER_OUT_PRESETS).map(p => <option key={p} value={p}>{PRESET_LABELS[p] ?? p}</option>)}
              </select>
            </div>
          </div>
          <div className="inspector-transform-btns">
            {free.slice(0, MAX_LAYERS - layers.length).map(target => (
              <button key={target} type="button" className="tpl-btn primary" disabled={!presetIn && !presetOut} onClick={() => {
                const layer = fromPreset({ target });
                if (layer) { onChange([...layers, layer]); setOpen(target); }
              }}>+ Animar «{target}»</button>
            ))}
            {open && layers.some(l => l.target === open) && (
              <button type="button" className="tpl-btn" disabled={!presetIn && !presetOut} title="Sustituye las pistas de la capa abierta por esta entrada y salida"
                onClick={() => {
                  const current = layers.find(l => l.target === open)!;
                  const next = fromPreset(current);
                  if (next) update(open, l => ({ ...l, tracks: next.tracks }));
                }}>Rehacer «{open}»</button>
            )}
          </div>
        </div>
      )}
    </details>
  );
}
