import { test } from "node:test";
import assert from "node:assert/strict";
import type { Clip } from "../src/compositions/DynamicSequence";
import { inspectCraft } from "../src/registry/craftRubric";
import { normalizeAiLayers } from "../src/registry/aiMotion";

const HD = { width: 1920, height: 1080 };
const VERTICAL = { width: 1080, height: 1920 };
const rules = (clips: Clip[], ctx = HD) => inspectCraft(clips, ctx).map(i => i.rule);
const video = (id: string, startFrame: number, durationFrames: number, patch: Record<string, unknown> = {}): Clip =>
  ({ id, type: "video", track: 0, startFrame, durationFrames, props: { src: "/uploads/a.mp4", ...patch } });
const badge = (id: string, startFrame: number, props: Record<string, unknown> = {}, transform = { x: 50, y: 50, w: 30, h: 10 }): Clip =>
  ({ id, type: "badge", track: 2, startFrame, durationFrames: 60, props: { texto: "Hola", ...props }, transform: { ...transform, rotation: 0, opacity: 1, lockAspect: false } });
const html = '<h1 data-layer="titulo">Uno dos tres</h1><p data-layer="sub">Sub</p>';
const layered = (id: string, startFrame: number, layers: unknown[], durationFrames = 90): Clip => ({
  id, type: "freeblock", track: 2, startFrame, durationFrames,
  props: { html, layers: normalizeAiLayers(layers, { durationFrames, fps: 30, html }).layers },
  transform: { x: 50, y: 50, w: 100, h: 100, rotation: 0, opacity: 1, lockAspect: false },
});

test("ritmo: planos de duración casi idéntica se avisan; un ritmo variado no", () => {
  const uniform = [0, 1, 2, 3, 4].map(i => video(`v${i}`, i * 60, 60));
  assert.deepEqual(rules(uniform).filter(r => r.startsWith("ritmo") || r.startsWith("planos")), ["ritmo-uniforme", "planos-iguales", "planos-iguales", "planos-iguales"]);
  let cursor = 0;
  const varied = [45, 110, 60, 150, 38].map((d, i) => { const c = video(`v${i}`, cursor, d); cursor += d; return c; });
  assert.deepEqual(rules(varied), []);
  assert.deepEqual(rules(uniform.slice(0, 3)), [], "con pocos planos no se opina del ritmo");
});

test("entradas: la misma en todos los gráficos o en tres seguidos se avisa", () => {
  const same = [0, 1, 2, 3, 4].map(i => badge(`b${i}`, i * 70, { motion: "hero" }, { x: 20 + i * 12, y: 20, w: 10, h: 8 }));
  assert.deepEqual(rules(same), ["entrada-dominante", "entrada-repetida"]);
  const mixed = ["hero", "kpi", "panel", "cta", "soft"].map((motion, i) => badge(`b${i}`, i * 70, { motion }, { x: 20 + i * 12, y: 20, w: 10, h: 8 }));
  assert.deepEqual(rules(mixed), []);
});

test("salidas: más largas que la entrada, o inexistentes en un gráfico con capas que acaba antes", () => {
  assert.deepEqual(rules([badge("b", 0, { entrada: "fade", salida: "fade", duracionEntrada: 0.3, duracionSalida: 0.8 })]), ["salida-larga"]);
  assert.deepEqual(rules([badge("b", 0, { entrada: "fade", salida: "fade", duracionEntrada: 0.5, duracionSalida: 0.3 })]), []);

  const tail = video("v", 0, 300);
  const noExit = layered("fb", 0, [{ target: "titulo", preset: "rise" }]);
  assert.deepEqual(rules([tail, noExit]), ["sin-salida"]);
  assert.deepEqual(rules([tail, layered("fb", 0, [{ target: "titulo", preset: "rise", out: "fade" }])]), []);
  assert.deepEqual(rules([noExit]), [], "si dura hasta el final de la escena no hace falta salida");
  const slowOut = layered("fb", 0, [{ target: "titulo", preset: "fade", duration: 0.3, out: { preset: "fade", duration: 0.8 } }]);
  assert.deepEqual(rules([slowOut]), ["salida-larga"]);
});

