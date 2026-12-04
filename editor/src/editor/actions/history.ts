import type { Clip } from "../../compositions/DynamicSequence";
import type { EditorCommand } from "./types";

const MAX_HISTORY = 50;

export class ClipHistory {
  private commands: EditorCommand[] = [];
  private _index = -1;

  get index(): number {
    return this._index;
  }

  get length(): number {
    return this.commands.length;
  }

  canUndo(): boolean {
    return this._index >= 0;
  }

  canRedo(): boolean {
    return this._index < this.commands.length - 1;
  }

  reset(initial: Clip[]): void {
    this.commands = [];
    this._index = -1;
    void initial;
  }

  push(command: EditorCommand): void {
    this.commands = this.commands.slice(0, this._index + 1);
    this.commands.push(command);
    if (this.commands.length > MAX_HISTORY) {
      this.commands.shift();
    }
    this._index = this.commands.length - 1;
  }

  undo(clips: Clip[]): Clip[] | null {
    if (!this.canUndo()) return null;
    const cmd = this.commands[this._index]!;
    this._index--;
    return cmd.undo(clips);
  }

  redo(clips: Clip[]): Clip[] | null {
    if (!this.canRedo()) return null;
    this._index++;
    const cmd = this.commands[this._index]!;
    return cmd.redo(clips);
  }
}
