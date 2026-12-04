import type { Clip } from "../../compositions/DynamicSequence";
import type { ClipPatch, EditorCommand } from "./types";

export class SetClipsCommand implements EditorCommand {
  constructor(
    private before: Clip[],
    private after: Clip[],
    public label?: string,
  ) {}

  undo(): Clip[] {
    return cloneClips(this.before);
  }

  redo(): Clip[] {
    return cloneClips(this.after);
  }
}

export class PatchClipsCommand implements EditorCommand {
  constructor(
    public patches: ClipPatch[],
    public label?: string,
  ) {}

  undo(clips: Clip[]): Clip[] {
    const map = new Map(this.patches.map(p => [p.id, p.before]));
    return clips.map(c => (map.has(c.id) ? cloneClip(map.get(c.id)!) : c));
  }

  redo(clips: Clip[]): Clip[] {
    const map = new Map(this.patches.map(p => [p.id, p.after]));
    return clips.map(c => (map.has(c.id) ? cloneClip(map.get(c.id)!) : c));
  }
}

export function cloneClip(c: Clip): Clip {
  return {
    ...c,
    props: JSON.parse(JSON.stringify(c.props)),
    transform: c.transform ? { ...c.transform } : undefined,
    animations: c.animations ? JSON.parse(JSON.stringify(c.animations)) : undefined,
  };
}

export function cloneClips(clips: Clip[]): Clip[] {
  return clips.map(cloneClip);
}

export function clipsEqual(a: Clip, b: Clip): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function buildClipPatches(before: Clip[], after: Clip[]): ClipPatch[] {
  const beforeMap = new Map(before.map(c => [c.id, c]));
  const patches: ClipPatch[] = [];
  for (const next of after) {
    const prev = beforeMap.get(next.id);
    if (!prev || clipsEqual(prev, next)) continue;
    patches.push({ id: next.id, before: cloneClip(prev), after: cloneClip(next) });
  }
  return patches;
}
