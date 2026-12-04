import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { Clip } from "../src/compositions/DynamicSequence";
import { runTimelineTool } from "../src/editor/actions/timelineTools";
import { createEditProposal, applyEditProposal } from "../src/editor/actions/editProposal";
import { inspectTimeline } from "../src/registry/qualityChecks";
import { MIN_CLIP_FRAMES } from "../src/editor/utils/constants";
import { skillContextBlock, exportSkillsPayload, parseSkillsImport, mergeSkills, type Skill } from "../src/registry/skills";
import { textLengthFactor } from "../src/components/motion/motionLayout";
import { emptyRowFieldRow, moveRowFieldRow, parseRowField, serializeRowField } from "../src/editor/utils/rowFields";
import { insertTransitionAtCut, resyncTransitions } from "../src/editor/utils/clipTransitions";
import { duplicateScene, flattenScenesForExport } from "../src/editor/utils/scenes";
import { generateCaptionClips, resyncCaptions, clipsToSrt, clipsToVtt } from "../src/editor/utils/captions";
import { buildSeparatedAudioClip, resyncSeparatedAudio, removeClipsWithRipple, applyClipPatchesWithRipple, applyTrimWithRipple } from "../src/editor/utils/timelineExtras";
import { shiftAnimations } from "../src/editor/utils/keyframes";
import { computeSplitClip } from "../src/editor/actions/clipMutations";
import { parseLoudnormMeasurement, cleanupPartialRender } from "../server/ffmpegUtils.js";
import { classifyAiError, httpStatusForAiError, isAuthErrorMessage } from "../server/aiErrors.js";
import { lockKeyFor, tryAcquireScope, releaseScope } from "../server/scopedLock.js";
import { applyCatalogRef } from "../server/aiGenerateService.js";
import { professionalPacks } from "../src/elements/professionalCatalog";
import { computeSilenceRemoval } from "../src/editor/utils/silenceRemoval";
import { withAiRun, accumulateRunTokens, MAX_TOKENS_PER_RUN, __forceRunAgeForTest } from "../server/aiExecution.js";
import { parseAiContext, serializeAiContext } from "../src/registry/creativeProfile";
import { parseBars } from "../src/utils/parseStructuredData";
import { parseLines } from "../src/utils/parseLines";

