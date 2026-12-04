import { useId } from "react";
import type { Clip } from "../../compositions/DynamicSequence";
import { MAX_ZOOMS, readZooms, type VideoZoom } from "../../compositions/videoZoom";
import { FPS } from "../utils/constants";

const sec = (frames: number) => Math.round((frames / FPS) * 100) / 100;

/**
 * Zooms / punch-ins de un clip de vídeo, editables a mano: los mismos tramos
 * que escribe la IA con `setVideoZoom`.
 */
export function ZoomEditor({ clip, localFrame, onChange }: {
  clip: Clip;
  /** Frame del cursor relativo al inicio del clip. */
  localFrame: number;
  onChange: (zooms: VideoZoom[]) => void;
}) {
  const id = useId();
  const zooms = readZooms(clip.props.zooms);
  const locked = !!clip.locked;
  const frame = Math.max(0, Math.min(clip.durationFrames - 2, Math.round(localFrame)));
  const update = (index: number, patch: Partial<VideoZoom>) =>
    onChange(zooms.map((z, i) => (i === index ? { ...z, ...patch } : z)).map(z => ({ ...z, end: Math.max(z.start + 2, z.end) })).sort((a, b) => a.start - b.start));
  const frames = (value: string, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round((+value || 0) * FPS)));

  return (
    <details className="r-section inspector-details">
      <summary>Zoom / punch-in{zooms.length ? ` · ${zooms.length}` : ""}</summary>
      <p className="field-hint layers-hint">Acerca la imagen en un tramo para subrayar una frase o cambiar de plano sin cortar.</p>
      {zooms.map((zoom, i) => (
        <div key={i} className="layer-card">
          <div className="layer-body" style={{ borderTop: 0 }}>
            <div className="field-row">
              <div className="field">
                <label htmlFor={`${id}-${i}-start`}>Inicio (s)</label>
                <input id={`${id}-${i}-start`} type="number" min={0} step={0.1} disabled={locked} value={sec(zoom.start)}
                  onChange={e => update(i, { start: frames(e.target.value, 0, clip.durationFrames - 2) })} />
              </div>
              <div className="field">
                <label htmlFor={`${id}-${i}-end`}>Fin (s)</label>
                <input id={`${id}-${i}-end`} type="number" min={0} step={0.1} disabled={locked} value={sec(zoom.end)}
                  onChange={e => update(i, { end: frames(e.target.value, zoom.start + 2, clip.durationFrames) })} />
              </div>
            </div>
            <div className="field">
              <label htmlFor={`${id}-${i}-scale`}>Acercamiento · {Math.round((zoom.scale - 1) * 100)} %</label>
              <input id={`${id}-${i}-scale`} type="range" min={1} max={2} step={0.01} disabled={locked} value={zoom.scale}
                onChange={e => update(i, { scale: +e.target.value })} />
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor={`${id}-${i}-x`}>Foco X %</label>
                <input id={`${id}-${i}-x`} type="number" min={0} max={100} step={1} disabled={locked} value={Math.round(zoom.x)}
                  onChange={e => update(i, { x: Math.max(0, Math.min(100, +e.target.value || 0)) })} />
              </div>
              <div className="field">
                <label htmlFor={`${id}-${i}-y`}>Foco Y %</label>
                <input id={`${id}-${i}-y`} type="number" min={0} max={100} step={1} disabled={locked} value={Math.round(zoom.y)}
                  onChange={e => update(i, { y: Math.max(0, Math.min(100, +e.target.value || 0)) })} />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor={`${id}-${i}-ramp`}>Transición</label>
                <select id={`${id}-${i}-ramp`} disabled={locked} value={zoom.ramp === 0 ? "corte" : "suave"}
                  onChange={e => update(i, { ramp: e.target.value === "corte" ? 0 : 6 })}>
                  <option value="corte">Por corte</option>
                  <option value="suave">Suave</option>
                </select>
              </div>
              <div className="field" style={{ alignSelf: "end" }}>
                <button type="button" className="tpl-btn danger" disabled={locked} aria-label={`Quitar zoom ${i + 1}`} onClick={() => onChange(zooms.filter((_, j) => j !== i))}>Quitar</button>
              </div>
            </div>
          </div>
        </div>
      ))}
      {!locked && zooms.length < MAX_ZOOMS && (
        <div className="layer-preset">
          <button type="button" className="tpl-btn primary"
            onClick={() => onChange([...zooms, { start: frame, end: Math.min(clip.durationFrames, frame + 2 * FPS), scale: 1.15, x: 50, y: 40, ramp: 0 }].sort((a, b) => a.start - b.start))}>
            + Zoom en el cursor
          </button>
        </div>
      )}
    </details>
  );
}
