import React, { useEffect, useRef, useState } from "react";

export type ContextMenuItem = {
  label: string;
  shortcut?: string;
  onClick?: () => void;
  disabled?: boolean;
  danger?: boolean;
  children?: ContextMenuItem[];
};

type ContextMenuProps = {
  x: number;
  y: number;
  items: ContextMenuItem[];
  onClose: () => void;
};

function MenuButton({
  item,
  onClose,
}: {
  item: ContextMenuItem;
  onClose: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [flipLeft, setFlipLeft] = useState(false);
  const subRef = useRef<HTMLDivElement>(null);
  const hasChildren = Boolean(item.children?.length);

  useEffect(() => {
    if (!open || !subRef.current) return;
    const rect = subRef.current.getBoundingClientRect();
    setFlipLeft(rect.right > window.innerWidth - 8);
  }, [open]);

  if (item.label === "—") {
    return <div style={{ height: 1, background: "var(--border-soft)", margin: "4px 0" }} />;
  }

  const btnStyle: React.CSSProperties = {
    display: "flex",
    width: "100%",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 24,
    padding: "7px 14px",
    background: open ? "var(--surface)" : "none",
    border: "none",
    color: item.danger ? "var(--danger)" : item.disabled ? "var(--text-3)" : "var(--text)",
    fontSize: 12,
    fontFamily: "inherit",
    cursor: item.disabled ? "default" : "pointer",
    textAlign: "left",
    position: "relative",
  };

  return (
    <div
      style={{ position: "relative" }}
      onMouseEnter={() => { if (!item.disabled && hasChildren) setOpen(true); }}
      onMouseLeave={() => { if (hasChildren) setOpen(false); }}
    >
      <button
        type="button"
        disabled={item.disabled}
        onClick={() => {
          if (item.disabled) return;
          if (hasChildren) return;
          item.onClick?.();
          onClose();
        }}
        style={btnStyle}
        onMouseEnter={e => { if (!item.disabled && !hasChildren) e.currentTarget.style.background = "var(--surface)"; }}
        onMouseLeave={e => { if (!open) e.currentTarget.style.background = "none"; }}
      >
        <span>{item.label}</span>
        {item.shortcut ? (
          <span style={{ fontSize: 10, color: "var(--text-3)" }}>{item.shortcut}</span>
        ) : hasChildren ? (
          <span style={{ fontSize: 10, color: "var(--text-3)" }}>▸</span>
        ) : null}
      </button>
      {open && hasChildren && (
        <div
          ref={subRef}
          style={{
            position: "absolute",
            left: flipLeft ? "auto" : "100%",
            right: flipLeft ? "100%" : "auto",
            top: 0,
            minWidth: 180,
            background: "var(--panel-alt)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-sm)",
            boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
            padding: "4px 0",
            zIndex: 1,
          }}
        >
          {item.children!.map(child => (
            <MenuButton key={child.label} item={child} onClose={onClose} />
          ))}
        </div>
      )}
    </div>
  );
}

export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });

  // Ajusta la posición si el menú se sale del viewport
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    setPos({
      x: x + width  > vw - margin ? Math.max(margin, vw - width  - margin) : x,
      y: y + height > vh - margin ? Math.max(margin, vh - height - margin) : y,
    });
  }, [x, y, items]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const style: React.CSSProperties = {
    position: "fixed",
    left: pos.x,
    top: pos.y,
    zIndex: 1000,
    minWidth: 200,
    background: "var(--panel-alt)",
    border: "1px solid var(--border)",
    borderRadius: "var(--radius-sm)",
    boxShadow: "0 8px 24px rgba(0,0,0,0.45)",
    padding: "4px 0",
    fontFamily: "var(--font)",
  };

  return (
    <div ref={ref} className="context-menu" style={style} onContextMenu={e => e.preventDefault()}>
      {items.map((item, i) => (
        <MenuButton key={item.label === "—" ? `sep-${i}` : item.label} item={item} onClose={onClose} />
      ))}
    </div>
  );
}