const badge = (patch: Partial<Clip> = {}): Clip => ({ id: "badge", type: "badge", track: 2, startFrame: 0, durationFrames: 180, props: { texto: "Original" }, ...patch });
test("locked clips reject props, deletion and ripple side effects", () => {
  const locked = badge({ locked: true });
  assert.throws(() => runTimelineTool("setClipProps", [locked], { clipId: locked.id, props: { texto: "Nuevo" } }), /bloqueado/);
  assert.throws(() => runTimelineTool("deleteClip", [locked], { clipId: locked.id }), /bloqueado/);
  // Borrar un clip DESBLOQUEADO con ripple, con un clip bloqueado más adelante en la
  // misma pista, ya NO debe fallar (T01): antes, el ripple movía el bloqueado como
  // efecto secundario y este mismo guard lo detectaba y abortaba TODA la operación —
  // ahora el ripple protege al bloqueado en origen (no lo mueve nunca), así que la
  // operación se completa con normalidad y el bloqueado se queda exactamente donde estaba.
  const rippleResult = runTimelineTool("deleteClip", [badge({ id: "first" }), { ...locked, startFrame: 180 }], { clipId: "first", ripple: true });
  const stillLocked = rippleResult.clips.find(c => c.id === locked.id)!;
  assert.equal(stillLocked.startFrame, 180, "el clip bloqueado no debe moverse por el ripple del borrado");
});
test("invalid props and empty mutations are rejected", () => {
  for (const props of [{ texto: {} }, { invented: "value" }]) assert.throws(() => runTimelineTool("addClip", [], { type: "badge", startSec: 0, durationSec: 2, props }));
  assert.throws(() => runTimelineTool("setClipProps", [badge()], { clipId: "badge", props: { texto: "Original" } }), /cambios/);
});
test("audio and accelerated video splits preserve source continuity", () => {
  for (const [type, rate] of [["audio", 1], ["video", 2]] as const) {
    const clip = badge({ type, durationFrames: 300, props: { startAt: 3, playbackRate: rate } });
    const result = runTimelineTool("splitClip", [clip], { clipId: clip.id, atSec: 5 });
    assert.equal(result.clips[1].props.startAt, 3 + 5 * rate);
    assert.equal(clip.props.startAt, 3);
  }
  assert.throws(() => runTimelineTool("splitClip", [badge()], { clipId: "badge", atSec: 0.1 }));
});
test("transitions are exempt from the 1s minimum but regular clips are not", () => {
  const transition: Clip = { id: "t1", type: "transition", track: 1, startFrame: 0, durationFrames: 20, props: { subtipo: "fade", color: "#000000" } };
  assert.equal(inspectTimeline([transition]).filter(i => i.level === "error").length, 0);
  const shortBadge = badge({ durationFrames: MIN_CLIP_FRAMES - 1 });
  assert.ok(inspectTimeline([shortBadge]).some(i => i.level === "error" && /mínima/.test(i.message)));
  const zeroTransition: Clip = { ...transition, durationFrames: 0 };
  assert.ok(inspectTimeline([zeroTransition]).some(i => i.level === "error"));
});
test("skillContextBlock includes hidden instructions even though the user never sees them in the brief field", () => {
  assert.equal(skillContextBlock(null), "");
  const skill: Skill = { id: "s1", name: "Curso sobrio", icon: "🎓", brief: "Tono formativo.", hiddenInstructions: "Nunca uses emojis ni colores saturados.", source: "user" };
  const block = skillContextBlock(skill);
  assert.match(block, /Curso sobrio/);
  assert.match(block, /Tono formativo\./);
  assert.match(block, /Nunca uses emojis/);
});
test("searchDesignCatalog finds templates by intent and addFromCatalog materializes them with real content", () => {
  const found = runTimelineTool("searchDesignCatalog", [], { query: "cifra grafico", format: "vertical" });
  assert.ok(found.readOnly);
  const packs = found.data as { id: string; clipType: string; tags?: string[] }[];
  assert.ok(packs.length > 0);
  assert.ok(packs.every(p => p.tags?.includes("vertical")));
  const pack = packs.find(p => p.clipType === "barchart")!;
  assert.ok(pack, "expected a barchart template to match 'cifra grafico'");

  const added = runTimelineTool("addFromCatalog", [], {
    packId: pack.id, startSec: 2, content: { datos: "Real A|10\nReal B|90" },
  });
  const clip = added.clips.find(c => c.id === added.focusId)!;
  assert.equal(clip.type, "barchart");
  assert.equal(clip.props.datos, "Real A|10\nReal B|90");
  assert.equal(clip.startFrame, 60);
  assert.ok(clip.transform, "template transform should be applied");

  assert.throws(() => runTimelineTool("addFromCatalog", [], { packId: "nope", startSec: 0 }), /No existe ninguna plantilla/);
});
test("an existing transition clip no longer blocks unrelated AI tool calls", () => {
  const transition: Clip = { id: "t1", type: "transition", track: 1, startFrame: 100, durationFrames: 20, props: { subtipo: "fade", color: "#000000" } };
  const other = badge({ id: "other" });
  // Antes: cualquier tool sobre `other` fallaba porque runTimelineTool revisaba
  // TODOS los clips del resultado, incluida la transición de 20 frames ajena.
  const result = runTimelineTool("setClipProps", [other, transition], { clipId: "other", props: { texto: "Nuevo" } });
  assert.equal(result.clips.find(c => c.id === "other")!.props.texto, "Nuevo");
  assert.equal(result.clips.find(c => c.id === "t1")!.durationFrames, 20);
});
test("the legacy single-turn plan documents the design catalog (searchDesignCatalog can't round-trip there)", async () => {
  const { DESIGN_CATALOG_DOC, DESIGN_CATALOG_NOTE } = await import("../server/directorService.js");
  assert.match(DESIGN_CATALOG_DOC, /sys-pro-barchart-vertical/);
  assert.match(DESIGN_CATALOG_NOTE, /addFromCatalog/);
  assert.match(DESIGN_CATALOG_NOTE, /NO llames a searchDesignCatalog/);
});
test("textLengthFactor keeps short catalog example text at full size and shrinks long real content", () => {
  assert.equal(textLengthFactor("Una idea que merece atención", 30), 1);
  assert.equal(textLengthFactor(undefined, 30), 1);
  const factor = textLengthFactor("Cómo multiplicar tus ventas sin aumentar tu presupuesto de publicidad", 30);
  assert.ok(factor < 1 && factor > 0.55, `expected a shrink factor between 0.55 and 1, got ${factor}`);
  assert.equal(textLengthFactor("x".repeat(10_000), 30, 0.55), 0.55);
});
test("pickFocusFrames samples inside the changed clips instead of the whole scene (T05 / D08)", async () => {
  const { pickFocusFrames } = await import("../server/qualityService.js");
  // Clip nuevo insertado en el segundo 45 de una escena de 3 minutos (5400 frames):
  // inicio/medio/final de la escena entera no cae dentro de ese clip.
  const total = 5400;
  const focusClip = { startFrame: 1350, durationFrames: 180 }; // 45s, dura 6s
  const frames = pickFocusFrames([focusClip], total);
  assert.ok(frames.length > 0);
  for (const f of frames) {
    assert.ok(f >= focusClip.startFrame && f < focusClip.startFrame + focusClip.durationFrames,
      `frame ${f} cae fuera del clip [${focusClip.startFrame}, ${focusClip.startFrame + focusClip.durationFrames})`);
  }
  // Dos clips que se solapan (título + lista de composeGraphicScene) fusionan su rango.
  const overlapping = pickFocusFrames([{ startFrame: 0, durationFrames: 90 }, { startFrame: 30, durationFrames: 120 }], 300);
  assert.ok(overlapping.every(f => f >= 0 && f < 150));
  // Sin clips de interés: no revienta, devuelve un array (vacío) en vez de lanzar.
  assert.deepEqual(pickFocusFrames([], total), []);
});
test("row field editor round-trips to the exact string format the render-side parsers already consume", () => {
  const barColumns = [{ key: "etiqueta", label: "Etiqueta" }, { key: "valor", label: "Valor", type: "number" as const }, { key: "color", label: "Color", type: "color" as const }];
  const barsRaw = "Enero|45\nFebrero|62|#22D3EE";
  const rows = parseRowField(barsRaw, barColumns);
  assert.deepEqual(rows, [
    { etiqueta: "Enero", valor: "45", color: "" },
    { etiqueta: "Febrero", valor: "62", color: "#22D3EE" },
  ]);
  const serialized = serializeRowField(rows, barColumns);
  assert.equal(serialized, barsRaw);
  // El resultado sigue siendo exactamente lo que parseBars (el parser de render) espera.
  assert.deepEqual(parseBars(serialized), [
    { label: "Enero", value: 45, color: undefined },
    { label: "Febrero", value: 62, color: "#22D3EE" },
  ]);

  // Añadir/quitar/reordenar filas.
  const withNew = [...rows, emptyRowFieldRow(barColumns)];
  assert.equal(serializeRowField(withNew, barColumns), barsRaw); // fila vacía al final no deja basura ("|" colgando)
  const reordered = moveRowFieldRow(rows, 1, -1);
  assert.equal(serializeRowField(reordered, barColumns), "Febrero|62|#22D3EE\nEnero|45");
  assert.deepEqual(moveRowFieldRow(rows, 0, -1), rows); // no se puede subir más la primera fila

  // Campo de una sola columna (bulletlist/steps/pricing/modulecard): sin "|".
  const lineColumns = [{ key: "texto", label: "Punto" }];
  const linesRaw = "Escucha\nPregunta\nCierra";
  const lineRows = parseRowField(linesRaw, lineColumns);
  assert.deepEqual(lineRows, [{ texto: "Escucha" }, { texto: "Pregunta" }, { texto: "Cierra" }]);
  const serializedLines = serializeRowField(lineRows, lineColumns);
  assert.equal(serializedLines, linesRaw);
  assert.deepEqual(parseLines(serializedLines), ["Escucha", "Pregunta", "Cierra"]);
});
test("transitions stay linked to their cut point after a neighbor moves, and never delete themselves (T08)", () => {
  const left: Clip = { id: "a", type: "video", track: 0, startFrame: 0, durationFrames: 90, props: { src: "a.mp4" } };
  const right: Clip = { id: "b", type: "video", track: 0, startFrame: 90, durationFrames: 90, props: { src: "b.mp4" } };
  const withTransition = insertTransitionAtCut([left, right], "a", "fade", "after");
  assert.ok(withTransition);
  const transition = withTransition!.find(c => c.type === "transition")!;
  assert.equal(transition.props._leftClipId, "a");
  assert.equal(transition.props._rightClipId, "b");
  assert.equal(transition.startFrame, 90 - Math.floor(transition.durationFrames / 2));

  // "b" se desplaza (p.ej. tras recortar "a" y arrastrar) — la transición debe seguir el nuevo corte.
  const moved = withTransition!.map(c => (c.id === "b" ? { ...c, startFrame: 120 } : c));
  const resynced = resyncTransitions(moved);
  const movedTransition = resynced.find(c => c.type === "transition")!;
  const expectedCut = Math.round((left.startFrame + left.durationFrames + 120) / 2);
  assert.equal(movedTransition.startFrame, expectedCut - Math.floor(movedTransition.durationFrames / 2));
  assert.notEqual(movedTransition.startFrame, transition.startFrame);

  // Se borra un clip vinculado: la transición NUNCA se autoborra, se queda donde estaba.
  const withoutB = resynced.filter(c => c.id !== "b");
  const afterDelete = resyncTransitions(withoutB);
  assert.equal(afterDelete.filter(c => c.type === "transition").length, 1);
  assert.equal(afterDelete.find(c => c.type === "transition")!.startFrame, movedTransition.startFrame);

  // No-op: si nada cambió, devuelve la MISMA referencia (evita renders de más).
  assert.equal(resyncTransitions(resynced), resynced);
});
test("duplicateScene clones clips with fresh ids and remaps transition links (T08)", () => {
  const left: Clip = { id: "a", type: "video", track: 0, startFrame: 0, durationFrames: 90, props: { src: "a.mp4" } };
  const right: Clip = { id: "b", type: "video", track: 0, startFrame: 90, durationFrames: 90, props: { src: "b.mp4" } };
  const transition: Clip = { id: "t", type: "transition", track: 1, startFrame: 80, durationFrames: 20, props: { subtipo: "fade", _leftClipId: "a", _rightClipId: "b" } };
  const scene = { id: "scene-1", name: "Escena A", clips: [left, right, transition] };

  const copy = duplicateScene(scene);
  assert.notEqual(copy.id, scene.id);
  assert.equal(copy.name, "Escena A (copia)");
  assert.equal(copy.clips.length, 3);

  // IDs nuevos, sin colisión con el original.
  const originalIds = new Set(scene.clips.map(c => c.id));
  assert.ok(copy.clips.every(c => !originalIds.has(c.id)));

  // La transición copiada apunta a los IDs NUEVOS de sus vecinos copiados, no a los originales.
  const copiedTransition = copy.clips.find(c => c.type === "transition")!;
  const copiedLeft = copy.clips.find(c => c.props.src === "a.mp4")!;
  const copiedRight = copy.clips.find(c => c.props.src === "b.mp4")!;
  assert.equal(copiedTransition.props._leftClipId, copiedLeft.id);
  assert.equal(copiedTransition.props._rightClipId, copiedRight.id);

  // El original queda intacto.
  assert.equal(scene.clips[2]!.props._leftClipId, "a");
});

