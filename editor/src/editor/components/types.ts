// ─── Tipos compartidos por los componentes del editor ──────────────────────────

export type DragZone = "move" | "trimL" | "trimR";

export type ClipTransform = {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
  lockAspect: boolean;
};
