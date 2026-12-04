import type { ActionId } from "./definitions";

/** Atajo por acción — formato tipo teclado (mod = Cmd/Ctrl). */
export type KeybindingMap = Partial<Record<ActionId, string>>;

export const DEFAULT_KEYBINDINGS: Required<KeybindingMap> = {
  undo: "mod+z",
  redo: "mod+shift+z",
  save: "mod+s",
  selectAll: "mod+a",
  duplicate: "mod+d",
  delete: "Delete",
  split: "s",
  splitLeft: "q",
  splitRight: "w",
  toggleBookmark: "b",
  toggleRipple: "n",
  togglePlay: "k",
  seekBack1s: "j",
  seekForward1s: "l",
  seekBack5s: "shift+j",
  seekForward5s: "shift+l",
  seekFrameBack: "ArrowLeft",
  seekFrameForward: "ArrowRight",
  seekHome: "Home",
  seekEnd: "End",
  clearSelection: "Escape",
  toggleFullscreen: "f",
  showShortcuts: "?",
  toggleLeftPanel: "mod+b",
  toggleRightPanel: "mod+shift+b",
  toggleBottomPanel: "mod+j",
};

export function mergeKeybindings(custom?: KeybindingMap): Required<KeybindingMap> {
  return { ...DEFAULT_KEYBINDINGS, ...custom };
}

function normalizeKey(e: KeyboardEvent): string {
  const parts: string[] = [];
  if (e.metaKey || e.ctrlKey) parts.push("mod");
  if (e.shiftKey) parts.push("shift");
  if (e.altKey) parts.push("alt");
  let key = e.key;
  if (key === " ") key = "Space";
  else if (key.length === 1) key = key.toLowerCase();
  parts.push(key);
  return parts.join("+");
}

export function matchKeybinding(e: KeyboardEvent, combo: string): boolean {
  if (combo === "Delete") return e.key === "Delete" && !e.metaKey && !e.ctrlKey;
  if (combo === "?") return e.key === "?" || (e.key === "/" && e.shiftKey);
  return normalizeKey(e) === combo;
}

export function formatKeybinding(combo: string): string {
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  return combo
    .split("+")
    .map(p => {
      if (p === "mod") return isMac ? "⌘" : "Ctrl";
      if (p === "shift") return "⇧";
      if (p === "alt") return isMac ? "⌥" : "Alt";
      if (p === "ArrowLeft") return "←";
      if (p === "ArrowRight") return "→";
      if (p === "Delete") return "Del";
      if (p === "Space") return "Space";
      return p.length === 1 ? p.toUpperCase() : p;
    })
    .join(isMac ? "" : "+");
}