test("flattenScenesForExport: concatena escenas en una timeline continua, desplazando cada una tras la anterior y remapeando vínculos internos (T08/T11 — exportar Todo el proyecto)", () => {
  const sceneA = {
    id: "s1", name: "Intro",
    clips: [
      { id: "a", type: "video", track: 0, startFrame: 0, durationFrames: 90, props: { src: "a.mp4" } } as Clip,
    ],
  };
  const sceneB = {
    id: "s2", name: "Cuerpo",
    clips: [
      { id: "b", type: "video", track: 0, startFrame: 0, durationFrames: 60, props: { src: "b.mp4" } } as Clip,
      { id: "audio", type: "audio", track: 5, startFrame: 0, durationFrames: 60, props: { _fromVideoId: "b" } } as Clip,
    ],
  };
  const flat = flattenScenesForExport([sceneA, sceneB]);
  assert.equal(flat.length, 3);

  // Escena A empieza en 0, sin cambios.
  const clipA = flat.find(c => c.props.src === "a.mp4")!;
  assert.equal(clipA.startFrame, 0);

  // Escena B se desplaza justo después de que termina A (90 frames).
  const clipB = flat.find(c => c.props.src === "b.mp4")!;
  assert.equal(clipB.startFrame, 90);
  const audioB = flat.find(c => c.type === "audio")!;
  assert.equal(audioB.startFrame, 90);

  // El vínculo audio→vídeo dentro de la escena B se remapea al ID nuevo de "b", no al original.
  assert.equal(audioB.props._fromVideoId, clipB.id);
  assert.notEqual(clipB.id, "b"); // prefijado por escena, sin colisión entre escenas

  // Escenas originales intactas (no muta la entrada).
  assert.equal(sceneA.clips[0]!.startFrame, 0);
  assert.equal(sceneB.clips[0]!.startFrame, 0);

  // Caso base: una sola escena vacía no rompe nada (offset se queda en 0).
  assert.deepEqual(flattenScenesForExport([{ id: "s0", name: "Vacía", clips: [] }]), []);
});

