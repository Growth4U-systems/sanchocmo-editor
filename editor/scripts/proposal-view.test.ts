/**
 * Propuesta de la IA contada en lenguaje normal y pintada sobre el timeline.
 *   node --import tsx --test scripts/proposal-view.test.ts
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Clip } from "../src/compositions/DynamicSequence";
import { applyEditProposal, createEditProposal } from "../src/editor/actions/editProposal";
import { buildProposalOverlay, describeProposal, filterProposal } from "../src/editor/actions/proposalView";

const title: Clip = { id: "t1", type: "text", track: 2, startFrame: 0, durationFrames: 240, props: { titulo: "Bienvenida", subtitulo: "Hola" } };
const badge: Clip = { id: "b1", type: "badge", track: 3, startFrame: 90, durationFrames: 120, props: { texto: "NUEVO" } };
const cta: Clip = { id: "c1", type: "cta", track: 2, startFrame: 300, durationFrames: 90, props: { titulo: "Suscríbete" } };

const before = [title, badge];
const after = [
  { ...title, durationFrames: 150, props: { ...title.props, titulo: "Bienvenidos" } },
  cta,
];
const proposal = createEditProposal("p/s", before, after);

test("describeProposal: cada cambio se cuenta por su clip, en orden temporal y sin nombres de tools", () => {
  const changes = describeProposal(proposal);
  assert.deepEqual(changes.map(c => [c.id, c.kind]), [["t1", "modified"], ["b1", "removed"], ["c1", "added"]]);
  const [mod, rem, add] = changes;
  assert.match(mod!.subject, /«Bienvenidos»/);
  assert.match(mod!.detail, /dura 8 s → 5 s/);
  assert.match(mod!.detail, /cambia /);
  assert.match(rem!.subject, /NUEVO/);
  assert.match(rem!.detail, /estaba en 0:03/);
  assert.equal(add!.detail, "en 0:10, 3 s");
  for (const c of changes) assert.doesNotMatch(`${c.subject} ${c.detail}`, /setClipProps|trimClip|addClip|deleteClip/);
});

test("describeOperation: los campos cambiados usan la etiqueta del inspector y los internos un concepto", () => {
  const p = createEditProposal("p/s", [title], [{ ...title, props: { ...title.props, layers: [{ target: "x" }] } }]);
  assert.match(describeProposal(p)[0]!.detail, /animación de capas/);
});

test("filterProposal: desmarcar un cambio lo deja fuera al aplicar y conserva el resto", () => {
  const partial = filterProposal(proposal, new Set(["b1"]));
  assert.equal(partial.operations.length, 2);
  const result = applyEditProposal(partial, "p/s", before);
  assert.ok(result.some(c => c.id === "b1"), "el badge desmarcado sigue en el timeline");
  assert.ok(result.some(c => c.id === "c1"), "el CTA aceptado se añade");
  assert.equal(result.find(c => c.id === "t1")!.durationFrames, 150);
  assert.equal(filterProposal(proposal, new Set()), proposal);
});

test("buildProposalOverlay: marca lo modificado y lo eliminado, y crea fantasmas de lo nuevo y de lo que cambia de sitio", () => {
  const overlay = buildProposalOverlay(proposal);
  assert.deepEqual(overlay.marks, { t1: "modified", b1: "removed" });
  assert.deepEqual(overlay.ghosts.map(g => [g.clip.id, g.kind, g.labeled]), [["t1", "moved", false], ["c1", "added", true]]);
  assert.equal(overlay.endFrame, 390);

  const onlyText = createEditProposal("p/s", [title], [{ ...title, props: { ...title.props, titulo: "Otro" } }]);
  assert.deepEqual(buildProposalOverlay(onlyText).ghosts, [], "un cambio de texto no mueve nada: sin fantasma");
});
