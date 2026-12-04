import { test } from "node:test";
import assert from "node:assert/strict";
import type { Clip } from "../src/compositions/DynamicSequence";
import { layerValueAt, layersCss, splitLayerHtml, staggerOffsets, shiftLayers, layerTargetsInHtml, MAX_SPLIT_UNITS, type MotionLayer } from "../src/compositions/motionLayers";
import { normalizeAiLayers } from "../src/registry/aiMotion";
import { safeDesignHtml } from "../src/registry/safeDesign";
import { validateClipProps } from "../src/registry/clipSchema";
import { runTimelineTool } from "../src/editor/actions/timelineTools";
import { computeSplitClip } from "../src/editor/actions/clipMutations";

const FPS = 30;

test("layerValueAt: mantiene antes y después, y cada tipo de curva tiene su forma", () => {
  const linear = [{ frame: 10, value: 0 }, { frame: 20, value: 100 }];
  assert.deepEqual([5, 10, 15, 20, 40].map(f => layerValueAt(linear, f, FPS)), [0, 0, 50, 100, 100]);

  // "snap" frena largo: a mitad de tramo ya ha recorrido casi todo.
  const snap = [{ frame: 0, value: 0, ease: { bezier: [0.16, 1, 0.3, 1] as [number, number, number, number] } }, { frame: 20, value: 100 }];
  assert.ok((layerValueAt(snap, 10, FPS) as number) > 90);
  // "accelerate" (salidas) hace lo contrario.
  const accel = [{ frame: 0, value: 0, ease: { bezier: [0.3, 0, 0.8, 0.15] as [number, number, number, number] } }, { frame: 20, value: 100 }];
  assert.ok((layerValueAt(accel, 10, FPS) as number) < 20);

  // Un muelle poco amortiguado se pasa del destino y vuelve; termina exacto en el keyframe.
  const bouncy = [{ frame: 0, value: 0, ease: { spring: { damping: 8, stiffness: 180 } } }, { frame: 30, value: 1 }];
  const values = Array.from({ length: 31 }, (_, f) => layerValueAt(bouncy, f, FPS) as number);
  assert.ok(Math.max(...values) > 1.05, "rebota por encima del destino");
  assert.equal(values[30], 1);

  const hold = [{ frame: 0, value: 1, ease: "hold" as const }, { frame: 10, value: 5 }];
  assert.deepEqual([layerValueAt(hold, 9, FPS), layerValueAt(hold, 10, FPS)], [1, 5]);

  const color = [{ frame: 0, value: "#000000" }, { frame: 10, value: "#ffffff" }];
  assert.match(String(layerValueAt(color, 5, FPS)), /rgba\(12[78], 12[78], 12[78], 1\)/);
  assert.equal(layerValueAt([], 3, FPS), undefined);
});

test("staggerOffsets: orden desde inicio, final, centro y aleatorio estable con semilla", () => {
  assert.deepEqual(staggerOffsets(4, { frames: 3 }), [0, 3, 6, 9]);
  assert.deepEqual(staggerOffsets(4, { frames: 3, from: "end" }), [9, 6, 3, 0]);
  assert.deepEqual(staggerOffsets(5, { frames: 2, from: "center" }), [4, 2, 0, 2, 4]);
  const random = staggerOffsets(6, { frames: 2, from: "random", seed: "a" });
  assert.deepEqual([...random].sort((a, b) => a - b), [0, 2, 4, 6, 8, 10]);
  assert.deepEqual(staggerOffsets(6, { frames: 2, from: "random", seed: "a" }), random);
  assert.notDeepEqual(staggerOffsets(6, { frames: 2, from: "random", seed: "b" }), random);
  assert.deepEqual(staggerOffsets(3, undefined), [0, 0, 0]);
});

