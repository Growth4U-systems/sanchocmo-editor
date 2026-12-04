import type { CSSProperties, ReactNode } from "react";

/** Padding relativo al contenedor del transform box (no px fijos de 1920×1080). */
export const MOTION_PADDING = {
  top: "3% 4% 0",
  center: "2.5% 3.5%",
  bottom: "0 4% 3%",
} as const;

/** Superficie que llena el transform box (w×h del canvas). */
export const FILL_SURFACE: CSSProperties = {
  width: "100%",
  height: "100%",
  maxWidth: "100%",
  maxHeight: "100%",
  boxSizing: "border-box",
  minHeight: 0,
  minWidth: 0,
};

/** Tarjeta/lista que ocupa todo el box y reparte contenido en columna. */
export const CARD_SURFACE: CSSProperties = {
  ...FILL_SURFACE,
  display: "flex",
  flexDirection: "column",
};

export type ScaleOpts = {
  /** Multiplicador global del inspector (escalaTipografia), default 1 */
  escala?: number;
  /** Tamaño en px de referencia — anula el multiplier base */
  px?: number;
  /** Px de referencia para convertir px → unidades de contenedor */
  ref?: number;
};

export type BoxAlign = "center" | "start" | "end" | "stretch";

/**
 * Contenedor flex que llena el transform box.
 * - `posicion`: alineación vertical (arriba / centro / abajo)
 * - `align`: alineación horizontal (izq / centro / der / estirar ancho)
 */
export function TransformBox({
  children,
  posicion = "center",
  align = "stretch",
  style,
}: {
  children: ReactNode;
  posicion?: "top" | "center" | "bottom";
  align?: BoxAlign;
  style?: CSSProperties;
}) {
  const justifyMap = { top: "flex-start", center: "center", bottom: "flex-end" } as const;
  const alignMap = { start: "flex-start", center: "center", end: "flex-end", stretch: "stretch" } as const;

  return (
    <div
      style={{
        ...FILL_SURFACE,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        containerType: "size",
        pointerEvents: "none",
        overflow: "hidden",
        justifyContent: justifyMap[posicion],
        alignItems: alignMap[align],
        padding: MOTION_PADDING[posicion],
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Fondo sólido para export (evita backdrop-filter en headless). */
export function motionCardBackground(colorFondo?: string, fallback = "rgba(29,29,27,0.95)") {
  return colorFondo ?? fallback;
}

/**
 * Tipografía equilibrada: escala con ancho y alto del transform box.
 * Usa cqi/cqb para que al agrandar w/h el texto crezca proporcionalmente.
 */
export function cqFont(multiplier = 1): string {
  const m = Math.max(0.35, multiplier);
  return `min(${m * 5.2}cqi, ${m * 17}cqb)`;
}

/** Convierte px de referencia a unidades de contenedor */
export function pxFont(px: number, referencePx = 28): string {
  return cqFont(px / referencePx);
}

/** Tamaño de iconos, avatares — misma lógica dual */
export function cqSize(multiplier = 1): string {
  const m = Math.max(0.5, multiplier);
  return `min(${m * 11}cqi, ${m * 20}cqb)`;
}

/**
 * Tipografía que respeta escala global + fontSize opcional del inspector.
 * Sin `px`: usa multiplier × escala.
 * Con `px`: convierte px-ref × escala.
 */
export function scaledFont(multiplier = 1, opts: ScaleOpts = {}): string {
  const escala = opts.escala ?? 1;
  if (opts.px != null && opts.px > 0) {
    return pxFont(opts.px * escala, opts.ref ?? 28);
  }
  return cqFont(multiplier * escala);
}

/** Tamaño de iconos, avatares, barras */
export function scaledSize(multiplier = 1, opts: ScaleOpts = {}): string {
  const escala = opts.escala ?? 1;
  if (opts.px != null && opts.px > 0) {
    return pxFont(opts.px * escala, opts.ref ?? 14);
  }
  return cqSize(multiplier * escala);
}

/** Offset de animación en % del contenedor (no px de canvas) */
export function motionSlide(offsetPct: number): string {
  return `${offsetPct}%`;
}

/**
 * Factor de reducción tipográfica por longitud real del texto (0–1).
 *
 * `scaledFont`/`cqFont` solo escalan con el TAMAÑO DE LA CAJA, nunca con
 * cuánto texto hay dentro — así que un título de ejemplo corto en el
 * catálogo ("Una idea que merece atención", 29 car.) puede desbordar la
 * caja en cuanto el usuario pone su contenido real, más largo, al mismo
 * tamaño de fuente fijo. `baseChars` es la longitud de referencia a la que
 * el tamaño nominal (sin ajustar) ya encaja; por encima, se reduce con raíz
 * cuadrada (evita saltos bruscos) hasta `min`.
 */
export function textLengthFactor(text: string | undefined, baseChars: number, min = 0.55): number {
  const len = (text ?? "").trim().length;
  if (len <= baseChars) return 1;
  return Math.max(min, Math.sqrt(baseChars / len));
}
