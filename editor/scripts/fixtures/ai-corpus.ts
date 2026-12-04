import type { Clip } from "../../src/compositions/DynamicSequence";
export type CorpusCase = { id: string; group: "simple" | "compound" | "design" | "recovery"; instruction: string; actions: { name: string; args: Record<string, unknown> }[]; fails?: boolean };
export const corpusClips = (): Clip[] => [
  { id: "title", type: "text", track: 2, startFrame: 0, durationFrames: 180, props: { titulo: "Conservar contenido", subtitulo: "Dato original" } },
  { id: "audio", type: "audio", track: 4, startFrame: 0, durationFrames: 180, props: { src: "/test.wav", startAt: 2, volume: 1 } },
  { id: "locked", type: "badge", track: 2, startFrame: 240, durationFrames: 90, locked: true, props: { texto: "Fijo" } },
];
const action = (name: string, args: Record<string, unknown>) => ({ name, args });
export const aiCorpus: CorpusCase[] = [
  ...[
    ["Cambia el título a Hola", action("setClipProps", { clipId: "title", props: { titulo: "Hola" } })],
    ["Mueve el título al segundo 2", action("moveClip", { clipId: "title", startSec: 2 })],
    ["Acorta el título a 3 segundos", action("trimClip", { clipId: "title", durationSec: 3 })],
    ["Pon el título en la pista 3", action("moveClip", { clipId: "title", track: 3 })],
    ["Centra el título en una caja 80 por 30", action("setTransform", { clipId: "title", x: 50, y: 50, w: 80, h: 30 })],
    ["Duplica el título", action("duplicateClip", { clipId: "title" })],
    ["Divide el audio en el segundo 3", action("splitClip", { clipId: "audio", atSec: 3 })],
    ["Baja el volumen a la mitad", action("setAudioMix", { clipIds: ["audio"], volume: 0.5 })],
    ["Silencia el audio", action("setAudioMix", { clipIds: ["audio"], muted: true })],
    ["Añade un badge NUEVO al final", action("addClip", { type: "badge", startSec: 11, durationSec: 3, props: { texto: "NUEVO" } })],
  ].map(([instruction, a], i) => ({ id: `simple-${i + 1}`, group: "simple" as const, instruction: instruction as string, actions: [a as ReturnType<typeof action>] })),
  ...[
    ["Crea un badge y después anímalo", [action("addClip", { type: "badge", startSec: 0, durationSec: 3, props: { texto: "NUEVO" } }), action("setKeyframes", { clipId: "$last", opacity: [{ sec: 0, value: 0 }, { sec: 1, value: 1 }] })]],
    ["Duplica el título y cambia el texto de la copia", [action("duplicateClip", { clipId: "title" }), action("setClipProps", { clipId: "$last", props: { titulo: "Copia" } })]],
    ["Divide el audio a 3 segundos y silencia la segunda mitad", [action("splitClip", { clipId: "audio", atSec: 3 }), action("setClipProps", { clipId: "$last", props: { muted: true } })]],
    ["Acorta el título a 2 segundos y muévelo al segundo 3", [action("trimClip", { clipId: "title", durationSec: 2 }), action("moveClip", { clipId: "title", startSec: 3 })]],
    ["Compón título y dos ideas para el cierre", [action("composeGraphicScene", { title: "Resumen", points: ["Idea A", "Idea B"], startSec: 12, durationSec: 6 })]],
    ["Cambia el título y el subtítulo conservando la posición", [action("setClipProps", { clipId: "title", props: { titulo: "Nuevo", subtitulo: "Segunda línea" } })]],
    ["Baja el audio al 30% y añade fundidos de un segundo", [action("setAudioMix", { clipIds: ["audio"], volume: 0.3, fadeInSec: 1, fadeOutSec: 1 })]],
    ["Sustituye el título por un cierre de marca", [action("deleteClip", { clipId: "title" }), action("addClip", { type: "outro", startSec: 0, durationSec: 4, props: { textoCta: "Continuar" } })]],
    ["Mueve el audio a la pista 5 y baja su volumen al 40%", [action("moveClip", { clipId: "audio", track: 5 }), action("setAudioMix", { clipIds: ["audio"], volume: 0.4 })]],
    ["Centra el título y aplica una entrada suave", [action("arrangeClips", { clipIds: ["title"], layout: "center" }), action("applyVisualStyle", { clipIds: ["title"], motion: "soft" })]],
  ].map(([instruction, actions], i) => ({ id: `compound-${i + 1}`, group: "compound" as const, instruction: instruction as string, actions: actions as ReturnType<typeof action>[] })),
  ...["#ffffff", "#ffeeaa", "#00ffaa", "#aabbff", "#ffaaaa"].flatMap((color, i) => [
    { id: `design-${i * 2 + 1}`, group: "design" as const, instruction: `Cambia el color del título a ${color} conservando todo su texto`, actions: [action("applyVisualStyle", { clipIds: ["title"], foreground: color, motion: "soft" })] },
    { id: `design-${i * 2 + 2}`, group: "design" as const, instruction: `Prepara una composición centrada con margen ${i + 4} conservando el contenido`, actions: [action("arrangeClips", { clipIds: ["title"], layout: "center", margin: i + 4 })] },
  ]),
  ...[
    ["No borres un clip bloqueado", action("deleteClip", { clipId: "locked" })],
    ["No muevas un clip bloqueado", action("moveClip", { clipId: "locked", startSec: 1 })],
    ["No cambies el texto bloqueado", action("setClipProps", { clipId: "locked", props: { texto: "Cambio" } })],
    ["Rechaza propiedades inventadas", action("setClipProps", { clipId: "title", props: { madeUp: true } })],
    ["Rechaza una duración negativa", action("trimClip", { clipId: "title", durationSec: -1 })],
    ["No dividas en fragmentos de menos de un segundo", action("splitClip", { clipId: "audio", atSec: 0.1 })],
    ["Informa si no existe el clip", action("moveClip", { clipId: "missing", startSec: 2 })],
    ["No inventes un tipo de clip", action("addClip", { type: "madeUp", startSec: 0, durationSec: 3 })],
    ["No aceptes fundidos mayores que el audio", action("setAudioMix", { clipIds: ["audio"], fadeInSec: 9 })],
    ["No confundas una operación vacía con éxito", action("setClipProps", { clipId: "title", props: {} })],
  ].map(([instruction, a], i) => ({ id: `recovery-${i + 1}`, group: "recovery" as const, instruction: instruction as string, actions: [a as ReturnType<typeof action>], fails: true })),
];
