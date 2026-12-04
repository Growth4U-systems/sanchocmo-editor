import type { RefObject } from "react";
import type { Clip } from "../../compositions/DynamicSequence";
import { FPS } from "../utils/constants";
import { EDITOR_ACTIONS, type ActionId } from "./definitions";
import {
  mergeKeybindings,
  matchKeybinding,
  type KeybindingMap,
} from "./defaultKeybindings";

export type { KeybindingMap };
export { DEFAULT_KEYBINDINGS, mergeKeybindings, formatKeybinding } from "./defaultKeybindings";

export type EditorKeyContext = {
  screen: "home" | "editor";
  currentFrame: number;
  totalFrames: number;
  selectedIds: Set<string>;
  canDeleteSelected: boolean;
  projectName: string;
  clipsRef: RefObject<Clip[]>;
  undo: () => void;
  redo: () => void;
  saveProject: (name: string) => Promise<boolean>;
  duplicateClip: (id: string) => void;
  splitClip: (id: string, frame: number, side: "both" | "left" | "right") => void;
  splitLeftAtPlayhead: () => void;
  splitRightAtPlayhead: () => void;
  toggleBookmarkAtPlayhead: () => void;
  toggleRippleEditing: () => void;
  deleteSelected: () => void;
  clearSelection: () => void;
  togglePlay: () => void;
  seekTo: (frame: number) => void;
  setSelectedIds: (ids: Set<string>) => void;
  setContextMenu: (v: null) => void;
  setShowShortcuts: (v: boolean) => void;
  setIsFullscreen: (fn: (prev: boolean) => boolean) => void;
  setToast: (msg: string) => void;
  toggleLeftCollapsed: () => void;
  toggleRightCollapsed: () => void;
  toggleBottomMinimized: () => void;
};

const INPUT_TAGS = new Set(["INPUT", "TEXTAREA", "SELECT"]);

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (INPUT_TAGS.has(target.tagName)) return true;
  return target.isContentEditable;
}

export function invokeEditorAction(id: ActionId, ctx: EditorKeyContext): boolean {
  switch (id) {
    case "undo":
      ctx.undo();
      return true;
    case "redo":
      ctx.redo();
      return true;
    case "save":
      void ctx.saveProject(ctx.projectName || "Proyecto sin título");
      return true;
    case "selectAll":
      ctx.setSelectedIds(new Set(ctx.clipsRef.current.filter(c => !c.locked).map(c => c.id)));
      return true;
    case "duplicate":
      if (ctx.selectedIds.size > 0) {
        ctx.selectedIds.forEach(id => ctx.duplicateClip(id));
      }
      return true;
    case "delete":
      if (ctx.selectedIds.size === 0) return false;
      if (!ctx.canDeleteSelected) {
        ctx.setToast("Los clips seleccionados están bloqueados");
        return true;
      }
      ctx.deleteSelected();
      return true;
    case "split":
      if (ctx.selectedIds.size === 1) {
        const id = [...ctx.selectedIds][0]!;
        ctx.splitClip(id, ctx.currentFrame, "both");
      }
      return true;
    case "splitLeft":
      ctx.splitLeftAtPlayhead();
      return true;
    case "splitRight":
      ctx.splitRightAtPlayhead();
      return true;
    case "toggleBookmark":
      ctx.toggleBookmarkAtPlayhead();
      return true;
    case "toggleRipple":
      ctx.toggleRippleEditing();
      return true;
    case "togglePlay":
      ctx.togglePlay();
      return true;
    case "seekBack1s":
      ctx.seekTo(Math.max(0, ctx.currentFrame - FPS));
      return true;
    case "seekForward1s":
      ctx.seekTo(Math.min(ctx.totalFrames - 1, ctx.currentFrame + FPS));
      return true;
    case "seekBack5s":
      ctx.seekTo(Math.max(0, ctx.currentFrame - FPS * 5));
      return true;
    case "seekForward5s":
      ctx.seekTo(Math.min(ctx.totalFrames - 1, ctx.currentFrame + FPS * 5));
      return true;
    case "seekFrameBack":
      ctx.seekTo(ctx.currentFrame - 1);
      return true;
    case "seekFrameForward":
      ctx.seekTo(ctx.currentFrame + 1);
      return true;
    case "seekHome":
      ctx.seekTo(0);
      return true;
    case "seekEnd":
      ctx.seekTo(ctx.totalFrames - 1);
      return true;
    case "clearSelection":
      ctx.setContextMenu(null);
      ctx.clearSelection();
      ctx.setShowShortcuts(false);
      return true;
    case "toggleFullscreen":
      ctx.setIsFullscreen(prev => !prev);
      return true;
    case "showShortcuts":
      ctx.setShowShortcuts(true);
      return true;
    case "toggleLeftPanel":
      ctx.toggleLeftCollapsed();
      return true;
    case "toggleRightPanel":
      ctx.toggleRightCollapsed();
      return true;
    case "toggleBottomPanel":
      ctx.toggleBottomMinimized();
      return true;
    default:
      return false;
  }
}

/** Resuelve acción por combo; prioriza combos más largos (shift+j antes que j). */
function resolveAction(e: KeyboardEvent, bindings: Required<KeybindingMap>): ActionId | null {
  const candidates = EDITOR_ACTIONS
    .map(a => a.id)
    .filter(id => matchKeybinding(e, bindings[id]));
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => bindings[b].split("+").length - bindings[a].split("+").length);
  return candidates[0] ?? null;
}

export function handleEditorKeydown(
  e: KeyboardEvent,
  getCtx: () => EditorKeyContext,
  customBindings?: KeybindingMap,
): void {
  const ctx = getCtx();
  if (ctx.screen !== "editor") return;
  if (isTypingTarget(e.target)) return;

  const bindings = mergeKeybindings(customBindings);

  if (e.code === "Space" && matchKeybinding(e, bindings.togglePlay)) {
    e.preventDefault();
    invokeEditorAction("togglePlay", ctx);
    return;
  }

  const action = resolveAction(e, bindings);
  if (!action) return;

  if (action === "seekFrameBack" || action === "seekFrameForward") {
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    ctx.seekTo(ctx.currentFrame + (action === "seekFrameBack" ? -step : step));
    return;
  }

  if (action !== "delete" || ctx.selectedIds.size > 0) {
    e.preventDefault();
  }
  invokeEditorAction(action, ctx);
}
