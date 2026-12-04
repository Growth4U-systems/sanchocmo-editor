import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "aieditor-layout-v1";

export type EditorLayoutState = {
  leftWidth: number;
  /** Ancho del panel izquierdo cuando muestra la IA: un chat necesita más sitio que una lista de bloques. */
  leftWidthIa: number;
  rightWidth: number;
  bottomHeight: number;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  bottomMinimized: boolean;
};

export const LAYOUT_LIMITS = {
  left: { min: 180, max: 440, default: 228, navOnly: 52 },
  leftIa: { min: 300, max: 640, default: 400 },
  right: { min: 220, max: 480, default: 268 },
  bottom: { min: 120, max: 520, default: 260, transportOnly: 40 },
} as const;

const DEFAULT: EditorLayoutState = {
  leftWidth: LAYOUT_LIMITS.left.default,
  leftWidthIa: LAYOUT_LIMITS.leftIa.default,
  rightWidth: LAYOUT_LIMITS.right.default,
  bottomHeight: LAYOUT_LIMITS.bottom.default,
  leftCollapsed: false,
  rightCollapsed: false,
  bottomMinimized: false,
};

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, Math.round(n)));
}

function loadLayout(): EditorLayoutState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT };
    const p = JSON.parse(raw) as Partial<EditorLayoutState>;
    return {
      leftWidth: clamp(p.leftWidth ?? DEFAULT.leftWidth, LAYOUT_LIMITS.left.min, LAYOUT_LIMITS.left.max),
      leftWidthIa: clamp(p.leftWidthIa ?? DEFAULT.leftWidthIa, LAYOUT_LIMITS.leftIa.min, LAYOUT_LIMITS.leftIa.max),
      rightWidth: clamp(p.rightWidth ?? DEFAULT.rightWidth, LAYOUT_LIMITS.right.min, LAYOUT_LIMITS.right.max),
      bottomHeight: clamp(p.bottomHeight ?? DEFAULT.bottomHeight, LAYOUT_LIMITS.bottom.min, LAYOUT_LIMITS.bottom.max),
      leftCollapsed: !!p.leftCollapsed,
      rightCollapsed: !!p.rightCollapsed,
      bottomMinimized: !!p.bottomMinimized,
    };
  } catch {
    return { ...DEFAULT };
  }
}

export function useEditorLayout(leftShowsIa = false) {
  const [layout, setLayout] = useState<EditorLayoutState>(loadLayout);
  const leftKey = leftShowsIa ? "leftWidthIa" : "leftWidth";
  const leftLimits = leftShowsIa ? LAYOUT_LIMITS.leftIa : LAYOUT_LIMITS.left;

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  }, [layout]);

  const setLeftWidth = useCallback((w: number) => {
    setLayout(prev => ({
      ...prev,
      [leftKey]: clamp(w, leftLimits.min, leftLimits.max),
      leftCollapsed: false,
    }));
  }, [leftKey, leftLimits]);

  const setRightWidth = useCallback((w: number) => {
    setLayout(prev => ({
      ...prev,
      rightWidth: clamp(w, LAYOUT_LIMITS.right.min, LAYOUT_LIMITS.right.max),
      rightCollapsed: false,
    }));
  }, []);

  const setBottomHeight = useCallback((h: number) => {
    setLayout(prev => ({
      ...prev,
      bottomHeight: clamp(h, LAYOUT_LIMITS.bottom.min, LAYOUT_LIMITS.bottom.max),
      bottomMinimized: false,
    }));
  }, []);

  const toggleLeftCollapsed = useCallback(() => {
    setLayout(prev => ({ ...prev, leftCollapsed: !prev.leftCollapsed }));
  }, []);

  const toggleRightCollapsed = useCallback(() => {
    setLayout(prev => ({ ...prev, rightCollapsed: !prev.rightCollapsed }));
  }, []);

  const toggleBottomMinimized = useCallback(() => {
    setLayout(prev => ({ ...prev, bottomMinimized: !prev.bottomMinimized }));
  }, []);

  const resetLayout = useCallback(() => setLayout({ ...DEFAULT }), []);

  const resetLeftWidth = useCallback(() => {
    setLayout(prev => ({
      ...prev,
      [leftKey]: leftLimits.default,
      leftCollapsed: false,
    }));
  }, [leftKey, leftLimits]);

  const resetRightWidth = useCallback(() => {
    setLayout(prev => ({
      ...prev,
      rightWidth: LAYOUT_LIMITS.right.default,
      rightCollapsed: false,
    }));
  }, []);

  const resetBottomHeight = useCallback(() => {
    setLayout(prev => ({
      ...prev,
      bottomHeight: LAYOUT_LIMITS.bottom.default,
      bottomMinimized: false,
    }));
  }, []);

  /** Ancho efectivo del panel izquierdo según lo que muestra. */
  const leftWidth = layout[leftKey];
  const leftCol = layout.leftCollapsed ? LAYOUT_LIMITS.left.navOnly : leftWidth;
  const rightCol = layout.rightCollapsed ? 0 : layout.rightWidth;
  const bottomRow = layout.bottomMinimized ? LAYOUT_LIMITS.bottom.transportOnly : layout.bottomHeight;

  const cssVars = {
    "--layout-left-w": `${leftCol}px`,
    "--layout-right-w": `${rightCol}px`,
    "--layout-bottom-h": `${bottomRow}px`,
  } as React.CSSProperties;

  return {
    layout,
    cssVars,
    leftCol,
    leftWidth,
    rightCol,
    bottomRow,
    setLeftWidth,
    setRightWidth,
    setBottomHeight,
    toggleLeftCollapsed,
    toggleRightCollapsed,
    toggleBottomMinimized,
    resetLayout,
    resetLeftWidth,
    resetRightWidth,
    resetBottomHeight,
  };
}