test("capas: escalonado ausente o lento, movimiento lineal y rebote en varias capas", () => {
  assert.deepEqual(rules([layered("fb", 0, [{ target: "titulo", split: "word", stagger: 0, preset: "rise" }])]), ["sin-escalonado"]);
  assert.deepEqual(rules([layered("fb", 0, [{ target: "titulo", split: "word", stagger: 9, preset: "rise" }])]), ["escalonado-lento"]);
  assert.deepEqual(rules([layered("fb", 0, [{ target: "titulo", split: "word", stagger: 3, preset: "rise" }])]), []);

  const linear = layered("fb", 0, [{ target: "titulo", tracks: { x: [{ sec: 0, value: -20 }, { sec: 1, value: 0 }] } }]);
  assert.deepEqual(rules([linear]), ["curva-lineal"]);
  const held = layered("fb", 0, [{ target: "titulo", tracks: { x: [{ sec: 0, value: 0 }, { sec: 1, value: 0 }], scale: [{ sec: 0, value: 0.8, ease: "snap" }, { sec: 1, value: 1 }] } }]);
  assert.deepEqual(rules([held]), [], "un tramo que no cambia de valor no cuenta como lineal");

  const bouncy = layered("fb", 0, [{ target: "titulo", preset: "pop", ease: { spring: { damping: 6 } } }, { target: "sub", preset: "pop", ease: { spring: { damping: 7 } } }]);
  assert.deepEqual(rules([bouncy]), ["rebote"]);

  const boxLinear: Clip = { ...badge("b", 0), animations: { "transform.x": { keyframes: [{ frame: 0, value: 10 }, { frame: 20, value: 50 }] } } };
  assert.deepEqual(rules([boxLinear]), ["curva-lineal"]);
});

test("subtítulos: zona segura solo en vertical y longitud resumida en un aviso", () => {
  const caption = (id: string, y: number, nombre = "Hola a todos"): Clip => ({ id, type: "lowerthird", track: 3, startFrame: 0, durationFrames: 60,
    props: { nombre, _captionOfClipId: "v" }, transform: { x: 50, y, w: 80, h: 10, rotation: 0, opacity: 1, lockAspect: false } });
  assert.deepEqual(rules([caption("c", 92)], VERTICAL), ["zona-segura"]);
  assert.deepEqual(rules([caption("c", 75)], VERTICAL), []);
  assert.deepEqual(rules([caption("c", 92)], HD), [], "en horizontal no hay interfaz encima");
  const long = "una frase entera que nadie llega a leer en un reel";
  const issues = inspectCraft([caption("a", 75, long), caption("b", 75, long)], VERTICAL);
  assert.deepEqual(issues.map(i => [i.rule, i.clipId]), [["caption-larga", "escena"]]);
  assert.match(issues[0]!.message, /^2 subtítulo/);
});

test("composición: textos que se pisan, tramos sin novedad y música sobre la voz", () => {
  const a = badge("a", 0, {}, { x: 50, y: 50, w: 40, h: 12 });
  assert.deepEqual(rules([a, badge("b", 10, {}, { x: 55, y: 52, w: 40, h: 12 })]), ["solape-texto"]);
  assert.deepEqual(rules([a, badge("b", 10, {}, { x: 50, y: 80, w: 40, h: 12 })]), []);
  assert.deepEqual(rules([a, badge("b", 200, {}, { x: 50, y: 50, w: 40, h: 12 })]), [], "no coinciden en el tiempo");

  assert.deepEqual(rules([video("v", 0, 900)]), ["sin-novedad"]);
  assert.deepEqual(rules([video("v", 0, 900), badge("b1", 300), badge("b2", 620, {}, { x: 20, y: 20, w: 10, h: 8 })]), []);

  const music = (volume: number, duckLevel: number): Clip => ({ id: "m", type: "audio", track: 5, startFrame: 0, durationFrames: 300, props: { src: "/a.mp3", rolAudio: "musica", volume, duckLevel } });
  assert.deepEqual(rules([video("v", 0, 300), music(0.9, 0.8)]), ["musica-alta"]);
  assert.deepEqual(rules([video("v", 0, 300), music(0.9, 0.3)]), []);
  assert.deepEqual(rules([video("v", 0, 300, { muted: true }), music(0.9, 1)]), [], "sin voz no hay nada con lo que competir");
});

