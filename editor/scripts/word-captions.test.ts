import { test } from "node:test";
import assert from "node:assert/strict";
import { wordsFromTokens, estimateWords, groupWords, markEmphasis } from "../src/utils/wordTiming";

test("wordsFromTokens: une trozos de palabra, pega la puntuación e ignora tokens especiales", () => {
  const words = wordsFromTokens([
    { tokens: [
      { text: "[_BEG_]", t0: 0, t1: 0 },
      { text: " Ed", t0: 10, t1: 30 }, { text: "ita", t0: 30, t1: 52 },
      { text: " con", t0: 55, t1: 70 },
      { text: " IA", t0: 72, t1: 98 }, { text: ".", t0: 98, t1: 100 },
      { text: "[_TT_50]", t0: 100, t1: 100 },
    ] },
    { tokens: [{ text: " Termina", t0: 160, t1: 200 }, { text: " a", t0: 195, t1: 210 }, { text: " mano", t0: 210, t1: 250 }, { text: " —", t0: 250, t1: 255 }] },
    {},
  ]);
  assert.deepEqual(words.map(w => w.text), ["Edita", "con", "IA.", "Termina", "a", "mano"]);
  assert.deepEqual([words[0]!.start, words[0]!.end], [0.1, 0.52]);
  assert.deepEqual([words[2]!.start, words[2]!.end], [0.72, 0.98], "el punto no alarga la palabra");
  assert.equal(words[3]!.end, 1.95, "una palabra no se solapa con la siguiente");
});

test("estimateWords: reparte la frase entre sus palabras según su longitud", () => {
  const words = estimateWords([{ inicio: 2, fin: 4, texto: "Hola  mundo cruel" }, { inicio: 5, fin: 5, texto: "" }]);
  assert.deepEqual(words.map(w => w.text), ["Hola", "mundo", "cruel"]);
  assert.equal(words[0]!.start, 2);
  assert.equal(words[2]!.end, 4);
  assert.ok(words[1]!.end - words[1]!.start > words[0]!.end - words[0]!.start, "la palabra más larga dura más");
});

test("groupWords: corta por pausas y puntuación antes que por número de palabras", () => {
  const w = (text: string, start: number, end: number) => ({ text, start, end });
  const words = [w("Esto", 0, 0.2), w("es", 0.2, 0.3), w("una", 0.3, 0.45), w("prueba.", 0.45, 0.9), w("Y", 0.95, 1), w("sigue", 1, 1.3),
    w("aquí", 2, 2.3), w("extraordinariamente", 2.3, 3), w("bien", 3, 3.2)];
  const groups = groupWords(words, { maxWords: 3, maxChars: 18 });
  assert.deepEqual(groups.map(g => g.words.map(x => x.text).join(" ")), ["Esto es una", "prueba.", "Y sigue", "aquí", "extraordinariamente", "bien"]);
  assert.deepEqual([groups[0]!.start, groups[0]!.end], [0, 0.45]);
  assert.deepEqual(groupWords(words, { maxWords: 1 }).length, 9);
  assert.deepEqual(groupWords([]), []);
});

test("markEmphasis: una palabra por grupo como mucho, cifras antes que mayúsculas", () => {
  const words = ["Ganamos", "un", "30%", "MÁS", "en", "2026", "sin", "hacer", "NADA"].map((text, i) => ({ text, start: i * 0.2, end: i * 0.2 + 0.2 }));
  const marked = markEmphasis(words, { maxWords: 3, maxChars: 40 });
  assert.deepEqual(marked.filter(w => w.emphasis).map(w => w.text), ["30%", "2026", "NADA"]);
  assert.equal(words.some(w => "emphasis" in w), false, "no muta la entrada");
});