test("splitLayerHtml: parte palabras, letras e hijos solo dentro de su capa, sin romper el marcado", () => {
  const layer = (target: string, split: MotionLayer["split"]): MotionLayer => ({ target, split, tracks: { opacity: [{ frame: 0, value: 0 }] } });
  const words = splitLayerHtml('<h1 data-layer="t" class="x">Hola <b>mundo</b> &amp; más</h1><p>fuera</p>', [layer("t", "word")]);
  assert.equal(words.unitCounts.t, 4);
  assert.equal(words.html,
    '<h1 data-layer="t" class="x"><span data-u="0" style="display:inline-block">Hola</span> <b><span data-u="1" style="display:inline-block">mundo</span></b> ' +
    '<span data-u="2" style="display:inline-block">&amp;</span> <span data-u="3" style="display:inline-block">más</span></h1><p>fuera</p>');

  const letters = splitLayerHtml('<div data-layer="t">a&amp;b cd</div>', [layer("t", "letter")]);
  assert.equal(letters.unitCounts.t, 5, "una entidad cuenta como una letra");
  assert.equal((letters.html.match(/white-space:nowrap/g) ?? []).length, 2, "cada palabra no se parte entre líneas");

  const children = splitLayerHtml('<ul data-layer="l"><li>uno <i>x</i></li><li>dos</li><br /><li>tres</li></ul>', [layer("l", "children")]);
  assert.equal(children.unitCounts.l, 4);
  assert.match(children.html, /<li data-u="0">uno <i>x<\/i><\/li><li data-u="1">dos<\/li><br data-u="2" \/><li data-u="3">tres<\/li>/);

  const untouched = '<div data-layer="t">texto</div>';
  assert.equal(splitLayerHtml(untouched, [{ target: "t", tracks: {} }]).html, untouched);
  assert.equal(splitLayerHtml("x ".repeat(300), []).html, "x ".repeat(300));
  const capped = splitLayerHtml(`<p data-layer="t">${"x ".repeat(300)}</p>`, [layer("t", "word")]);
  assert.equal(capped.unitCounts.t, MAX_SPLIT_UNITS);

  // El saneado conserva el ancla y sigue eliminando lo activo.
  assert.equal(safeDesignHtml('<div data-layer="a" onclick="x()" data-otro="1">t</div>'), '<div data-layer="a">t</div>');
  assert.deepEqual(layerTargetsInHtml('<a data-layer="uno"></a><b data-layer=\'dos\'></b><i data-layer="uno"></i>'), ["uno", "dos"]);
});

