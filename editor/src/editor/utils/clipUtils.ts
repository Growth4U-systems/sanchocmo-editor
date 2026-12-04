import type { Clip } from "../../compositions/DynamicSequence";
import { withDefaultTransform } from "../../registry";
import { uid } from "./constants";

// ─── Tipos de plantillas predefinidas ──────────────────────────────────────────
export type TemplateId = "promo" | "leccion" | "pildora" | "testimonio" | "blank";

/** Proyecto vacío — sin clips */
export function makeBlankClips(): Clip[] {
  return [];
}

// ─── Genera los clips iniciales para una plantilla del sistema ─────────────────
export function makeClips(template: TemplateId): Clip[] {
  if (template === "blank") return [];
  const wt = (c: Clip): Clip => withDefaultTransform(c);
  if (template === "leccion") return [
    { id: uid(), type: "intro",     track: 0, startFrame: 0,   durationFrames: 90,  props: { mostrarTagline: true } },
    { id: uid(), type: "video",     track: 0, startFrame: 90,  durationFrames: 300, props: { src: "", serverSrc: "", startAt: 0 } },
    { id: uid(), type: "outro",     track: 0, startFrame: 390, durationFrames: 120, props: { urlWeb: "", textoCta: "Suscríbete" } },
    wt({ id: uid(), type: "watermark", track: 1, startFrame: 90,  durationFrames: 300, props: {}, locked: true }),
    wt({ id: uid(), type: "text",      track: 2, startFrame: 90,  durationFrames: 120, props: { titulo: "Módulo 1 · Introducción", subtitulo: "Tu Marca", posicion: "center", tema: "dark" } }),
  ];
  if (template === "promo") return [
    { id: uid(), type: "video",     track: 0, startFrame: 0,   durationFrames: 300, props: { src: "", serverSrc: "", startAt: 0 } },
    wt({ id: uid(), type: "watermark", track: 1, startFrame: 0,   durationFrames: 300, props: {}, locked: true }),
    wt({ id: uid(), type: "text",      track: 2, startFrame: 0,   durationFrames: 100, props: { titulo: "Conoce el nuevo producto", subtitulo: "Tu Marca", posicion: "center", tema: "dark", motion: "hero" } }),
    wt({ id: uid(), type: "cta",       track: 2, startFrame: 210, durationFrames: 90,  props: { titulo: "Empieza hoy", subtitulo: "Prueba gratuita de 14 días", boton: "Crear cuenta →", emoji: "🚀", posicion: "bottom", estilo: "pill", motion: "cta" } }),
  ];
  if (template === "pildora") return [
    { id: uid(), type: "video",     track: 0, startFrame: 0,   durationFrames: 300, props: { src: "", serverSrc: "", startAt: 0 } },
    wt({ id: uid(), type: "watermark", track: 1, startFrame: 0,   durationFrames: 300, props: {}, locked: true }),
    wt({ id: uid(), type: "text",      track: 2, startFrame: 0,   durationFrames: 90,  props: { titulo: "3 claves en 60 segundos", subtitulo: "", posicion: "center", tema: "dark" } }),
    wt({ id: uid(), type: "overlay",   track: 2, startFrame: 120, durationFrames: 80,  props: { texto: "Hazlo simple, hazlo hoy", acento: "hoy", posicion: "bottom" } }),
  ];
  // testimonio
  return [
    { id: uid(), type: "video",      track: 0, startFrame: 0,   durationFrames: 300, props: { src: "", serverSrc: "", startAt: 0 } },
    wt({ id: uid(), type: "watermark",  track: 1, startFrame: 0,   durationFrames: 300, props: {}, locked: true }),
    wt({ id: uid(), type: "lowerthird", track: 2, startFrame: 0,   durationFrames: 120, props: { nombre: "Nombre Apellido", cargo: "Fundador · Tu Marca" } }),
    wt({ id: uid(), type: "overlay",    track: 2, startFrame: 105, durationFrames: 100, props: { texto: "Los resultados llegaron el primer mes.", acento: "resultados", posicion: "center" } }),
  ];
}