test("generateWordCaptionClips: un clip por trozo de vídeo, con sus palabras y bien colocado tras recortes", async () => {
  const { generateWordCaptionClips, resyncCaptions, clipsToSrt } = await import("../src/editor/utils/captions");
  const { inspectTimeline } = await import("../src/registry/qualityChecks");
  const { validateClipProps } = await import("../src/registry/clipSchema");
  type Clip = import("../src/compositions/DynamicSequence").Clip;
  const words = ["Edita", "con", "IA.", "Termina", "a", "mano"].map((text, i) => ({ text, start: i, end: i + 0.8 }));
  // El vídeo original (6 s) partido en dos trozos tras quitar un silencio: 0–3 s y 3–6 s del archivo.
  const left: Clip = { id: "v1", type: "video", track: 0, startFrame: 0, durationFrames: 90, props: { src: "/uploads/a.mp4", startAt: 0 } };
  const right: Clip = { id: "v2", type: "video", track: 0, startFrame: 90, durationFrames: 90, props: { src: "/uploads/a.mp4", startAt: 3 } };

  const captions = generateWordCaptionClips([left, right], words, 3, { maxPalabras: 2 });
  assert.equal(captions.length, 2);
  const [a, b] = captions as [Clip, Clip];
  assert.deepEqual((a.props.words as { text: string }[]).map(w => w.text), ["Edita", "con", "IA."]);
  assert.deepEqual((b.props.words as { text: string }[]).map(w => w.text), ["Termina", "a", "mano"]);
  assert.deepEqual([a.type, a.props._captionOfClipId, a.startFrame, a.props._captionTimeOrigin], ["wordcaptions", "v1", 0, 0]);
  assert.deepEqual([b.startFrame, b.props._captionTimeOrigin, b.props.maxPalabras], [90, 3, 2]);
  assert.ok(a.transform && a.transform.y > 60, "nace en la franja central-baja");
  assert.deepEqual(inspectTimeline([left, right, ...captions]).filter(i => i.level === "error"), []);
  validateClipProps("wordcaptions", Object.fromEntries(Object.entries(a.props).filter(([k]) => !k.startsWith("_"))));

  // Recortar el segundo trozo por la izquierda (empieza en el segundo 4 del archivo): el subtítulo se ciñe a lo visible.
  const trimmed: Clip = { ...right, startFrame: 90, durationFrames: 60, props: { ...right.props, startAt: 4 } };
  const resynced = resyncCaptions([left, trimmed, a, b]).find(c => c.id === b.id)!;
  assert.deepEqual([resynced.startFrame, resynced.durationFrames, resynced.props._captionTimeOrigin], [90, 54, 4]);

  // A doble velocidad, el mismo tramo dura la mitad y el clip recuerda la velocidad.
  const fast: Clip = { ...left, durationFrames: 45, props: { ...left.props, playbackRate: 2 } };
  const sped = resyncCaptions([fast, a]).find(c => c.id === a.id)!;
  assert.deepEqual([sped.durationFrames, sped.props._captionRate], [42, 2]);

  // Un trozo sin palabras no genera subtítulo vacío.
  assert.equal(generateWordCaptionClips([{ ...left, props: { ...left.props, startAt: 100 } }], words).length, 0);

  // La exportación a SRT sale por grupos, en tiempos de la timeline.
  const srt = clipsToSrt([left, right, a, b]);
  assert.match(srt, /^1\n00:00:00,000 --> 00:00:01,800\nEdita con\n/);
  assert.match(srt, /00:00:03,000 --> 00:00:04,800\nTermina a\n/);
});

test("wordsFromTokens con DTW: el final de cada palabra sale de t_dtw y una pausa no se la traga la palabra anterior", () => {
  // Tokens reales de Whisper small con DTW alrededor de una pausa de 6,46 s a 8,30 s.
  const words = wordsFromTokens([
    { tokens: [
      { text: " más", t0: 602, t1: 640, t_dtw: 532 }, { text: " en", t0: 640, t1: 666, t_dtw: 546 },
      { text: " 20", t0: 666, t1: 730, t_dtw: 558 }, { text: "26", t0: 760, t1: 824, t_dtw: 628 }, { text: ".", t0: 824, t1: 828, t_dtw: 698 },
    ] },
    { tokens: [{ text: " Y", t0: 829, t1: 836, t_dtw: 840 }, { text: " lo", t0: 836, t1: 850, t_dtw: 848 }] },
  ]);
  assert.deepEqual(words.map(w => [w.text, w.start, w.end]), [["más", 0, 5.32], ["en", 5.32, 5.46], ["2026.", 5.46, 6.28], ["Y", 8.29, 8.4], ["lo", 8.4, 8.48]]);
  assert.ok(words[2]!.end < 6.46 && words[3]!.start > 8.2, "ninguna palabra invade la pausa");
});

