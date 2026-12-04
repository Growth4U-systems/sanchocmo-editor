import type { Clip } from "../../compositions/DynamicSequence";

export type ClipPatch = { id: string; before: Clip; after: Clip };

export interface EditorCommand {
  label?: string;
  undo(clips: Clip[]): Clip[];
  redo(clips: Clip[]): Clip[];
}