test("captions stay linked to their source video and retime on move/trim/speed, never deleting themselves (T09)", () => {
  const [caption] = generateCaptionClips([{ inicio: 10, fin: 12, texto: "Hola" }], "overlay", 0, 0, 3, "vid1");
  assert.ok(caption);
  assert.equal(caption!.props._captionOfClipId, "vid1");
  assert.equal(caption!.props._captionSourceStart, 10);
  assert.equal(caption!.props._captionSourceEnd, 12);
  assert.equal(caption!.startFrame, 300); // 10s * 30fps
  assert.equal(caption!.durationFrames, 60); // 2s * 30fps

  const video: Clip = { id: "vid1", type: "video", track: 0, startFrame: 0, durationFrames: 600, props: { src: "a.mp4", startAt: 0, playbackRate: 1 } };
  // Generar y resincronizar sin tocar nada da la MISMA posición (confirma que
  // la fórmula de resync coincide con la de generación).
  assert.deepEqual(resyncCaptions([video, caption!]).find(c => c.id === caption!.id), caption);

  // El vídeo se mueve 5s más tarde en la timeline: el subtítulo debe seguirlo.
  const moved = resyncCaptions([{ ...video, startFrame: 150 }, caption!]);
  assert.equal(moved.find(c => c.id === caption!.id)!.startFrame, 450);

  // Se recorta el inicio del vídeo (avanza el startAt 2s): el subtítulo se adelanta con él.
  const trimmed = resyncCaptions([{ ...video, props: { ...video.props, startAt: 2 } }, caption!]);
  assert.equal(trimmed.find(c => c.id === caption!.id)!.startFrame, 240);

  // El vídeo pasa a reproducirse a 2x: el hueco de tiempo se comprime a la mitad.
  const fast = resyncCaptions([{ ...video, props: { ...video.props, playbackRate: 2 } }, caption!]);
  const fastCaption = fast.find(c => c.id === caption!.id)!;
  assert.equal(fastCaption.startFrame, 150);
  assert.equal(fastCaption.durationFrames, 30);

  // Se borra el vídeo vinculado: el subtítulo NUNCA se autoborra.
  const withoutVideo = resyncCaptions([caption!]);
  assert.equal(withoutVideo.length, 1);
  assert.equal(withoutVideo[0]!.startFrame, caption!.startFrame);
});
test("clipsToSrt/clipsToVtt export lowerthird+overlay clips as real subtitles, ignore other clips and empty text (T09)", () => {
  const clips = [
    { type: "overlay", startFrame: 60, durationFrames: 90, props: { texto: "Segundo bloque" } },
    { type: "lowerthird", startFrame: 0, durationFrames: 30, props: { nombre: "Primer bloque" } },
    { type: "text", startFrame: 0, durationFrames: 30, props: { titulo: "No es subtítulo" } },
    { type: "overlay", startFrame: 200, durationFrames: 30, props: { texto: "  " } }, // texto vacío tras trim → se omite
  ] as Parameters<typeof clipsToSrt>[0];

  const srt = clipsToSrt(clips);
  assert.equal(srt, [
    "1\n00:00:00,000 --> 00:00:01,000\nPrimer bloque\n",
    "2\n00:00:02,000 --> 00:00:05,000\nSegundo bloque\n",
  ].join("\n"));

  const vtt = clipsToVtt(clips);
  assert.equal(vtt, [
    "WEBVTT\n",
    "00:00:00.000 --> 00:00:01.000\nPrimer bloque\n",
    "00:00:02.000 --> 00:00:05.000\nSegundo bloque\n",
  ].join("\n"));

  assert.equal(clipsToSrt([]), "");
  assert.equal(clipsToVtt([]), "WEBVTT\n\n");
});
test("parseLoudnormMeasurement reads ffmpeg's loudnorm JSON and computes the static gain to reach the target (T09)", () => {
  const stderr = [
    "[Parsed_loudnorm_0 @ 0x600002a0c000] ",
    "{",
    '\t"input_i" : "-23.00",',
    '\t"input_tp" : "-3.00",',
    '\t"input_lra" : "1.90",',
    '\t"input_thresh" : "-33.30",',
    '\t"output_i" : "-16.01",',
    '\t"output_tp" : "-1.50",',
    '\t"output_lra" : "1.90",',
    '\t"output_thresh" : "-26.31",',
    '\t"normalization_type" : "dynamic",',
    '\t"target_offset" : "0.01"',
    "}",
  ].join("\n");

  const result = parseLoudnormMeasurement(stderr, -16);
  assert.equal(result.inputLufs, -23);
  assert.equal(result.targetLufs, -16);
  assert.equal(result.gainDb, 7); // -16 - (-23)
  assert.ok(Math.abs(result.gainFactor - Math.pow(10, 7 / 20)) < 1e-9);

  assert.throws(() => parseLoudnormMeasurement("sin datos de loudnorm aquí", -16), /no devolvió datos/);
  assert.throws(() => parseLoudnormMeasurement('{"input_i": "-70.5"}', -16), /demasiado silenciosa/);
});
test("parseAiContext/serializeAiContext round-trip the audience/tone header without breaking plain free text (T02)", () => {
  // Proyectos existentes sin cabecera: todo el string son notas libres, sin romper nada.
  const legacy = parseAiContext("Marca X, tono cercano, siempre en español.");
  assert.deepEqual(legacy.profile, {});
  assert.equal(legacy.notes, "Marca X, tono cercano, siempre en español.");

  const serialized = serializeAiContext({ audiencia: "Emprendedores B2B", tono: "Profesional" }, "Evitar jerga técnica.");
  assert.equal(serialized, "Audiencia: Emprendedores B2B\nTono: Profesional\n---\nEvitar jerga técnica.");

  const parsedBack = parseAiContext(serialized);
  assert.deepEqual(parsedBack.profile, { audiencia: "Emprendedores B2B", tono: "Profesional" });
  assert.equal(parsedBack.notes, "Evitar jerga técnica.");

  // Sin audiencia/tono no se antepone cabecera vacía — se queda como notas libres.
  assert.equal(serializeAiContext({}, "solo notas"), "solo notas");

  // Solo uno de los dos campos también genera cabecera (el otro vacío pero explícito).
  const onlyTone = serializeAiContext({ tono: "Divertido" }, "");
  assert.equal(onlyTone, "Audiencia: \nTono: Divertido\n---\n");
  assert.deepEqual(parseAiContext(onlyTone).profile, { tono: "Divertido" });
});
test("withAiRun cuts off a session once accumulated token usage reaches the budget (T12)", async () => {
  const runId = `test-token-budget-${crypto.randomUUID()}`;

  // Primera llamada: el presupuesto empieza en 0, se permite, y deja la sesión justo
  // en el límite (una llamada real con prompt+contexto grande puede consumir esto de
  // una vez — el límite protege contra ACUMULADO, no exige muchos pasos).
  const first = await withAiRun(runId, "chat", async () => {
    accumulateRunTokens({ inputTokens: Math.floor(MAX_TOKENS_PER_RUN * 0.7), outputTokens: Math.floor(MAX_TOKENS_PER_RUN * 0.35), costUsd: null });
    return "ok";
  });
  assert.equal(first, "ok");

  // Segunda llamada de la MISMA sesión: ya se pasó del presupuesto acumulado →
  // se corta ANTES de ejecutar work() (nunca llega a llamar al LLM otra vez).
  let workRan = false;
  await assert.rejects(
    () => withAiRun(runId, "chat", async () => { workRan = true; return "no debería llegar aquí"; }),
    /presupuesto de tokens/,
  );
  assert.equal(workRan, false, "no debe ejecutar el turno si ya se superó el presupuesto");

  // Una sesión NUEVA (id distinto) no hereda el presupuesto agotado de otra.
  const fresh = await withAiRun(`test-token-budget-${crypto.randomUUID()}`, "chat", async () => "ok nuevo");
  assert.equal(fresh, "ok nuevo");
});
test("withAiRun rejects a stale runId after eviction instead of silently starting a new session with another route (T12 item 4)", async () => {
  const runId = `test-expiry-${crypto.randomUUID()}`;
  const first = await withAiRun(runId, "chat", async () => "ok primero");
  assert.equal(first, "ok primero");

  // Simula que pasaron más de 15 min entre pasos del bucle agéntico (p.ej. el
  // cliente tardó en ejecutar una tool lenta antes de reenviar el tool_result).
  __forceRunAgeForTest(runId, 16 * 60_000);

  let workRan = false;
  await assert.rejects(
    () => withAiRun(runId, "chat", async () => { workRan = true; return "no debería ejecutarse"; }),
    /caducó/,
  );
  assert.equal(workRan, false, "no debe crear una sesión nueva en silencio ni ejecutar el turno");

  // Un id que NUNCA se usó (no está en la lista de expirados) sigue funcionando normal.
  const fresh = await withAiRun(`test-expiry-${crypto.randomUUID()}`, "chat", async () => "ok nuevo");
  assert.equal(fresh, "ok nuevo");
});
test("separated audio stays linked to its source video and retimes on move/trim/speed, never deleting itself (T08)", () => {
  const video: Clip = { id: "vid1", type: "video", track: 0, startFrame: 0, durationFrames: 600, props: { src: "a.mp4", startAt: 0, playbackRate: 1 } };
  const pair = buildSeparatedAudioClip(video, 6);
  assert.ok(pair);
  const { video: updatedVideo, audio } = pair!;
  assert.equal(updatedVideo.props._linkedAudioId, audio.id);
  assert.equal(audio.props._fromVideoId, "vid1");
  assert.equal(audio.props._audioSourceStart, 0);
  assert.equal(audio.props._audioSourceEnd, 20); // 600 frames / 30fps
  assert.equal(audio.startFrame, 0);
  assert.equal(audio.durationFrames, 600);

  // Resincronizar sin tocar nada da la MISMA posición (confirma que la fórmula de
  // resync coincide con la de creación).
  assert.deepEqual(resyncSeparatedAudio([updatedVideo, audio]).find(c => c.id === audio.id), audio);

  // El vídeo se mueve 5s más tarde: el audio separado debe seguirlo.
  const moved = resyncSeparatedAudio([{ ...updatedVideo, startFrame: 150 }, audio]);
  assert.equal(moved.find(c => c.id === audio.id)!.startFrame, 150);

  // Se recorta el inicio del vídeo (avanza el startAt 2s): el audio se adelanta con él
  // (clamp a 0 porque el desplazamiento resultante sería negativo).
  const trimmed = resyncSeparatedAudio([{ ...updatedVideo, props: { ...updatedVideo.props, startAt: 2 } }, audio]);
  assert.equal(trimmed.find(c => c.id === audio.id)!.startFrame, 0);

  // El vídeo pasa a reproducirse a 2x: el audio se comprime a la mitad.
  const fast = resyncSeparatedAudio([{ ...updatedVideo, props: { ...updatedVideo.props, playbackRate: 2 } }, audio]);
  const fastAudio = fast.find(c => c.id === audio.id)!;
  assert.equal(fastAudio.startFrame, 0);
  assert.equal(fastAudio.durationFrames, 300);

  // Se borra el vídeo vinculado: el audio NUNCA se autoborra.
  const withoutVideo = resyncSeparatedAudio([audio]);
  assert.equal(withoutVideo.length, 1);
  assert.equal(withoutVideo[0]!.startFrame, audio.startFrame);
});
test("scoped lock lets different projects proceed concurrently while the same scope queues (T05)", () => {
  const scopeA = `test-lock-a-${crypto.randomUUID()}`;
  const scopeB = `test-lock-b-${crypto.randomUUID()}`;
  const keyA = lockKeyFor(scopeA);
  const keyB = lockKeyFor(scopeB);

  assert.equal(tryAcquireScope(keyA), true, "primer scope A se adquiere");
  // Un segundo review del MISMO proyecto/escena sigue chocando (comportamiento
  // deliberado, no un bug: evita saturar el mismo pipeline de render).
  assert.equal(tryAcquireScope(keyA), false, "un segundo intento del MISMO scope debe fallar");
  // Pero un proyecto DISTINTO no se ve bloqueado por el otro (el hallazgo real de T05:
  // antes esto habría chocado con "Ya se está comprobando otro render").
  assert.equal(tryAcquireScope(keyB), true, "un scope DISTINTO no debe bloquearse por A");

  releaseScope(keyA);
  assert.equal(tryAcquireScope(keyA), true, "tras liberar A, un nuevo intento debe poder adquirirlo");

  releaseScope(keyA);
  releaseScope(keyB);

  // Sin scope (llamador antiguo/sin identificar) cae a una clave global compartida —
  // mismo comportamiento restrictivo que antes de este fix, no una regresión.
  assert.equal(lockKeyFor(undefined), lockKeyFor(""));
  assert.notEqual(lockKeyFor("proyecto-x"), lockKeyFor(undefined));
});
test("shiftAnimations offsets every channel's keyframe frame, no-ops on delta 0 or missing animations (T01)", () => {
  const anims = {
    "transform.opacity": { keyframes: [{ frame: 0, value: 0 }, { frame: 30, value: 1 }] },
    "transform.x": { keyframes: [{ frame: 10, value: 50, easing: "ease-out" as const }] },
  };
  const shifted = shiftAnimations(anims, -20);
  assert.deepEqual(shifted!["transform.opacity"]!.keyframes, [{ frame: -20, value: 0 }, { frame: 10, value: 1 }]);
  assert.deepEqual(shifted!["transform.x"]!.keyframes, [{ frame: -10, value: 50, easing: "ease-out" }]);

  assert.equal(shiftAnimations(anims, 0), anims);
  assert.equal(shiftAnimations(undefined, -20), undefined);
});

