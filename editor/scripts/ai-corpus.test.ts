import { test } from "node:test";
import assert from "node:assert/strict";
import { aiCorpus, corpusClips } from "./fixtures/ai-corpus";
import { runTimelineTool } from "../src/editor/actions/timelineTools";
import { createEditProposal, applyEditProposal } from "../src/editor/actions/editProposal";
import { SetClipsCommand } from "../src/editor/actions/commands";
import { inspectTimeline } from "../src/registry/qualityChecks";
// These are reference-plan contracts, NOT measured LLM instruction success rates.
assert.equal(aiCorpus.length, 40);
for (const scenario of aiCorpus) test(`${scenario.id}: ${scenario.instruction}`, () => {
  const original = corpusClips(); const snapshot = JSON.stringify(original);
  const execute = () => {
    let lastId: string | undefined;
    return scenario.actions.reduce((clips, a) => {
      const args = a.args.clipId === "$last" ? { ...a.args, clipId: lastId } : a.args;
      const result = runTimelineTool(a.name, clips, args);
      if (result.focusId) lastId = result.focusId;
      return result.clips;
    }, original);
  };
  if (scenario.fails) assert.throws(execute);
  else {
    const after = execute();
    assert.equal(inspectTimeline(after).filter(i => i.level === "error").length, 0);
    assert.deepEqual(after.find(c => c.id === "locked"), original.find(c => c.id === "locked"));
    if (scenario.group === "design") {
      assert.equal(after[0].props.titulo, original[0].props.titulo); assert.equal(after[0].props.subtitulo, original[0].props.subtitulo);
    }
    const proposal = JSON.parse(JSON.stringify(createEditProposal("project/scene", original, after)));
    const applied = applyEditProposal(proposal, "project/scene", original);
    assert.equal(JSON.stringify(applied), JSON.stringify(after));
    const history = new SetClipsCommand(original, applied);
    assert.equal(JSON.stringify(history.undo()), JSON.stringify(original));
    assert.equal(JSON.stringify(history.redo()), JSON.stringify(after));
  }
  assert.equal(JSON.stringify(original), snapshot, "La copia original no debe mutar");
});
