import { z } from "zod";
import { CLIP_META } from "../../registry/clipMeta";
import type { Clip } from "../../compositions/DynamicSequence";
import type { TimelineTool, ToolResult } from "./timelineTools";

type Execute = (name: string, clips: Clip[], args: unknown) => ToolResult;
const idsSchema = z.array(z.string()).min(1).max(40).refine(ids => new Set(ids).size === ids.length, "IDs duplicados");

/** Semantic actions compose the exact same validated primitives as the editor. */
export function semanticTools(run: Execute): TimelineTool[] {
  const style = z.object({ clipIds: idsSchema, background: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    foreground: z.string().regex(/^#[0-9a-f]{6}$/i).optional(), accent: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
    fontFamily: z.string().optional(), motion: z.enum(["hero", "lower-third", "kpi", "panel", "cta", "soft"]).optional() });
  const layout = z.object({ clipIds: idsSchema.max(6), layout: z.enum(["stack", "columns", "center"]), margin: z.number().min(3).max(15).default(8) });
  const audio = z.object({ clipIds: idsSchema, volume: z.number().min(0).max(1).optional(), muted: z.boolean().optional(),
    fadeInSec: z.number().min(0).max(10).optional(), fadeOutSec: z.number().min(0).max(10).optional() });
  const scene = z.object({ title: z.string().min(1).max(120), points: z.array(z.string().min(1).max(160)).min(1).max(5),
    startSec: z.number().min(0), durationSec: z.number().min(3).max(60) });
  const lookup = (clips: Clip[], id: string) => { const c = clips.find(c => c.id === id); if (!c) throw new Error(`No existe el clip ${id}`); return c; };
  return [
    { name: "applyVisualStyle", description: "Aplica colores, fuente y movimiento a clips tipados conservando TODOS sus textos y datos. En HTML usa setClipProps sobre campos editable; no inventa vínculos.", schema: style,
      apply: (clips, args) => {
        const a = style.parse(args); let work = clips;
        for (const id of a.clipIds) {
          const c = lookup(work, id);
          if (c.props.html) throw new Error(`${id}: diseño HTML; edita sus campos vinculados.`);
          const patch: Record<string, unknown> = {};
          for (const f of CLIP_META[c.type].fields) {
            if (f.type === "color") {
              const value = /fondo|background/i.test(f.key) ? a.background : /barra|borde|acento|accent/i.test(f.key) ? a.accent : a.foreground;
              if (value) patch[f.key] = value;
            }
            if (f.key === "fontFamily" && a.fontFamily) patch.fontFamily = a.fontFamily;
          }
          if (a.motion) patch.motion = a.motion;
          if (Object.keys(patch).some(k => patch[k] !== c.props[k])) work = run("setClipProps", work, { clipId: id, props: patch }).clips;
        }
        return { clips: work, summary: `Estilo preparado para ${a.clipIds.length} elementos; contenido conservado.` };
      } },
    { name: "arrangeClips", description: "Distribuye las cajas de los clips seleccionados en filas (stack), columnas o centradas, dentro del lienzo actual. Conserva contenido y tiempos. No cambia la resolución del proyecto.", schema: layout,
      apply: (clips, args) => {
        const a = layout.parse(args); let work = clips;
        const count = a.clipIds.length; const area = 100 - 2 * a.margin; const gap = 3;
        a.clipIds.forEach((id, i) => {
          const horizontal = a.layout === "columns"; const cell = (area - gap * (count - 1)) / count;
          const center = a.margin + cell / 2 + i * (cell + gap);
          const patch = { x: horizontal ? center : 50, y: a.layout === "stack" ? center : 50,
            w: horizontal ? cell : area, h: a.layout === "stack" ? cell : area };
          if (Object.entries(patch).some(([k, v]) => lookup(work, id).transform?.[k as keyof NonNullable<Clip["transform"]>] !== v)) {
            work = run("setTransform", work, { clipId: id, ...patch }).clips;
          }
        });
        return { clips: work, summary: `Distribución ${a.layout} preparada para ${count} elementos.` };
      } },
    { name: "setAudioMix", description: "Ajusta volumen/mute y fundidos del audio. Fundidos en segundos (solo clips audio); conserva recorte y contenido.", schema: audio,
      apply: (clips, args) => {
        const a = audio.parse(args); let work = clips;
        for (const id of a.clipIds) {
          const c = lookup(work, id);
          if (!["audio", "video"].includes(c.type)) throw new Error(`${id} no es audio ni vídeo.`);
          const patch: Record<string, unknown> = {};
          if (a.volume != null) patch.volume = a.volume;
          if (a.muted != null) patch.muted = a.muted;
          if (a.fadeInSec != null || a.fadeOutSec != null) {
            if (c.type !== "audio") throw new Error("Los fundidos de esta herramienta requieren un clip de audio.");
            if (a.fadeInSec != null) patch.fadeIn = Math.round(a.fadeInSec * 30);
            if (a.fadeOutSec != null) patch.fadeOut = Math.round(a.fadeOutSec * 30);
            if (Number(patch.fadeIn ?? c.props.fadeIn ?? 0) + Number(patch.fadeOut ?? c.props.fadeOut ?? 0) > c.durationFrames) throw new Error("Los fundidos exceden la duración del clip.");
          }
          if (Object.keys(patch).some(k => patch[k] !== c.props[k])) work = run("setClipProps", work, { clipId: id, props: patch }).clips;
        }
        return { clips: work, summary: "Mezcla de audio preparada." };
      } },
    { name: "composeGraphicScene", description: "Compone título y lista de ideas editables sobre la escena actual. No crea una escena de proyecto nueva ni modifica clips existentes.", schema: scene,
      apply: (clips, args) => {
        const a = scene.parse(args);
        const title = run("addClip", clips, { type: "text", props: { titulo: a.title }, startSec: a.startSec, durationSec: a.durationSec });
        const body = run("addClip", title.clips, { type: "bulletlist", props: { items: a.points.join("\n") }, track: 3, startSec: a.startSec, durationSec: a.durationSec });
        let work = run("setTransform", body.clips, { clipId: title.focusId, x: 50, y: 24, w: 84, h: 22 }).clips;
        work = run("setTransform", work, { clipId: body.focusId, x: 50, y: 62, w: 84, h: 46 }).clips;
        return { clips: work, focusId: body.focusId, data: { clipIds: [title.focusId, body.focusId] }, summary: "Composición editable de título y lista preparada." };
      } },
  ];
}