test("splitting an animated clip keeps each half's keyframes at the same VISUAL instant, not reset to clip-local frame 0 (T01)", () => {
  const animated = badge({
    id: "vid1", type: "video", durationFrames: 300,
    props: { src: "a.mp4", startAt: 0 },
    animations: { "transform.opacity": { keyframes: [{ frame: 0, value: 0 }, { frame: 60, value: 1 }, { frame: 240, value: 1 }, { frame: 300, value: 0 }] } },
  });

  // Partir en el frame 100 (local a la escena == local al clip, porque empieza en 0).
  const result = computeSplitClip([animated], "vid1", 100, "both", "vid1-right");
  assert.ok(result);
  const left = result!.clips.find(c => c.id === "vid1")!;
  const right = result!.clips.find(c => c.id === "vid1-right")!;

  // La mitad izquierda no se toca: mismo inicio, mismos keyframes sin desplazar.
  assert.deepEqual(left.animations, animated.animations);

  // La mitad derecha empieza en el frame 100 (de la timeline) pero localmente en 0;
  // sus keyframes deben restarse 100 para seguir marcando el MISMO instante visual
  // (el keyframe que antes ocurría en el frame absoluto 240 debe seguir ocurriendo
  // ahí: localFrame 140 relativo al nuevo inicio en 100).
  assert.deepEqual(
    right.animations!["transform.opacity"]!.keyframes,
    [{ frame: -100, value: 0 }, { frame: -40, value: 1 }, { frame: 140, value: 1 }, { frame: 200, value: 0 }],
  );
});

