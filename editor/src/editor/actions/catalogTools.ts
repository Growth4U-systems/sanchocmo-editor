import { z } from "zod";
import type { Clip } from "../../compositions/DynamicSequence";
import type { TimelineTool, ToolResult } from "./timelineTools";
import { professionalPacks } from "../../elements/professionalCatalog";

type Execute = (name: string, clips: Clip[], args: unknown) => ToolResult;

const FORMATS = ["horizontal", "vertical", "cuadrado"] as const;

function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/**
 * Conecta al agente con el catálogo profesional (30 variantes ya diseñadas de
 * 10 familias) para que el contenido creado desde el Chat tenga estilo,
 * jerarquía y proporciones resueltos en vez de cajas por defecto inventadas
 * turno a turno. Compone las mismas primitivas validadas (`addClip`/`setTransform`)
 * que el resto de tools, igual que `composeGraphicScene`.
 */
export function catalogTools(run: Execute): TimelineTool[] {
  const search = z.object({
    query: z.string().max(120).optional().describe("Palabras clave de intención: 'titulo', 'cifra', 'lista', 'comparativa', 'cita', 'cta', 'rotulo', 'grafico'…"),
    format: z.enum(FORMATS).optional().describe("Formato del proyecto (horizontal/vertical/cuadrado) — filtra variantes pensadas para ese lienzo."),
    clipType: z.string().optional().describe("Tipo de bloque exacto (ej. 'text', 'bulletlist', 'barchart') si ya se sabe cuál."),
  });
  const add = z.object({
    packId: z.string().describe("Id de una plantilla devuelta por searchDesignCatalog"),
    startSec: z.number().min(0),
    durationSec: z.number().min(0.5).optional().describe("Si se omite, usa la duración por defecto de la plantilla"),
    track: z.number().int().min(2).optional(),
    content: z.record(z.string(), z.unknown()).optional().describe("Textos/datos reales del usuario, mismas claves que las props de la plantilla — sustituyen su contenido de ejemplo"),
  });

  return [
    {
      name: "searchDesignCatalog",
      description:
        "Busca plantillas profesionales ya diseñadas (título, tarjeta, cita, lista, gráfico, comparativa, CTA, rótulo de ponente, apertura/cierre de marca) antes de crear un bloque gráfico desde cero. Úsalo SIEMPRE que el usuario pida un elemento visual de contenido — el resultado tendrá estilo y proporciones resueltos, no una caja por defecto. Solo lectura.",
      schema: search,
      apply: (clips, args): ToolResult => {
        const a = search.parse(args);
        const words = a.query ? normalize(a.query).split(/[^a-z0-9]+/).filter(Boolean) : [];
        const packs = professionalPacks().filter(p =>
          (!a.format || p.tags?.includes(a.format)) &&
          (!a.clipType || p.clipType === a.clipType) &&
          (words.length === 0 || words.some(w => p.tags?.some(t => normalize(t).includes(w)) || normalize(p.name).includes(w))),
        );
        return {
          clips,
          readOnly: true,
          summary: `${packs.length} plantilla(s) encontradas`,
          data: packs.slice(0, 12).map(p => ({
            id: p.id, name: p.name, clipType: p.clipType, tags: p.tags, description: p.description,
          })),
        };
      },
    },
    {
      name: "addFromCatalog",
      description:
        "Añade a la escena una plantilla profesional del catálogo (obtenida con searchDesignCatalog), con su estilo, posición y proporciones ya resueltos. Pasa en `content` los textos/datos reales del usuario para sustituir el contenido de ejemplo — nunca dejes el texto de ejemplo de la plantilla en el resultado final.",
      schema: add,
      apply: (clips, args): ToolResult => {
        const a = add.parse(args);
        const pack = professionalPacks().find(p => p.id === a.packId);
        if (!pack) throw new Error(`No existe ninguna plantilla con id "${a.packId}". Usa searchDesignCatalog primero.`);
        const added = run("addClip", clips, {
          type: pack.clipType,
          startSec: a.startSec,
          durationSec: a.durationSec ?? pack.durationSec,
          track: a.track,
          props: { ...pack.props, ...(a.content ?? {}) },
        });
        if (!pack.transform || !added.focusId) {
          return { ...added, summary: `Añadido "${pack.name}" desde el catálogo.` };
        }
        const positioned = run("setTransform", added.clips, { clipId: added.focusId, ...pack.transform });
        return { ...positioned, focusId: added.focusId, summary: `Añadido "${pack.name}" desde el catálogo.` };
      },
    },
  ];
}
