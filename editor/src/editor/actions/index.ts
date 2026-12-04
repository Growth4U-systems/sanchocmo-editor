export type { ClipPatch, EditorCommand } from "./types";
export {
  SetClipsCommand,
  PatchClipsCommand,
  cloneClip,
  cloneClips,
  buildClipPatches,
} from "./commands";
export {
  computeDuplicateClip,
  computeDeleteClips,
  computeSplitClip,
} from "./clipMutations";
export { ClipHistory } from "./history";
export { EDITOR_ACTIONS } from "./definitions";
export type { ActionId, ActionDef } from "./definitions";
export { handleEditorKeydown, invokeEditorAction, formatKeybinding, mergeKeybindings, DEFAULT_KEYBINDINGS } from "./keybindings";
export type { EditorKeyContext, KeybindingMap } from "./keybindings";

import type { Clip } from "../../compositions/DynamicSequence";
import type { EditorCommand } from "./types";
import { SetClipsCommand } from "./commands";
import type { ClipHistory } from "./history";

export function invokeAction(
  history: ClipHistory,
  before: Clip[],
  after: Clip[],
  command?: EditorCommand,
): void {
  if (command) {
    history.push(command);
    return;
  }
  history.push(new SetClipsCommand(before, after));
}