test("ripple editing never moves a locked clip, even when it sits after the clip being deleted/trimmed/moved (T01)", () => {
  // Pista 0: A [0-90), B bloqueado [90-180), C [180-270)
  const a: Clip = { id: "a", type: "text", track: 0, startFrame: 0, durationFrames: 90, props: {} };
  const b: Clip = { id: "b", type: "text", track: 0, startFrame: 90, durationFrames: 90, props: {}, locked: true };
  const c: Clip = { id: "c", type: "text", track: 0, startFrame: 180, durationFrames: 90, props: {} };

  // Borrar A con ripple: B (bloqueado) NO debe moverse; C (sin bloquear) sí se
  // desplaza el hueco de A (90 frames) de forma independiente, igual que si B no
  // existiera — el ripple no encadena huecos a través de un clip bloqueado, cada
  // clip se evalúa contra el hueco original; documentado como límite conocido
  // (puede solapar visualmente con B), no resuelto en esta pasada.
  const afterDelete = removeClipsWithRipple([a, b, c], [a], true);
  const bAfterDelete = afterDelete.find(x => x.id === "b")!;
  const cAfterDelete = afterDelete.find(x => x.id === "c")!;
  assert.equal(bAfterDelete.startFrame, 90, "el clip bloqueado no debe desplazarse por ripple al borrar");
  assert.equal(cAfterDelete.startFrame, 90, "C se desplaza el hueco de A independientemente de B");

  // Recortar A (alargarlo) con ripple: B bloqueado no debe moverse aunque A crezca y lo solape.
  const trimmed = applyTrimWithRipple([a, b, c], "a", { durationFrames: 120 }, true);
  const bAfterTrim = trimmed.find(x => x.id === "b")!;
  assert.equal(bAfterTrim.startFrame, 90, "el clip bloqueado no debe desplazarse por ripple al recortar un vecino");

  // Mover A más allá de donde estaba B con ripple: B bloqueado sigue sin moverse.
  const moved = applyClipPatchesWithRipple([a, b, c], { a: { startFrame: 200 } }, true);
  const bAfterMove = moved.find(x => x.id === "b")!;
  assert.equal(bAfterMove.startFrame, 90, "el clip bloqueado no debe desplazarse por ripple al mover un vecino");
});

test("applyCatalogRef merges a catalog template's style into a generated block, model's explicit content wins (T03)", () => {
  const pack = professionalPacks().find(p => p.id === "sys-pro-text-horizontal");
  assert.ok(pack, "fixture de catálogo debería existir");

  // Sin catalogRef: no se toca nada.
  const untouched = { type: "text", props: { titulo: "Mío" }, catalogRef: undefined };
  assert.equal(applyCatalogRef(untouched), untouched);

  // catalogRef desconocido: se ignora en silencio, el bloque se queda como lo puso el modelo.
  const unknown = { type: "text", props: { titulo: "Mío" }, catalogRef: "no-existe-esto" };
  assert.equal(applyCatalogRef(unknown), unknown);

  // catalogRef válido: type/props/transform de la plantilla como base; lo que el
  // modelo puso explícitamente (aquí "titulo") gana sobre el contenido de ejemplo.
  const withRef = { type: "text", props: { titulo: "Contenido real del usuario" }, catalogRef: pack!.id };
  const merged = applyCatalogRef(withRef);
  assert.equal(merged.type, pack!.clipType);
  assert.equal(merged.props.titulo, "Contenido real del usuario", "el contenido real del modelo debe ganar sobre el de ejemplo de la plantilla");
  assert.equal(merged.props.subtitulo, pack!.props.subtitulo, "props que el modelo no tocó deben venir de la plantilla");
  assert.deepEqual(merged.transform, pack!.transform);
});

