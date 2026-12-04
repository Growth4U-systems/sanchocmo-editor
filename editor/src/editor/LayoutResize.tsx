export function LayoutResizeZone({
  axis,
  edge,
  getStartValue,
  onCommit,
  onToggleCollapse,
  onReset,
  collapsed,
  collapseTitle,
  title,
}: {
  axis: "left" | "right" | "bottom";
  /** For vertical handles: which edge of the parent panel to attach to */
  edge?: "left" | "right";
  getStartValue: () => number;
  onCommit: (value: number) => void;
  onToggleCollapse?: () => void;
  onReset?: () => void;
  collapsed?: boolean;
  collapseTitle?: string;
  title?: string;
}) {
  const className = [
    "layout-resize-zone",
    axis === "left" && "layout-resize-zone--left",
    axis === "right" && edge === "right" && "layout-resize-zone--right-edge",
    axis === "right" && edge !== "right" && "layout-resize-zone--right",
    axis === "bottom" && "layout-resize-zone--bottom",
  ].filter(Boolean).join(" ");

  const collapseIcon = axis === "left"
    ? (collapsed ? "▶" : "◀")
    : axis === "right"
      ? (collapsed ? "◀" : "▶")
      : (collapsed ? "▲" : "▼");

  return (
    <div className={className} title={title}>
      {onToggleCollapse && (
        <button
          type="button"
          className="layout-collapse-btn"
          title={collapseTitle}
          onClick={e => { e.stopPropagation(); onToggleCollapse(); }}
          onMouseDown={e => e.stopPropagation()}
        >
          {collapseIcon}
        </button>
      )}
      <div
        className="layout-resize-grab"
        onDoubleClick={e => {
          e.preventDefault();
          e.stopPropagation();
          onReset?.();
        }}
        onMouseDown={e => {
          e.preventDefault();
          const startX = e.clientX;
          const startY = e.clientY;
          const startVal = getStartValue();

          const onMove = (me: MouseEvent) => {
            if (axis === "left") {
              onCommit(startVal + (me.clientX - startX));
            } else if (axis === "right") {
              onCommit(startVal - (me.clientX - startX));
            } else {
              onCommit(startVal - (me.clientY - startY));
            }
          };
          const onUp = () => {
            document.removeEventListener("mousemove", onMove);
            document.removeEventListener("mouseup", onUp);
            document.body.classList.remove("is-resizing", "layout-resize-row");
          };
          document.body.classList.add("is-resizing");
          if (axis === "bottom") document.body.classList.add("layout-resize-row");
          document.addEventListener("mousemove", onMove);
          document.addEventListener("mouseup", onUp);
        }}
        role="separator"
        aria-orientation={axis === "bottom" ? "horizontal" : "vertical"}
      />
    </div>
  );
}

export function LayoutExpandTab({
  side,
  onClick,
  title,
}: {
  side: "left" | "right";
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      className={`layout-expand-tab layout-expand-tab--${side}`}
      onClick={onClick}
      title={title}
    >
      {side === "left" ? "▶" : "◀"}
    </button>
  );
}