test("zoom de vídeo: tramos por corte o suaves, que siguen a su trozo al partir y al quitar silencios", async () => {
  const { zoomAt, normalizeZooms, shiftZooms } = await import("../src/compositions/videoZoom");
  const { runTimelineTool } = await import("../src/editor/actions/timelineTools");
  const { computeSplitClip } = await import("../src/editor/actions/clipMutations");
  const { computeSilenceRemoval } = await import("../src/editor/utils/silenceRemoval");
  const { inspectCraft } = await import("../src/registry/craftRubric");
  type Clip = import("../src/compositions/DynamicSequence").Clip;
  type VideoZoom = import("../src/compositions/videoZoom").VideoZoom;

  const zooms = normalizeZooms([{ atSec: 1, durationSec: 2, scale: 1.2, x: 50, y: 35 }, { atSec: 5, durationSec: 2, style: "suave" }, { basura: true }], 300, 30);
  assert.deepEqual(zooms, [{ start: 30, end: 90, scale: 1.2, x: 50, y: 35, ramp: 0 }, { start: 150, end: 210, scale: 1.15, x: 50, y: 40, ramp: 6 }]);
  // Por corte: salta en el frame exacto. Suave: sube en 6 frames y baja antes de terminar.
  assert.deepEqual([zoomAt(zooms, 29).scale, zoomAt(zooms, 30).scale, zoomAt(zooms, 89).scale, zoomAt(zooms, 90).scale], [1, 1.2, 1.2, 1]);
  assert.deepEqual(zoomAt(zooms, 40), { scale: 1.2, x: 50, y: 35 });
  assert.ok(zoomAt(zooms, 152).scale > 1 && zoomAt(zooms, 152).scale < 1.15);
  assert.equal(zoomAt(zooms, 180).scale, 1.15);
  assert.ok(zoomAt(zooms, 208).scale < 1.15);
  assert.deepEqual(shiftZooms(zooms, -60, 100), [{ ...zooms[0], start: 0, end: 30 }, { ...zooms[1], start: 90, end: 100 }]);

  const video: Clip = { id: "v", type: "video", track: 0, startFrame: 0, durationFrames: 300, props: { src: "/uploads/a.mp4", startAt: 0 } };
  const withZoom = runTimelineTool("setVideoZoom", [video], { clipId: "v", zooms: [{ atSec: 1, durationSec: 2, scale: 1.2 }, { atSec: 6, durationSec: 2 }] }).clips;
  assert.throws(() => runTimelineTool("setVideoZoom", [{ ...video, type: "badge", props: {} }], { clipId: "v", zooms: [{ atSec: 0 }] }), /no es un vídeo/);

  // Partir en el segundo 5: el segundo zoom se va con la mitad derecha, recolocado.
  const split = computeSplitClip(withZoom, "v", 150)!.clips;
  const right = split.find(c => c.startFrame === 150)!;
  assert.deepEqual((right.props.zooms as VideoZoom[]).map(z => [z.start, z.end]), [[30, 90]]);

  // Quitar un silencio de 3 s a 4 s: el trozo de después conserva su zoom en el mismo instante del vídeo.
  const cut = computeSilenceRemoval(withZoom, "v", [{ fromF: 90, toF: 120 }]).clips.filter(c => c.type === "video");
  assert.equal(cut.length, 2);
  assert.deepEqual((cut[0]!.props.zooms as VideoZoom[]).map(z => [z.start, z.end]), [[30, 90]]);
  assert.deepEqual((cut[1]!.props.zooms as VideoZoom[]).map(z => [z.start, z.end]), [[60, 120]]);

  // Una toma larga sin nada más avisa; con punch-ins repartidos, no.
  const long: Clip = { ...video, durationFrames: 900 };
  assert.deepEqual(inspectCraft([long], { width: 1080, height: 1920 }).map(i => i.rule), ["sin-novedad"]);
  const punched = runTimelineTool("setVideoZoom", [long], { clipId: "v", zooms: [{ atSec: 9, durationSec: 4 }, { atSec: 19, durationSec: 4 }] }).clips;
  assert.deepEqual(inspectCraft(punched, { width: 1080, height: 1920 }).map(i => i.rule), []);
});