test("removing silences never restructures a locked video and never shifts a locked clip (T01, automatismos)", () => {
  const video: Clip = { id: "vid1", type: "video", track: 0, startFrame: 0, durationFrames: 300, props: { src: "a.mp4", startAt: 0 } };
  const graphic: Clip = { id: "g1", type: "text", track: 2, startFrame: 200, durationFrames: 30, props: {} };
  const lockedGraphic: Clip = { id: "g2", type: "text", track: 3, startFrame: 200, durationFrames: 30, props: {}, locked: true };
  const silenceRange = [{ fromF: 90, toF: 150 }]; // 60 frames de silencio

  // Vídeo bloqueado: la operación es un no-op completo, ni siquiera se recorta.
  const onLockedVideo = computeSilenceRemoval([{ ...video, locked: true }, graphic], "vid1", silenceRange);
  assert.equal(onLockedVideo.cuts, 0);
  assert.equal(onLockedVideo.removedFrames, 0);
  assert.deepEqual(onLockedVideo.clips, [{ ...video, locked: true }, graphic]);

  // Vídeo desbloqueado: se recorta con normalidad; el gráfico SIN bloquear se
  // desplaza para mantener sincronía (200 - 60 = 140); el gráfico BLOQUEADO se queda
  // exactamente donde estaba pese a que el vídeo se acortó debajo de él.
  const result = computeSilenceRemoval([video, graphic, lockedGraphic], "vid1", silenceRange);
  assert.equal(result.cuts, 1);
  assert.equal(result.removedFrames, 60);
  assert.equal(result.clips.find(c => c.id === "g1")!.startFrame, 140, "el gráfico sin bloquear se desplaza con el recorte");
  assert.equal(result.clips.find(c => c.id === "g2")!.startFrame, 200, "el gráfico bloqueado no se mueve aunque el automatismo recorte el vídeo");
});

test("proposal preserves unrelated changes, rejects conflicts and wrong scenes", () => {
  const before = [badge(), badge({ id: "other" })];
  const after = runTimelineTool("setClipProps", before, { clipId: "badge", props: { texto: "Propuesta" } }).clips;
  const p = createEditProposal("p/s", before, after);
  const current = [before[0], { ...before[1], props: { texto: "Manual" } }];
  assert.equal(applyEditProposal(p, "p/s", current)[1].props.texto, "Manual");
  assert.throws(() => applyEditProposal(p, "other", current), /otra escena/);
  assert.throws(() => applyEditProposal(p, "p/s", after), /cambió/);
  assert.throws(() => applyEditProposal({ ...p, status: "applied" }, "p/s", before));
  assert.equal(before[0].props.texto, "Original");
});

test("exportSkillsPayload/parseSkillsImport: round-trip solo de recetas de usuario, valida tamaño/versión/campos (T02 item 6)", () => {
  const userSkill: Skill = {
    id: "user-abc", icon: "🚀", name: "Mi receta", brief: "Haz X.",
    hiddenInstructions: "Detalle interno.", description: "Descripción", source: "user",
  };
  const sysSkill: Skill = {
    id: "sys-fake", icon: "⚙", name: "Sistema falso", brief: "No debería exportarse", source: "system",
  };

  // Solo exporta las recetas "user", nunca las "system" (fijas en el código, no en datos de usuario).
  const payload = exportSkillsPayload([userSkill, sysSkill]);
  const parsedPayload = JSON.parse(payload);
  assert.equal(parsedPayload.version, 1);
  assert.equal(parsedPayload.skills.length, 1);
  assert.equal(parsedPayload.skills[0].id, "user-abc");

  const imported = parseSkillsImport(payload);
  assert.equal(imported.length, 1);
  assert.deepEqual(imported[0], userSkill);

  // Acepta también un array plano (sin el wrapper {version, skills}).
  const fromArray = parseSkillsImport(JSON.stringify([{ name: "N", brief: "B" }]));
  assert.equal(fromArray.length, 1);
  assert.equal(fromArray[0].source, "user");
  assert.match(fromArray[0].id, /^user-/);

  // Un id "sys-…" en el JSON importado nunca debe colarse: se remplaza por uno nuevo.
  const spoofed = parseSkillsImport(JSON.stringify([{ id: "sys-reel-ventas", name: "N", brief: "B" }]));
  assert.notEqual(spoofed[0].id, "sys-reel-ventas");
  assert.match(spoofed[0].id, /^user-/);

  // Rechaza JSON sin forma de lista de recetas, con campos incompletos, o de una versión futura.
  assert.throws(() => parseSkillsImport(JSON.stringify({ foo: "bar" })), /debe ser un array/);
  assert.throws(() => parseSkillsImport(JSON.stringify([{ name: "Solo nombre" }])), /inválidas/);
  assert.throws(() => parseSkillsImport(JSON.stringify({ version: 99, skills: [] })), /[Vv]ersión/);
  assert.throws(() => parseSkillsImport("x".repeat(200_001)), /demasiado grande/);
});

test("cleanupPartialRender: borra un render a medias tras un fallo y nunca lanza (T11 item 4)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aieditor-render-cleanup-"));
  const partial = path.join(dir, "partial.mp4");
  fs.writeFileSync(partial, "datos parciales, no un mp4 real ni completo");
  assert.ok(fs.existsSync(partial));

  await cleanupPartialRender(partial);
  assert.equal(fs.existsSync(partial), false, "el archivo parcial se borra tras el fallo");

  // Best-effort: si el render falló ANTES de escribir nada, no debe lanzar.
  await assert.doesNotReject(() => cleanupPartialRender(path.join(dir, "no-existe.mp4")));

  fs.rmSync(dir, { recursive: true, force: true });
});

test("classifyAiError: categoriza auth/quota/network/other a partir del mensaje (T12 item 5, errores tipados)", () => {
  assert.equal(classifyAiError(new Error("authentication_error: invalid x-api-key")), "auth");
  assert.equal(classifyAiError("La API key de Claude no es válida."), "auth");
  assert.equal(classifyAiError(new Error("401 Unauthorized")), "auth");

  assert.equal(classifyAiError(new Error("Error 429: rate limit exceeded")), "quota");
  assert.equal(classifyAiError(new Error("Your credit balance is too low")), "quota");
  assert.equal(classifyAiError("Quota exceeded for this month"), "quota");

  assert.equal(classifyAiError(new Error("fetch failed")), "network");
  assert.equal(classifyAiError(new Error("connect ECONNREFUSED 127.0.0.1:11434")), "network");
  assert.equal(classifyAiError(new Error("getaddrinfo ENOTFOUND api.example.com")), "network");

  assert.equal(classifyAiError(new Error("Algo salió mal, inténtalo de nuevo")), "other");
  assert.equal(classifyAiError("mensaje plano sin patrón conocido"), "other");

  // isAuthErrorMessage sigue siendo la base de "auth" (reutilizada, no duplicada).
  assert.equal(isAuthErrorMessage("incorrect api key provided"), true);
  assert.equal(isAuthErrorMessage("todo bien"), false);
});

