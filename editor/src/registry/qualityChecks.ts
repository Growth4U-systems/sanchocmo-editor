import { CLIP_META } from "./clipMeta";
import type { Clip } from "../compositions/DynamicSequence";
import { editableFields } from "./editableDesign";
import { MIN_CLIP_FRAMES } from "../editor/utils/constants";

export type QualityIssue = { clipId: string; level: "error" | "warning"; message: string };
export function inspectTimeline(clips: Clip[]): QualityIssue[] {
  const issues: QualityIssue[] = [];
  const ids = new Set<string>();
  for (const c of clips) {
    if (!c || typeof c.id !== "string" || !CLIP_META[c.type] || !c.props || typeof c.props !== "object" || Array.isArray(c.props)) { issues.push({ clipId: c?.id ?? "?", level: "error", message: "Estructura de clip inválida." }); continue; }
    const add = (level: QualityIssue["level"], message: string) => issues.push({ clipId: c.id, level, message });
    if (ids.has(c.id)) add("error", "Identificador de clip duplicado.");
    ids.add(c.id);
    // Las transiciones son overlays de corte, no clips de contenido: no están
    // sujetas al mínimo de un segundo, solo a tener una duración positiva.
    const minFrames = c.type === "transition" ? 1 : MIN_CLIP_FRAMES;
    if (!Number.isSafeInteger(c.startFrame) || c.startFrame < 0 || !Number.isSafeInteger(c.durationFrames) || c.durationFrames < minFrames) {
      add("error", c.type === "transition" ? "Tiempo inválido en la transición." : "Tiempo inválido: duración mínima de un segundo.");
    }
    if (!Number.isSafeInteger(c.track) || c.track < 0) add("error", "Pista inválida.");
    const t = c.transform;
    if (t && (![t.x, t.y, t.w, t.h, t.rotation, t.opacity].every(Number.isFinite) || t.w <= 0 || t.h <= 0 || t.opacity < 0 || t.opacity > 1)) add("error", "Transformación inválida.");
    if (t && (t.x - t.w / 2 < 0 || t.x + t.w / 2 > 100 || t.y - t.h / 2 < 0 || t.y + t.h / 2 > 100)) add("warning", "Parte del elemento queda fuera del lienzo; confirma que sea intencional.");
    if (["video", "audio", "imageoverlay"].includes(c.type) && !c.props.src && !c.props.serverSrc) add("error", "Falta el recurso multimedia.");
    const html = typeof c.props.html === "string" ? c.props.html : "";
    if (html && !editableFields(c.props.editable).length) add("warning", "Diseño HTML sin campos vinculados; puedes convertirlo desde el inspector.");
    if (/\bon\w+\s*=|<\s*(script|iframe|object|embed)|javascript\s*:/i.test(html)) add("warning", "Se ha excluido contenido HTML activo del render. El original se conserva.");
    const text = editableFields(c.props.editable).filter(f => f.type === "text").map(f => f.value).join(" ") ||
      Object.entries(c.props).filter(([key, value]) => /^(texto|titulo|subtitulo|nombre|items|cita)$/.test(key) && typeof value === "string").map(([, value]) => value).join(" ");
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    if (words > 5 && c.durationFrames / 30 < words / 3) add("warning", "Poco tiempo de lectura para la cantidad de texto.");
  }
  return issues;
}
