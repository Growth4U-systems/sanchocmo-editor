import { useCallback, useEffect, useRef, useState } from "react";
import { ClipTransform, Clip } from "../compositions/DynamicSequence";

// ─── Tipos ───────────────────────────────────────────────────────────────────

interface CanvasOverlayProps {
  clip: Clip | null;
  containerRef: React.RefObject<HTMLDivElement | null>;
  resolveTransform: (clip: Clip) => ClipTransform | null;
  onTransformChange: (id: string, patch: Partial<ClipTransform>) => void;
  onCommit: () => void;
  onDragStart?: () => void;
  /** Doble clic sobre un elemento `data-layer` del diseño del clip seleccionado. */
  onPickLayer?: (clipId: string, target: string) => void;
}

type Handle =
  | "tl" | "tc" | "tr"
  | "ml" | "mr"
  | "bl" | "bc" | "br"
  | "rotate";

// Coordenadas del handle como fracción del bounding box del clip
const HANDLE_POSITIONS: Record<Handle, [number, number]> = {
  tl: [0, 0], tc: [0.5, 0], tr: [1, 0],
  ml: [0, 0.5],             mr: [1, 0.5],
  bl: [0, 1], bc: [0.5, 1], br: [1, 1],
  rotate: [0.5, -0.12],
};

// ─── Colores de guías de alineación ──────────────────────────────────────────

const SNAP_COLOR = "var(--accent)";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function snapToNearby(value: number, targets: number[], threshold = 1.5): number {
  for (const t of targets) {
    if (Math.abs(value - t) <= threshold) return t;
  }
  return value;
}

// ─── CanvasOverlay ────────────────────────────────────────────────────────────

export function CanvasOverlay({ clip, containerRef, resolveTransform, onTransformChange, onCommit, onDragStart, onPickLayer }: CanvasOverlayProps) {
  const t = clip ? resolveTransform(clip) : null;

  // Estado interno de drag
  const dragRef = useRef<{
    type: "move" | Handle;
    startX: number; startY: number;
    startT: ClipTransform;
    containerW: number; containerH: number;
  } | null>(null);

  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});

  const getContainerSize = useCallback(() => {
    const el = containerRef.current;
    if (!el) return { w: 1, h: 1 };
    return { w: el.clientWidth, h: el.clientHeight };
  }, [containerRef]);

  const pxToPercX = (px: number, w: number) => (px / w) * 100;
  const pxToPercY = (px: number, h: number) => (px / h) * 100;

  // ─── Mouse move ───────────────────────────────────────────────────────────

  const onMouseMove = useCallback((e: MouseEvent) => {
    if (!dragRef.current || !clip) return;
    const { type, startX, startY, startT, containerW, containerH } = dragRef.current;

    const dx = pxToPercX(e.clientX - startX, containerW);
    const dy = pxToPercY(e.clientY - startY, containerH);

    const snapTargetsX = [0, 50, 100];
    const snapTargetsY = [0, 50, 100];

    if (type === "move") {
      const rawX = startT.x + dx;
      const rawY = startT.y + dy;
      const snappedX = snapToNearby(rawX, snapTargetsX);
      const snappedY = snapToNearby(rawY, snapTargetsY);
      setGuides({
        x: snappedX !== rawX ? snappedX : undefined,
        y: snappedY !== rawY ? snappedY : undefined,
      });
      onTransformChange(clip.id, { x: snappedX, y: snappedY });
      return;
    }

    if (type === "rotate") {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const centerXpx = rect.left + (startT.x / 100) * containerW;
      const centerYpx = rect.top + (startT.y / 100) * containerH;
      const angle = Math.atan2(e.clientY - centerYpx, e.clientX - centerXpx) * (180 / Math.PI) + 90;
      onTransformChange(clip.id, { rotation: Math.round(angle) });
      return;
    }

    // Resize handles
    let { x, y, w, h } = startT;
    // half sizes at start
    const halfW = w / 2;
    const halfH = h / 2;

    switch (type) {
      case "tr": w = Math.max(5, w + dx);  y = startT.y + dy / 2; h = Math.max(5, startT.lockAspect ? w * (startT.h / startT.w) : h - dy); break;
      case "tl": w = Math.max(5, w - dx);  x = startT.x + dx / 2; y = startT.y + dy / 2; h = Math.max(5, startT.lockAspect ? w * (startT.h / startT.w) : h - dy); break;
      case "br": w = Math.max(5, w + dx);  h = Math.max(5, startT.lockAspect ? w * (startT.h / startT.w) : h + dy); break;
      case "bl": w = Math.max(5, w - dx);  x = startT.x + dx / 2; h = Math.max(5, startT.lockAspect ? w * (startT.h / startT.w) : h + dy); break;
      case "tc": y = startT.y + dy / 2;   h = Math.max(5, h - dy); break;
      case "bc": h = Math.max(5, h + dy);  break;
      case "ml": w = Math.max(5, w - dx);  x = startT.x + dx / 2; break;
      case "mr": w = Math.max(5, w + dx);  break;
    }

    if (startT.lockAspect && !["tc","bc","ml","mr"].includes(type)) {
      const ratio = startT.w / startT.h;
      h = w / ratio;
    }

    // Re-center: keep center stable when resizing from a side
    if (["ml","mr"].includes(type)) {
      x = startT.x + (w - startT.w) * (type === "ml" ? -0.5 : 0.5);
    }
    if (["tc","bc"].includes(type)) {
      y = startT.y + (h - startT.h) * (type === "tc" ? -0.5 : 0.5);
    }

    void halfW; void halfH; // silence unused

    onTransformChange(clip.id, { x, y, w, h });
  }, [clip, containerRef, onTransformChange]);

  // ─── Mouse up ────────────────────────────────────────────────────────────

  const onMouseUp = useCallback(() => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setGuides({});
    onCommit();
  }, [onCommit]);

  useEffect(() => {
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
  }, [onMouseMove, onMouseUp]);

  // ─── Keyboard nudge ──────────────────────────────────────────────────────

  useEffect(() => {
    if (!clip || !t) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      // Solo capturar flechas si el clip tiene posición explícita en canvas
      if (!clip.transform) return;
      const step = e.shiftKey ? 10 : 1;
      let dx = 0, dy = 0;
      if (e.key === "ArrowLeft")  { dx = -step; }
      else if (e.key === "ArrowRight") { dx = step; }
      else if (e.key === "ArrowUp")    { dy = -step; }
      else if (e.key === "ArrowDown")  { dy = step; }
      else return;
      // Only consume if a transform clip is selected
      e.preventDefault();
      e.stopPropagation();
      onDragStart?.();
      const current = resolveTransform(clip);
      if (!current) return;
      onTransformChange(clip.id, { x: current.x + dx, y: current.y + dy });
      onCommit();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [clip, t, clip?.transform, resolveTransform, onTransformChange, onCommit, onDragStart]);

  if (!clip || !t || clip.locked) return null;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        zIndex: 10,
        overflow: "hidden",
      }}
    >
      {/* Líneas de guía de alineación */}
      {guides.x !== undefined && (
        <div style={{
          position: "absolute",
          left: `${guides.x}%`,
          top: 0, bottom: 0,
          width: 1,
          background: SNAP_COLOR,
          opacity: 0.8,
          pointerEvents: "none",
        }} />
      )}
      {guides.y !== undefined && (
        <div style={{
          position: "absolute",
          top: `${guides.y}%`,
          left: 0, right: 0,
          height: 1,
          background: SNAP_COLOR,
          opacity: 0.8,
          pointerEvents: "none",
        }} />
      )}

      {/* Bounding box del clip */}
      <ClipBox clip={clip} t={t} onPickLayer={onPickLayer} onStartDrag={(type, e) => {
        onDragStart?.();
        const { w, h } = getContainerSize();
        dragRef.current = {
          type,
          startX: e.clientX,
          startY: e.clientY,
          startT: { ...t },
          containerW: w,
          containerH: h,
        };
      }} />
    </div>
  );
}