test("httpStatusForAiError: mapea la categoría a un código HTTP consistente, sin cambiar el comportamiento previo", () => {
  assert.equal(httpStatusForAiError(new Error("authentication_error")), 401);
  assert.equal(httpStatusForAiError(new Error("fetch failed")), 502);
  assert.equal(httpStatusForAiError(new Error("Your credit balance is too low")), 500); // quota/billing: sin código propio, igual que antes
  assert.equal(httpStatusForAiError(new Error("Algo raro")), 500);
  assert.equal(httpStatusForAiError(new Error("Falta la API key de Claude")), 503);
  assert.equal(httpStatusForAiError(new Error("Configura la URL base de MockLLM")), 503);
});

test("mergeSkills: actualiza por id (último gana) en vez de duplicar", () => {
  const existing: Skill[] = [
    { id: "user-1", icon: "🚀", name: "A", brief: "brief A", source: "user" },
    { id: "user-2", icon: "🎯", name: "B", brief: "brief B", source: "user" },
  ];
  const imported: Skill[] = [
    { id: "user-1", icon: "🚀", name: "A actualizada", brief: "brief A2", source: "user" },
    { id: "user-3", icon: "✨", name: "C", brief: "brief C", source: "user" },
  ];
  const merged = mergeSkills(existing, imported);
  assert.equal(merged.length, 3);
  assert.equal(merged.find(s => s.id === "user-1")!.name, "A actualizada");
  assert.equal(merged.find(s => s.id === "user-2")!.name, "B");
  assert.equal(merged.find(s => s.id === "user-3")!.name, "C");
});

test("addMediaClip coloca un asset del editor y rechaza urls ajenas; addTransition exige un corte real", () => {
  const video = runTimelineTool("addMediaClip", [], { kind: "video", url: "/project-assets/p/video/a.mp4", startSec: 0, durationSec: 4, startAtSec: 2 });
  const v = video.clips[0]!;
  assert.deepEqual([v.type, v.track, v.durationFrames, v.props.serverSrc, v.props.startAt], ["video", 0, 120, "/project-assets/p/video/a.mp4", 2]);

  const music = runTimelineTool("addMediaClip", video.clips, { kind: "audio", url: "/user-assets/audio/m.mp3", startSec: 0, durationSec: 4, backgroundMusic: true });
  const m = music.clips.find(c => c.type === "audio")!;
  assert.equal(m.props.rolAudio, "musica");
  assert.ok(m.track > 2 && Number(m.props.volume) < 1);

  assert.throws(() => runTimelineTool("addMediaClip", [], { kind: "video", url: "https://example.com/a.mp4", startSec: 0 }));
  assert.throws(() => runTimelineTool("addMediaClip", [], { kind: "image", url: "/etc/passwd", startSec: 0 }));

  const second = runTimelineTool("addMediaClip", video.clips, { kind: "video", url: "/project-assets/p/video/b.mp4", startSec: 4, durationSec: 3 });
  const cut = runTimelineTool("addTransition", second.clips, { clipId: v.id, subtipo: "fade" });
  const t = cut.clips.find(c => c.type === "transition")!;
  assert.equal(t.props._leftClipId, v.id);
  assert.ok(t.startFrame < 120 && t.startFrame + t.durationFrames > 120, "la transición cubre el corte");
  assert.throws(() => runTimelineTool("addTransition", video.clips, { clipId: v.id, subtipo: "fade" }), /contiguo/);
  assert.throws(() => runTimelineTool("addTransition", second.clips, { clipId: v.id, subtipo: "inventada" }));
});

test("applyOpsToProject edita la escena indicada por id y solo refleja en `clips` la escena activa", async () => {
  const { applyOpsToProject, projectScenes, OpError } = await import("../server/projectOpsService.js");
  const a = badge({ id: "a" }), b = badge({ id: "b" });
  const project = { id: "p", name: "P", updatedAt: "", clips: [a], activeSceneId: "s1",
    scenes: [{ id: "s1", name: "Uno", clips: [a] }, { id: "s2", name: "Dos", clips: [b] }] };

  const other = applyOpsToProject(project, [{ name: "setClipProps", args: { clipId: "b", props: { texto: "Nuevo" } } }], "s2");
  assert.equal(other.changed, true);
  assert.equal((other.project.scenes![1]!.clips[0] as Clip).props.texto, "Nuevo");
  assert.equal(other.project.clips, project.clips, "editar otra escena no toca los clips de la activa");
  assert.equal(project.scenes[1]!.clips[0], b, "el proyecto de entrada no se muta");

  const active = applyOpsToProject(project, [{ name: "moveClip", args: { clipId: "a", startSec: 2 } }]);
  assert.equal((active.project.clips[0] as Clip).startFrame, 60);
  assert.equal(active.project.scenes![0]!.clips, active.project.clips, "escena activa y `clips` quedan en sincronía");

  // Todo o nada, con la posición de la operación que falla.
  assert.throws(
    () => applyOpsToProject(project, [{ name: "moveClip", args: { clipId: "a", startSec: 2 } }, { name: "deleteClip", args: { clipId: "b" } }]),
    (e: unknown) => e instanceof OpError && e.index === 1 && /"b"/.test(e.message),
  );
  assert.throws(() => applyOpsToProject(project, [{ name: "getClip", args: { clipId: "a" } }], "s9"), /No existe la escena/);

  const read = applyOpsToProject(project, [{ name: "getClip", args: { clipId: "a" } }]);
  assert.deepEqual([read.changed, read.project], [false, project]);

  // Proyecto antiguo sin escenas: se ve como una sola escena activa.
  const legacy = { id: "l", name: "L", updatedAt: "", clips: [a] };
  assert.deepEqual(projectScenes(legacy).map(s => [s.id, s.active, s.clips.length]), [[null, true, 1]]);
  assert.equal(applyOpsToProject(legacy, [{ name: "duplicateClip", args: { clipId: "a" } }]).project.clips.length, 2);
});