test("un montaje de plantilla acumula avisos y su versión corregida queda limpia; los umbrales se pueden cambiar", () => {
  const template: Clip[] = [
    ...[0, 1, 2, 3].map(i => video(`v${i}`, i * 90, 90)),
    ...[0, 1, 2, 3, 4].map(i => badge(`b${i}`, i * 70, { motion: "hero" })),
  ];
  const found = new Set(rules(template));
  for (const rule of ["ritmo-uniforme", "planos-iguales", "entrada-dominante", "entrada-repetida"]) assert.ok(found.has(rule), rule);
  assert.ok(inspectCraft(template, HD).every(i => i.level === "warning"), "la rúbrica orienta, no bloquea");

  let cursor = 0;
  const fixed: Clip[] = [
    ...[70, 130, 55, 105].map((d, i) => { const c = video(`v${i}`, cursor, d); cursor += d; return c; }),
    ...["hero", "kpi", "panel", "cta", "soft"].map((motion, i) => badge(`b${i}`, i * 70, { motion }, { x: 15 + i * 16, y: 20 + (i % 2) * 50, w: 12, h: 8 })),
  ];
  assert.deepEqual(rules(fixed), []);
  assert.deepEqual(inspectCraft(template, HD, { minShotVariation: 0, sameDurationFrames: -1, maxEntranceShare: 1, maxEntranceRun: 99 }).map(i => i.rule).filter(r => !r.startsWith("solape")), []);

  const many = Array.from({ length: 9 }, (_, i) => layered(`fb${i}`, i * 100, [{ target: "titulo", tracks: { x: [{ sec: 0, value: -20 }, { sec: 1, value: 0 }] } }], 300));
  const capped = inspectCraft(many, HD).filter(i => i.rule === "curva-lineal");
  assert.equal(capped.length, 5, "cuatro avisos y un resumen del resto");
  assert.match(capped[4]!.message, /5 aviso\(s\) más/);
});

test("proposalFindings: solo achaca a la IA los defectos que su propuesta introduce", async () => {
  const { proposalFindings } = await import("../src/editor/actions/agentLoop");
  const existing = layered("viejo", 0, [{ target: "titulo", tracks: { x: [{ sec: 0, value: -20 }, { sec: 1, value: 0 }] } }]);
  const before = [existing];
  assert.deepEqual(proposalFindings(before, before, HD), [], "sin cambios no hay nada que revisar");

  const added = layered("nuevo", 100, [{ target: "titulo", split: "word", stagger: 0, preset: "rise" }]);
  const findings = proposalFindings(before, [existing, added], HD);
  assert.equal(findings.length, 1);
  assert.match(findings[0]!, /^- nuevo: .*todas las unidades entran a la vez/);

  const broken: Clip = { ...badge("roto", 0), durationFrames: 3 };
  assert.match(proposalFindings(before, [existing, broken], HD).join("\n"), /roto: Tiempo inválido/);
  // Un aviso informativo del editor (HTML sin campos vinculados) no dispara una ronda de corrección.
  const clean = layered("limpio", 100, [{ target: "titulo", split: "word", stagger: 3, preset: "rise", out: "fade" }]);
  assert.deepEqual(proposalFindings(before, [existing, clean], HD), []);
});

test("transiciones: avisa cuando casi todos los cortes llevan una", () => {
  let cursor = 0;
  const shots = [70, 130, 55, 105, 80].map((d, i) => { const c = video(`v${i}`, cursor, d); cursor += d; return c; });
  const transition = (id: string, at: number): Clip => ({ id, type: "transition", track: 1, startFrame: at - 10, durationFrames: 20, props: { subtipo: "crossfade" } });
  assert.deepEqual(rules([...shots, transition("t1", 70)]), []);
  assert.deepEqual(rules([...shots, transition("t1", 70), transition("t2", 200), transition("t3", 255)]), ["muchas-transiciones"]);
});