// ─── ClipBox ─────────────────────────────────────────────────────────────────

function ClipBox({
  clip, t, onStartDrag, onPickLayer,
}: {
  clip: Clip;
  t: ClipTransform;
  onStartDrag: (type: "move" | Handle, e: React.MouseEvent) => void;
  onPickLayer?: (clipId: string, target: string) => void;
}) {
  return (
    <div
      style={{
        position: "absolute",
        left: `${t.x}%`,
        top: `${t.y}%`,
        width: `${t.w}%`,
        height: `${t.h}%`,
        transform: `translate(-50%, -50%) rotate(${t.rotation}deg)`,
        opacity: t.opacity,
        border: "1.5px solid #FFFFFF",
        pointerEvents: "auto",
        cursor: "move",
        boxSizing: "border-box",
      }}
      onMouseDown={e => { e.stopPropagation(); onStartDrag("move", e); }}
      onDoubleClick={e => {
        // Doble clic sobre un elemento con capa animada: abre esa capa en el inspector.
        if (!onPickLayer) return;
        // El diseño no recibe eventos de puntero (la caja se arrastra por encima),
        // así que se busca por geometría: el elemento con capa más pequeño bajo el cursor.
        const under = [...document.querySelectorAll<HTMLElement>(`[data-clip-scope="${CSS.escape(clip.id)}"] [data-layer]`)]
          .map(el => ({ el, box: el.getBoundingClientRect() }))
          .filter(({ box }) => e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom)
          .sort((a, b) => a.box.width * a.box.height - b.box.width * b.box.height);
        const target = under[0]?.el.getAttribute("data-layer");
        if (target) onPickLayer(clip.id, target);
      }}
    >
      {/* Resize & rotate handles */}
      {(Object.keys(HANDLE_POSITIONS) as Handle[]).map(handle => {
        const [fx, fy] = HANDLE_POSITIONS[handle];
        const isRotate = handle === "rotate";
        return (
          <div
            key={handle}
            title={isRotate ? "Rotar" : handle}
            onMouseDown={e => { e.stopPropagation(); onStartDrag(handle, e); }}
            style={{
              position: "absolute",
              left: `${fx * 100}%`,
              top: `${fy * 100}%`,
              width: isRotate ? 10 : 8,
              height: isRotate ? 10 : 8,
              background: isRotate ? "var(--accent)" : "#fff",
              border: "1.5px solid var(--bg)",
              borderRadius: isRotate ? "50%" : 2,
              transform: "translate(-50%, -50%)",
              cursor: isRotate ? "crosshair" : getCursor(handle),
              zIndex: 2,
            }}
          />
        );
      })}

      {/* Línea desde top-center hasta handle de rotación */}
      <div style={{
        position: "absolute",
        left: "50%",
        top: 0,
        width: 1,
        height: `${Math.abs(HANDLE_POSITIONS.rotate[1] * 100)}%`,
        background: "rgba(255,255,255,0.6)",
        transform: "translateX(-50%) translateY(-100%)",
        pointerEvents: "none",
      }} />
    </div>
  );
}

function getCursor(handle: Handle): string {
  switch (handle) {
    case "tl": case "br": return "nwse-resize";
    case "tr": case "bl": return "nesw-resize";
    case "tc": case "bc": return "ns-resize";
    case "ml": case "mr": return "ew-resize";
    default: return "crosshair";
  }
}