test("layersCss: emite propiedades individuales, escalona por unidad y respeta capas ocultas", () => {
  const layers: MotionLayer[] = [
    { target: "t", split: "word", stagger: { frames: 3 }, tracks: { opacity: [{ frame: 0, value: 0 }, { frame: 10, value: 1 }], selfY: [{ frame: 0, value: 60 }, { frame: 10, value: 0 }] } },
    { target: "card", tracks: { rotateX: [{ frame: 0, value: -80 }, { frame: 10, value: 0 }], scale: [{ frame: 0, value: 0.5 }, { frame: 10, value: 1 }], blur: [{ frame: 0, value: 20 }, { frame: 10, value: 0 }] }, origin: "50% 100%" },
    { target: "oculta", hidden: true, tracks: { opacity: [{ frame: 0, value: 0 }] } },
  ];
  const css = layersCss(layers, 5, FPS, "clip-1", { t: 3 });
  assert.match(css, /\[data-clip-scope="clip-1"\] \[data-layer="t"\] \[data-u="0"\]\{opacity:0\.5!important;translate:calc\(0cqw \+ 0%\) calc\(0cqh \+ 30%\)!important/);
  assert.match(css, /\[data-u="1"\]\{opacity:0\.2!important/, "la segunda palabra va 3 frames por detrás");
  assert.match(css, /\[data-u="2"\]\{opacity:0!important/);
  assert.match(css, /\[data-layer="card"\]\{scale:0\.75 0\.75!important;rotate:-?1 -?0 -?0 -?40deg!important;filter:blur\(calc\(10 \* 0\.1cqw\)\)!important;transform-origin:50% 100%/);
  assert.match(css, /:has\(> \[data-layer="card"\]\)\{perspective:calc\(100 \* 1cqw\)\}/);
  assert.ok(!css.includes("oculta"));
  assert.ok(!/\btransform:/.test(css.replace(/will-change:transform/g, "")), "nunca pisa `transform` del diseño");
  assert.match(layersCss(layers, 500, FPS, "c", { t: 3 }), /filter:none!important/, "en reposo no deja un blur de 0 px");
});

test("normalizeAiLayers: presets, tiempos en segundos/golpes y curvas con nombre acaban en keyframes explícitos", () => {
  const html = '<h1 data-layer="titulo">Hola</h1><div data-layer="barra"></div>';
  const { layers, unknownTargets } = normalizeAiLayers([
    { target: "titulo", split: "word", stagger: 3, preset: "rise", at: 0.2, duration: 0.5, out: { preset: "fade" } },
    { target: "barra", origin: "0% 50%", tracks: { scaleX: [{ sec: 0.4, value: 0, ease: "snap" }, { beat: 2, value: 99 }], color: [{ sec: 0, value: "#fff" }, { sec: 1, value: "javascript:alert(1)" }] } },
    { target: "fantasma", preset: "fade" },
    { target: "titulo" },
    "basura",
  ], { durationFrames: 90, fps: FPS, html });

  assert.deepEqual(unknownTargets, ["fantasma"]);
  assert.deepEqual(layers.map(l => l.target), ["titulo", "barra"], "una capa sin movimiento no pisa a la anterior del mismo target");
  const titulo = layers[0]!;
  assert.deepEqual([titulo.split, titulo.stagger], ["word", { frames: 3 }]);
  // Entrada de 0,2 s a 0,7 s con la curva snap; la salida dura menos y termina con el clip.
  assert.deepEqual(titulo.tracks.opacity, [
    { frame: 6, value: 0, ease: { bezier: [0.16, 1, 0.3, 1] } }, { frame: 21, value: 1 },
    { frame: 80, value: 1, ease: { bezier: [0.3, 0, 0.8, 0.15] } }, { frame: 90, value: 0 },
  ]);
  assert.deepEqual(titulo.tracks.selfY!.map(k => [k.frame, k.value]), [[6, 60], [21, 0]]);

  const barra = layers[1]!;
  assert.deepEqual(barra.tracks.scaleX!.map(k => [k.frame, k.value]), [[12, 0], [30, 10]], "2 golpes a 120 BPM = 30 frames; el valor se recorta al rango");
  assert.deepEqual(barra.tracks.color, [{ frame: 0, value: "#fff" }], "un color que no lo es se descarta");
  assert.equal(barra.origin, "0% 50%");

  // Con escalonado, la salida se adelanta para que la última unidad también termine dentro del clip.
  const staggered = normalizeAiLayers([{ target: "t", split: "word", stagger: 4, preset: "fade", out: "fade" }],
    { durationFrames: 90, fps: FPS, html: '<p data-layer="t">uno dos tres cuatro</p>' }).layers[0]!;
  assert.deepEqual(staggered.tracks.opacity!.slice(-2).map(k => k.frame), [90 - 12 - 10, 90 - 12]);

  // La forma normalizada es exactamente la que valida el contrato del clip.
  validateClipProps("freeblock", { html, layers });
  assert.throws(() => validateClipProps("freeblock", { layers: [{ target: "x", tracks: { inventada: [] } }] }));
});

test("setLayerMotion: exige HTML y targets reales, fusiona por nombre y las capas siguen su clip al partirlo", () => {
  const html = '<h1 data-layer="titulo">Hola mundo</h1><p data-layer="sub">Sub</p>';
  const clip: Clip = { id: "fb", type: "freeblock", track: 2, startFrame: 30, durationFrames: 120, props: { html, css: "" } };
  const plain: Clip = { id: "txt", type: "text", track: 2, startFrame: 0, durationFrames: 90, props: { titulo: "Hola" } };

  assert.throws(() => runTimelineTool("setLayerMotion", [plain], { clipId: "txt", layers: [{ target: "a", preset: "fade" }] }), /no tiene diseño HTML/);
  assert.throws(() => runTimelineTool("setLayerMotion", [clip], { clipId: "fb", layers: [{ target: "nope", preset: "fade" }] }), /Disponibles: titulo, sub/);
  assert.throws(() => runTimelineTool("setLayerMotion", [clip], { clipId: "fb", layers: [{ target: "titulo" }] }), /Ninguna capa válida/);

  const first = runTimelineTool("setLayerMotion", [clip], { clipId: "fb", layers: [{ target: "titulo", preset: "rise", split: "word", stagger: 2 }] });
  const second = runTimelineTool("setLayerMotion", first.clips, { clipId: "fb", layers: [{ target: "sub", preset: "fade", at: 0.5 }, { target: "titulo", preset: "pop" }] });
  const layers = second.clips[0]!.props.layers as MotionLayer[];
  assert.deepEqual(layers.map(l => l.target), ["sub", "titulo"]);
  assert.ok(layers[1]!.tracks.scale && !layers[1]!.tracks.selfY, "la capa del mismo nombre se sustituye entera");
  assert.deepEqual(layers[1]!.tracks.scale![0]!.ease, { spring: { damping: 20, stiffness: 200 } });

  const cleared = runTimelineTool("setLayerMotion", second.clips, { clipId: "fb", layers: [], replace: true });
  assert.deepEqual(cleared.clips[0]!.props.layers, []);

  // Partir en el frame 60 de la timeline (30 dentro del clip): la mitad derecha conserva el instante visual.
  const parts = computeSplitClip(second.clips, "fb", 60)!;
  const right = parts.clips.find(c => c.startFrame === 60)!;
  const sub = (right.props.layers as MotionLayer[]).find(l => l.target === "sub")!;
  assert.deepEqual(sub.tracks.opacity!.map(k => k.frame), [15 - 30, 30 - 30]);
  assert.equal(shiftLayers(layers, 0), layers);
});

test("dirección de arte: el estilo del proyecto pone curva, duración y escalonado por defecto; lo explícito manda", async () => {
  const { MOTION_STYLES, resolveMotionStyle } = await import("../src/registry/motionStyle");
  const html = '<h1 data-layer="t">uno dos tres</h1>';
  const make = (style: unknown, layer: Record<string, unknown>) =>
    normalizeAiLayers([{ target: "t", ...layer }], { durationFrames: 120, fps: FPS, html, style: resolveMotionStyle(style) }).layers[0]!;

  const elegant = make("elegante", { split: "word", preset: "rise", out: "fade" });
  assert.deepEqual(elegant.stagger, { frames: 4 });
  const opacity = elegant.tracks.opacity!;
  assert.deepEqual([opacity[0]!.frame, opacity[1]!.frame], [0, 24], "0,8 s de entrada");
  assert.deepEqual(opacity[0]!.ease, MOTION_STYLES.elegante.ease);
  assert.deepEqual(opacity[2]!.ease, MOTION_STYLES.elegante.outEase);
  assert.equal(opacity[3]!.frame - opacity[2]!.frame, 14, "la salida es el 60 % de la entrada");

  const playful = make({ preset: "jugueton" }, { preset: "pop" });
  assert.deepEqual(playful.tracks.scale![0]!.ease, MOTION_STYLES.jugueton.emphasis);

  const explicit = make("elegante", { split: "word", stagger: 1, preset: "rise", duration: 0.2, ease: "snap" });
  assert.deepEqual(explicit.stagger, { frames: 1 });
  assert.deepEqual([explicit.tracks.opacity![1]!.frame, explicit.tracks.opacity![0]!.ease], [6, { bezier: [0.16, 1, 0.3, 1] }]);

  assert.equal(resolveMotionStyle("no-existe").id, "energico");
  assert.equal(resolveMotionStyle(undefined).id, "energico");

  // La op de proyecto cambia el estilo y las capas creadas en el mismo lote ya lo usan.
  const { applyOpsToProject } = await import("../server/projectOpsService.js");
  const clip: Clip = { id: "fb", type: "freeblock", track: 2, startFrame: 0, durationFrames: 120, props: { html } };
  const project = { id: "p", name: "P", updatedAt: "", clips: [clip] };
  const applied = applyOpsToProject(project, [
    { name: "setMotionStyle", args: { preset: "elegante" } },
    { name: "setLayerMotion", args: { clipId: "fb", layers: [{ target: "t", preset: "fade" }] } },
  ]);
  assert.deepEqual(applied.project.motionStyle, { preset: "elegante" });
  assert.equal((((applied.project.clips[0] as Clip).props.layers as MotionLayer[])[0]!.tracks.opacity!)[1]!.frame, 24);
  assert.throws(() => applyOpsToProject(project, [{ name: "setMotionStyle", args: { preset: "inventado" } }]), /Operación 1 \(setMotionStyle\)/);
  const onlyStyle = applyOpsToProject(project, [{ name: "setMotionStyle", args: { preset: "editorial" } }]);
  assert.deepEqual([onlyStyle.changed, onlyStyle.project.clips], [true, project.clips]);
});

test("keyframes: marcadores unificados de caja y capas, y moverlos en el tiempo sin perder curvas", async () => {
  const { listKeyframeMarkers, moveKeyframesAt } = await import("../src/editor/utils/keyframes");
  const { resolveTransformAtFrame } = await import("../src/compositions/keyframeResolve");
  const layers: MotionLayer[] = [{ target: "t", tracks: {
    opacity: [{ frame: 6, value: 0, ease: { bezier: [0.16, 1, 0.3, 1] } }, { frame: 21, value: 1 }],
    selfY: [{ frame: 6, value: 60 }, { frame: 30, value: 0 }],
  } }];
  const clip: Clip = { id: "c", type: "freeblock", track: 2, startFrame: 100, durationFrames: 90, props: { html: '<p data-layer="t">x</p>', layers },
    animations: { "transform.x": { keyframes: [{ frame: 0, value: 10, easing: { spring: { damping: 20, stiffness: 200 } } }, { frame: 21, value: 50 }] } } };

  assert.deepEqual(listKeyframeMarkers(clip), [{ frame: 0, kind: "box" }, { frame: 6, kind: "layer" }, { frame: 21, kind: "both" }, { frame: 30, kind: "layer" }]);

  // Mover el instante 21 → 40 arrastra el keyframe de la caja y el de la capa que caen ahí, y nada más.
  const moved = moveKeyframesAt(clip, 21, 40);
  assert.deepEqual(moved.animations!["transform.x"]!.keyframes.map(k => k.frame), [0, 40]);
  const movedLayer = (moved.props.layers as MotionLayer[])[0]!;
  assert.deepEqual(movedLayer.tracks.opacity!.map(k => k.frame), [6, 40]);
  assert.deepEqual(movedLayer.tracks.selfY!.map(k => k.frame), [6, 30]);
  assert.deepEqual(movedLayer.tracks.opacity![0]!.ease, { bezier: [0.16, 1, 0.3, 1] }, "la curva viaja con su keyframe");

  // Soltarlo encima de otro keyframe de la misma pista lo sustituye; fuera del clip se recorta.
  assert.deepEqual((moveKeyframesAt(clip, 6, 30).props.layers as MotionLayer[])[0]!.tracks.selfY, [{ frame: 30, value: 60 }]);
  assert.deepEqual(moveKeyframesAt(clip, 21, 500).animations!["transform.x"]!.keyframes.map(k => k.frame), [0, 90]);
  assert.deepEqual(moveKeyframesAt(clip, 21, 21).animations, clip.animations);

  // Los keyframes de la caja aceptan las mismas curvas que las capas.
  const base = { x: 0, y: 50, w: 20, h: 20, rotation: 0, opacity: 1, lockAspect: false };
  const linear: Clip = { ...clip, animations: { "transform.x": { keyframes: [{ frame: 0, value: 10 }, { frame: 20, value: 50 }] } } };
  const snappy: Clip = { ...clip, animations: { "transform.x": { keyframes: [{ frame: 0, value: 10, easing: { bezier: [0.16, 1, 0.3, 1] } }, { frame: 20, value: 50 }] } } };
  assert.equal(resolveTransformAtFrame(linear, base, 10).x, 30);
  assert.ok(resolveTransformAtFrame(snappy, base, 10).x > 46);
  assert.equal(resolveTransformAtFrame(clip, base, 21).x, 50);

  // Y la IA puede pedirlas por nombre en setKeyframes.
  const tool = runTimelineTool("setKeyframes", [{ ...clip, animations: undefined }], { clipId: "c", x: [{ sec: 0, value: 10, easing: "snap" }, { sec: 1, value: 50 }] });
  assert.deepEqual(tool.clips[0]!.animations!["transform.x"]!.keyframes[0]!.easing, { bezier: [0.16, 1, 0.3, 1] });
});
