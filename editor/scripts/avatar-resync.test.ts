/**
 * Reajuste de la pantalla al ritmo de un avatar (sin ffmpeg ni Whisper).
 *   node --import tsx --test scripts/avatar-resync.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildResyncPlan, phraseAnchors, resyncFilterGraph, type ResyncWord } from "../server/avatarResync.js";

/** Palabras temporizadas a ritmo constante, con una pausa antes de cada frase (como al hablar). */
function speak(phrases: string[], secPerWord: number, pause: number): ResyncWord[] {
  const out: ResyncWord[] = [];
  let t = 0;
  for (const phrase of phrases) {
    phrase.split(" ").forEach((text, i) => {
      // Whisper carga la pausa previa en el `start` de la primera palabra; el `end` es bueno.
      const end = t + (i === 0 ? pause : 0) + secPerWord;
      out.push({ text, start: t, end });
      t = end;
    });
  }
  return out;
}

const phrases = [
  "Perfecto, lo que tenemos que hacer es entrar en ChatGPT",
  "Si no nos aparece le damos aquí a los tres puntitos",
  "Le podemos dar aquí a crear proyecto",
];

test("phraseAnchors: localiza cada frase aunque la transcripción cambie palabras", () => {
  const heard = speak([
    "Perfecto lo que tenemos que hacer es entrar en chat gpt",
    "Si no nos aparece pues le damos aquí a los tres puntitos",
    "Le podemos dar aquí a crear proyecto",
  ], 0.3, 0.4);
  const { times, coverage } = phraseAnchors(phrases, heard);
  assert.ok(times.every(t => t !== null));
  assert.ok(times[0]! < times[1]! && times[1]! < times[2]!);
  assert.ok(coverage > 0.9, `cobertura ${coverage}`);
});

test("buildResyncPlan: un avatar que habla un 25 % más rápido acelera la pantalla ×1,25 en cada tramo", () => {
  const original = speak(phrases, 0.4, 0.5);
  const avatar = original.map(w => ({ text: w.text, start: w.start / 1.25, end: w.end / 1.25 }));
  const last = original[original.length - 1]!.end;
  const plan = buildResyncPlan({
    phrases, originalWords: original, avatarWords: avatar,
    screenDuration: last + 5, avatarDuration: (last + 0.8) / 1.25,
  });
  assert.equal(plan.pieces.length, 3);
  assert.deepEqual(plan.unanchored, []);
  for (const p of plan.pieces) assert.ok(Math.abs(p.rate - 1.25) < 0.08, `tasa ${p.rate}`);
  // Los tramos son contiguos en las dos pistas y cubren el avatar entero.
  for (let i = 1; i < plan.pieces.length; i++) {
    assert.equal(plan.pieces[i]!.src[0], plan.pieces[i - 1]!.src[1]);
    assert.equal(plan.pieces[i]!.dst[0], plan.pieces[i - 1]!.dst[1]);
  }
  assert.equal(plan.pieces[0]!.dst[0], 0);
  assert.ok(Math.abs(plan.pieces[2]!.dst[1] - (last + 0.8) / 1.25) < 0.01);
});

test("buildResyncPlan: una frase que no se oye en el avatar se salta y su tramo se une al anterior", () => {
  const original = speak(phrases, 0.4, 0.5);
  const avatar = speak([phrases[0]!, "otra cosa totalmente distinta dicha", phrases[2]!], 0.3, 0.3);
  const plan = buildResyncPlan({ phrases, originalWords: original, avatarWords: avatar, screenDuration: 60, avatarDuration: 20 });
  assert.deepEqual(plan.unanchored, [1]);
  assert.equal(plan.pieces.length, 2);
});

test("resyncFilterGraph: un trim por tramo con su velocidad, pantalla recortada y recuadro redondeado", () => {
  const graph = resyncFilterGraph(
    [{ src: [0, 9], dst: [0, 6], rate: 1.5 }, { src: [9, 15], dst: [6, 12], rate: 1 }],
    { width: 1920, height: 1080, cropTop: 48, pip: { x: 1436, y: 792, width: 448, height: 252, radius: 24 } },
  );
  assert.match(graph, /\[0:v\]trim=start=0:end=9,setpts=\(PTS-STARTPTS\)\/1\.5\[s0\]/);
  assert.match(graph, /concat=n=2:v=1:a=0,fps=30,scale=1920:-2,crop=1920:1080:0:48\[bg\]/);
  assert.match(graph, /\[1:v\]fps=30,scale=448:252,format=yuva420p,geq=/);
  assert.match(graph, /overlay=1436:792:shortest=1\[v\]$/);
  const solo = resyncFilterGraph([{ src: [0, 9], dst: [0, 6], rate: 1.5 }], { width: 1920, height: 1080, cropTop: 0 });
  assert.match(solo, /crop=1920:1080:0:0\[v\]$/);
  assert.throws(() => resyncFilterGraph([], { width: 1920, height: 1080, cropTop: 0 }), /No hay tramos/);
});
