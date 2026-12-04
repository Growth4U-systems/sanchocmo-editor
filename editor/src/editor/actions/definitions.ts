/** Identificadores de acciones del editor (inspirado en OpenCut actions registry). */
export type ActionId =
  | "undo"
  | "redo"
  | "save"
  | "selectAll"
  | "duplicate"
  | "delete"
  | "split"
  | "splitLeft"
  | "splitRight"
  | "toggleBookmark"
  | "toggleRipple"
  | "togglePlay"
  | "seekBack1s"
  | "seekForward1s"
  | "seekBack5s"
  | "seekForward5s"
  | "seekFrameBack"
  | "seekFrameForward"
  | "seekHome"
  | "seekEnd"
  | "clearSelection"
  | "toggleFullscreen"
  | "showShortcuts"
  | "toggleLeftPanel"
  | "toggleRightPanel"
  | "toggleBottomPanel";

export type ActionDef = {
  id: ActionId;
  label: string;
  category: "playback" | "edit" | "selection" | "view" | "panels";
};

export const EDITOR_ACTIONS: ActionDef[] = [
  { id: "togglePlay", label: "Play / Pausa", category: "playback" },
  { id: "seekBack1s", label: "−1 segundo", category: "playback" },
  { id: "seekForward1s", label: "+1 segundo", category: "playback" },
  { id: "seekBack5s", label: "−5 segundos", category: "playback" },
  { id: "seekForward5s", label: "+5 segundos", category: "playback" },
  { id: "seekFrameBack", label: "Frame anterior", category: "playback" },
  { id: "seekFrameForward", label: "Frame siguiente", category: "playback" },
  { id: "seekHome", label: "Ir al inicio", category: "playback" },
  { id: "seekEnd", label: "Ir al final", category: "playback" },
  { id: "undo", label: "Deshacer", category: "edit" },
  { id: "redo", label: "Rehacer", category: "edit" },
  { id: "save", label: "Guardar", category: "edit" },
  { id: "duplicate", label: "Duplicar", category: "edit" },
  { id: "delete", label: "Eliminar", category: "edit" },
  { id: "split", label: "Separar en playhead", category: "edit" },
  { id: "splitLeft", label: "Split izquierda", category: "edit" },
  { id: "splitRight", label: "Split derecha", category: "edit" },
  { id: "toggleBookmark", label: "Marcador", category: "edit" },
  { id: "toggleRipple", label: "Ripple editing", category: "edit" },
  { id: "selectAll", label: "Seleccionar todo", category: "selection" },
  { id: "clearSelection", label: "Deseleccionar", category: "selection" },
  { id: "toggleFullscreen", label: "Pantalla completa", category: "view" },
  { id: "showShortcuts", label: "Atajos", category: "view" },
  { id: "toggleLeftPanel", label: "Panel izquierdo", category: "panels" },
  { id: "toggleRightPanel", label: "Inspector", category: "panels" },
  { id: "toggleBottomPanel", label: "Timeline", category: "panels" },
];
