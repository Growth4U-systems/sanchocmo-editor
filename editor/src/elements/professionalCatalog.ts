import type { ElementPack } from "../registry/elementPack";
import { CLIP_META } from "../registry/clipMeta";

/** Typed content stays editable; variants change layout/motion, never flatten it. */
export function professionalPacks(): ElementPack[] {
  const families = [
    { type: "text", name: "Título editorial", tags: ["titulo", "encabezado", "hook"], props: { titulo: "Una idea que merece atención", subtitulo: "Explica aquí el beneficio principal", fontSizeTitulo: 112, fontSizeSubtitulo: 32 } },
    { type: "modulecard", name: "Tarjeta de contenido", tags: ["tarjeta", "punto", "beneficio"], props: { titulo: "Lo que vas a aprender", subtitulo: "Un paso concreto para avanzar" } },
    { type: "quote", name: "Cita destacada", tags: ["cita", "testimonio"], props: {} },
    { type: "bulletlist", name: "Lista de ideas", tags: ["lista", "puntos", "pasos"], props: { items: "Una idea clara\nUn ejemplo concreto\nUna acción siguiente" } },
    { type: "barchart", name: "Gráfico comparativo", tags: ["grafico", "datos", "cifra", "estadistica"], props: { datos: "Ejemplo A|35\nEjemplo B|65" } },
    { type: "compare", name: "Comparativa", tags: ["comparativa", "versus", "antes-despues"], props: {} },
    { type: "cta", name: "Llamada a la acción", tags: ["cta", "llamada-a-la-accion", "suscribete"], props: {} },
    { type: "lowerthird", name: "Rótulo de ponente", tags: ["rotulo", "nombre", "ponente", "lower-third"], props: { nombre: "Nombre", cargo: "Especialidad", tamanioNombre: 64, fontSizeSecundario: 42 } },
    { type: "intro", name: "Apertura de marca", tags: ["intro", "apertura"], props: {} },
    { type: "outro", name: "Cierre de marca", tags: ["outro", "cierre"], props: {} },
  ] as const;
  return families.flatMap((family) => (["horizontal", "vertical", "cuadrado"] as const).map(format => ({
    version: 2, id: `sys-pro-${family.type}-${format}`, name: `${family.name} · ${format}`,
    icon: CLIP_META[family.type].icon, clipType: family.type,
    props: { ...CLIP_META[family.type].defaultProps, ...family.props, motion: "soft" },
    ...(["intro", "outro"].includes(family.type) ? {} : { transform: { x: 50, y: family.type === "lowerthird" ? 80 : 50,
      w: family.type === "lowerthird" ? 84 : format === "horizontal" && ["modulecard", "barchart"].includes(family.type) ? 62 : format === "horizontal" ? 72 : 86,
      h: family.type === "lowerthird" ? 28 : format === "horizontal" && ["modulecard", "barchart"].includes(family.type) ? 82 : format === "vertical" ? 38 : 58,
      rotation: 0, opacity: 1, lockAspect: false } }),
    durationSec: 6, source: "system", tags: ["profesional", format, "editable", ...family.tags], createdAt: 0,
    description: "Contenido de ejemplo. Edita textos y datos en el inspector antes de exportar.",
  })));
}
