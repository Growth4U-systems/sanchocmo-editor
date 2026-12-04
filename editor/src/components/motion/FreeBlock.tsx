import { useMemo } from "react";
import { bindDesign } from "../../registry/editableDesign";
import { layersCss, readLayers, splitLayerHtml } from "../../compositions/motionLayers";
import { safeDesignCss } from "../../registry/safeDesign";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { resolveFontFamily } from "../../brand/googleFonts";
import { scopeStylesheet, stableScopeId } from "./scopedStyle";
import { TransformBox } from "./motionLayout";
import {
  FREEBLOCK_DEFAULT_CSS,
  FREEBLOCK_DEFAULT_HTML,
  escapeFreeblockHtml,
} from "../../registry/freeblockDefaults";

export type FreeBlockProps = {
  html?: string;
  editable?: unknown;
  css?: string;
  texto?: string;
  scopeId?: string;
  alineacion?: "left" | "center" | "right";
  fontFamily?: string;
  /** Animación de entrada (frame-driven, compatible con render). Ver freeblockEntrance. */
  animacion?: string;
  /** Capas animadas (`props.layers`): cada una anima los elementos `data-layer` del HTML. */
  layers?: unknown;
  /** El diseño llega hasta el borde de su caja (escenas a pantalla completa, fondos). */
  sinMargen?: boolean;
};

export { FREEBLOCK_DEFAULT_HTML, FREEBLOCK_DEFAULT_CSS };

/**
 * Entrada del freeblock según el frame de progreso p (0→1). Frame-driven (NO CSS
 * @keyframes, que no funcionan en el render headless de Remotion). Devuelve la
 * opacidad y el transform a aplicar al contenedor del freeblock.
 */
function freeblockEntrance(kind: string, p: number): { opacity: number; transform: string } {
  const inv = 1 - p;
  switch (kind) {
    case "none": return { opacity: 1, transform: "none" };
    case "fade": return { opacity: p, transform: "none" };
    case "fade-down": return { opacity: p, transform: `translateY(${(-inv * 5).toFixed(2)}%)` };
    case "scale-in": return { opacity: p, transform: `scale(${(0.92 + p * 0.08).toFixed(3)})` };
    case "slide-left": return { opacity: p, transform: `translateX(${(inv * 8).toFixed(2)}%)` };
    case "slide-right": return { opacity: p, transform: `translateX(${(-inv * 8).toFixed(2)}%)` };
    case "pop": {
      const s = interpolate(p, [0, 0.7, 1], [0.8, 1.04, 1]);
      return { opacity: Math.min(1, p * 1.6), transform: `scale(${s.toFixed(3)})` };
    }
    case "fade-up":
    default: return { opacity: p, transform: `translateY(${(inv * 5).toFixed(2)}%)` };
  }
}

export const FreeBlock: React.FC<FreeBlockProps> = ({
  html,
  editable,
  css,
  texto,
  scopeId: scopeIdProp,
  alineacion = "center",
  fontFamily,
  animacion = "fade-up",
  layers: layersProp,
  sinMargen = false,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();

  const contentHtml = html?.trim() || (texto?.trim()
    ? `<div class="card"><p class="body">${escapeFreeblockHtml(texto)}</p></div>`
    : FREEBLOCK_DEFAULT_HTML);
  const stylesheet = useMemo(() => safeDesignCss(css?.trim() || FREEBLOCK_DEFAULT_CSS), [css]);
  const scopeId = scopeIdProp?.trim() || stableScopeId(`${contentHtml}::${stylesheet}`);
  const scopedCss = useMemo(() => scopeStylesheet(stylesheet, scopeId), [stylesheet, scopeId]);

  // Entrada frame-driven + salida por fundido.
  const enterDur = Math.max(6, Math.min(Math.round(fps * 0.5), Math.floor(durationInFrames * 0.4)));
  const p = interpolate(frame, [0, enterDur], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.out(Easing.cubic),
  });
  const exitOpacity = interpolate(frame, [durationInFrames - 8, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // Con capas, el movimiento lo llevan ellas: la entrada/salida enlatada del
  // bloque entero se apaga para no animar dos veces lo mismo.
  const layers = useMemo(() => readLayers(layersProp), [layersProp]);
  const enter = freeblockEntrance(layers.length ? "none" : animacion, p);
  const opacity = layers.length ? 1 : enter.opacity * exitOpacity;
  const bound = useMemo(() => bindDesign(contentHtml, editable), [contentHtml, editable]);
  const split = useMemo(() => splitLayerHtml(bound, layers), [bound, layers]);
  const layerStyles = layers.length ? layersCss(layers, frame, fps, scopeId, split.unitCounts) : "";

  const justifyMap = { left: "flex-start", center: "center", right: "flex-end" } as const;

  // Progreso total del clip (0→1) — junto a --t (entrada) permite al CSS de la IA
  // animar de forma determinista y sincronizada con el render: p.ej.
  // .bar{width:calc(var(--p)*100%)} o .item{opacity:var(--t)}. Sin @keyframes.
  const totalProgress = durationInFrames > 0 ? Math.min(1, frame / durationInFrames) : 1;
  const frameVars = {
    "--t": p.toFixed(4),
    "--p": totalProgress.toFixed(4),
    "--frame": String(frame),
  } as React.CSSProperties;

  return (
    <TransformBox align="stretch" style={{ opacity, ...(sinMargen ? { padding: 0 } : {}) }}>
      <div
        data-clip-scope={scopeId}
        className="ae-freeblock-root"
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          justifyContent: justifyMap[alineacion],
          alignItems: "stretch",
          containerType: "size",
          transform: enter.transform,
          willChange: "transform",
          ...frameVars,
        }}
      >
        <style dangerouslySetInnerHTML={{ __html: scopedCss }} />
        {layerStyles && <style dangerouslySetInnerHTML={{ __html: layerStyles }} />}
        <div
          className="ae-freeblock-html"
          style={{ fontFamily: resolveFontFamily(fontFamily), maxWidth: "100%", width: "100%", height: "100%" }}
          dangerouslySetInnerHTML={{ __html: split.html }}
        />
      </div>
    </TransformBox>
  );
};