test("addSfx: el pico del efecto cae en el instante pedido y no hace bajar la música", async () => {
  const { runTimelineTool } = await import("../src/editor/actions/timelineTools");
  const { isVoiceActiveAtFrame } = await import("../src/compositions/audioMix");
  const { inspectTimeline } = await import("../src/registry/qualityChecks");
  // Whoosh: su pico está a 0,2 s del inicio del archivo → el clip empieza 6 frames antes del golpe.
  const whoosh = runTimelineTool("addSfx", [], { kind: "whoosh", atSec: 2 }).clips[0]!;
  assert.deepEqual([whoosh.type, whoosh.startFrame, whoosh.props.src, whoosh.props.rolAudio, whoosh.props.startAt], ["audio", 54, "/user-assets/sfx/whoosh.wav", "efecto", 0]);
  // Subida: termina justo en el golpe (pico a 1,5 s).
  assert.equal(runTimelineTool("addSfx", [], { kind: "riser", atSec: 5 }).clips[0]!.startFrame, 105);
  // Si el efecto empezaría antes del inicio de la timeline, se recorta su principio y el pico sigue en su sitio.
  const early = runTimelineTool("addSfx", [], { kind: "riser", atSec: 1 }).clips[0]!;
  assert.deepEqual([early.startFrame, early.props.startAt], [0, 0.5]);
  assert.throws(() => runTimelineTool("addSfx", [], { kind: "inventado", atSec: 1 }));
  assert.deepEqual(inspectTimeline([whoosh]).filter(i => i.level === "error"), []);
  assert.equal(isVoiceActiveAtFrame([whoosh], 60), false, "un efecto no cuenta como voz");
  assert.equal(isVoiceActiveAtFrame([{ ...whoosh, props: { ...whoosh.props, rolAudio: "normal" } }], 60), true);
});

test("beatsFromEnvelope: tempo y fase de un pulso regular, sin confundirlo con medio tempo ni derivar", async () => {
  const { beatsFromEnvelope } = await import("../server/beatService.js");
  const step = 128 / 11025;
  const make = (bpm: number, phaseSec: number, seconds: number) => {
    const flux = new Float32Array(Math.round(seconds / step));
    for (let t = phaseSec; t < seconds; t += 60 / bpm) flux[Math.round(t / step)] = 1;
    return flux;
  };
  for (const [bpm, phase] of [[120, 0.37], [90, 0.1], [128, 0.25]] as const) {
    const result = beatsFromEnvelope(make(bpm, phase, 30), step);
    assert.ok(Math.abs(result.bpm - bpm) < 0.6, `${bpm} BPM → ${result.bpm}`);
    const period = 60 / bpm;
    const worst = Math.max(...result.beats.map(t => { const k = Math.round((t - phase) / period); return Math.abs(t - (phase + k * period)); }));
    assert.ok(worst < 0.034, `a ${bpm} BPM ningún golpe se aleja más de un frame (${(worst * 1000).toFixed(0)} ms)`);
    assert.ok(result.confidence > 0.5);
  }
  assert.deepEqual(beatsFromEnvelope(new Float32Array(10), step), { bpm: 0, beats: [], confidence: 0 });
  assert.equal(beatsFromEnvelope(new Float32Array(4000), step).beats.length, 0, "silencio: sin golpes");
});
