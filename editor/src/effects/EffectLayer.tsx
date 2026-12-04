import type { ReactNode } from "react";
import { readClipEffects } from "./registry";
import { maskClipPath } from "./masks";

type Props = Record<string, unknown> & { children: ReactNode };

export function EffectLayer(props: Props) {
  const fx = readClipEffects(props);
  const filters: string[] = [];
  if (fx.effectBlur > 0) filters.push(`blur(${fx.effectBlur}px)`);
  if (fx.effectBrightness !== 100) filters.push(`brightness(${fx.effectBrightness / 100})`);
  if (fx.effectContrast !== 100) filters.push(`contrast(${fx.effectContrast / 100})`);
  if (fx.effectSaturation !== 100) filters.push(`saturate(${fx.effectSaturation / 100})`);

  const clipPath = maskClipPath(fx);

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
        overflow: "hidden",
        filter: filters.length ? filters.join(" ") : undefined,
        clipPath,
        WebkitClipPath: clipPath,
      }}
    >
      {props.children}
      {fx.effectVignette > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            background: `radial-gradient(ellipse at center, transparent ${Math.round((1 - fx.effectVignette) * 55)}%, rgba(0,0,0,${(fx.effectVignette * 0.9).toFixed(2)}) 100%)`,
          }}
        />
      )}
    </div>
  );
}
