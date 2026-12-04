import { CLIP_META, AI_BLOCK_TYPES, DEFAULT_TRANSFORMS } from "./index";
import { FREEBLOCK_DESIGN_SYSTEM, pickFreeblockExamples } from "./freeblockLibrary";
import { professionalPacks } from "../elements/professionalCatalog";

// Mismo catálogo profesional que ya usa el Chat (agentLoop/catalogTools.ts vía
// addFromCatalog) y el plan clásico de un turno (directorService.ts), ahora
// también embebido aquí para que "Añadir a la escena"/Montaje (generar-bloques,
// otro flujo de un solo JSON, sin tool-use) puedan referenciarlo por `catalogRef`
// (T03: "mismo contrato del catálogo en AnadirBloquePanel/generar-bloques").
const CATALOG_DOC_FOR_BLOQUES = professionalPacks()
  .map(p => `- ${p.id} → ${p.clipType} (${(p.tags ?? []).filter(t => t !== "profesional" && t !== "editable").join(", ")})`)
  .join("\n");

const CATALOG_NOTE_FOR_BLOQUES = `CATÁLOGO DE PLANTILLAS (opcional): cuando un bloque encaje con una de estas plantillas ya diseñadas (título, tarjeta, cita, lista, gráfico, comparativa, CTA, rótulo, apertura/cierre), pon su id en "catalogRef" — su estilo/proporciones se aplican como base y lo que pongas en "props"/"transform" los sustituye solo donde lo indiques. Si ninguna encaja, omite "catalogRef" y compón el bloque tú mismo como siempre.
${CATALOG_DOC_FOR_BLOQUES}`;

// ─── Contexto de marca (lo fija el servidor por petición desde config.json → brand) ──
export type BrandContext = { name?: string; web?: string; colors?: Record<string, string> };
let brandContext: BrandContext = {};
export function setBrandContext(ctx: BrandContext): void { brandContext = ctx ?? {}; }
export function getBrandContext(): BrandContext { return brandContext; }

const DEFAULT_PALETTE: Record<string, string> = {
  accent: "#22D3EE", primary: "#6366F1", teal: "#0F172A", charcoal: "#1E293B", cream: "#F8FAFC",
};

/** Paleta efectiva (marca del usuario con defaults neutros de respaldo). */
export function effectivePalette(): Record<string, string> {
  return { ...DEFAULT_PALETTE, ...(brandContext.colors ?? {}) };
}

/** Paleta efectiva (marca del usuario o defaults neutros) en formato para prompts. */
export function brandColorsDoc(): string {
  const c = effectivePalette();
  const label = brandContext.name ? `Colores de la marca «${brandContext.name}»` : "Colores de marca";
  const extra = [
    c.secondary ? `secondary ${c.secondary}` : "",
    c.text ? `text ${c.text}` : "",
    c.beige ? `beige ${c.beige}` : "",
    c.white ? `white ${c.white}` : "",
  ].filter(Boolean).join(", ");
  return `${label}: accent ${c.accent} (acento/CTAs), primary ${c.primary} (secundario), teal ${c.teal} (fondo oscuro), charcoal ${c.charcoal}, cream ${c.cream} (texto claro)${extra ? `, ${extra}` : ""}. USA EXACTAMENTE estos hex; no inventes otra paleta.`;
}

/** Sufijo para la persona del prompt: " para la marca «X»" o vacío. */
export function brandSuffix(): string {
  return brandContext.name ? ` para la marca «${brandContext.name}»` : "";
}

/** @deprecated usa brandColorsDoc() — se mantiene como alias para compatibilidad */
export const BRAND_COLORS_DOC = brandColorsDoc();

export const TYPE_STRATEGY_DOC = `Estrategia de tipo (elige el mejor):
- freeblock { html, css, editable }: diseños únicos, tarjetas custom, gradientes, tipografía especial, layouts no estándar
- badge, cta, textbox, quote, bulletlist, steps, statbar, etc.: patrones estándar cuando encajan
- customCss en props: refinar visualmente un bloque tipado sin cambiar a freeblock
- freeblock html debe usar clases CSS definidas en css (ej. .card, .title)
- Todo texto/imagen de freeblock debe tener un campo en props.editable: [{key:"titulo",label:"Título",type:"text",value:"Tu título"}]. En HTML usa {{titulo}}. Tipos: text, image, color, number. No escribas texto fijo si el usuario necesitará editarlo.
- Prioriza componentes tipados para contenido estándar: sus campos son editables y preservan el diseño.`;

/** Reglas OBLIGATORIAS de layout para que el freeblock salga profesional a la primera. */
export const FREEBLOCK_LAYOUT_RULES = `Layout profesional del freeblock (OBLIGATORIO — el elemento se renderiza dentro de una caja de tamaño variable):
- La raíz DEBE llenar la caja: width:100%; height:100%; box-sizing:border-box; display:flex y centrar/repartir el contenido (justify-content + align-items). Nunca dejes la altura al contenido.
- Tipografía RESPONSIVA SIEMPRE: font-size con clamp() + unidad de contenedor cqmin (escala con el lado menor de la caja). Ej: clamp(14px, 6cqmin, 44px). NUNCA px fijos para texto.
- Espaciado generoso: padding de la raíz clamp(18px, 7cqmin, 56px) y gap entre elementos clamp(6px, 2cqmin, 18px). Nada pegado a los bordes.
- Sin desbordes: overflow:hidden en la raíz; overflow-wrap:break-word en textos; object-fit:cover en <img>.
- Jerarquía y acabado premium: título bold grande, subtítulo/cuerpo menor con opacidad ~0.7, line-height 1.15–1.45, border-radius y un acento de color de marca, alto contraste.`;

/** Formato del proyecto (resolución) para componer acorde al lienzo real. */
export type ProjectFormato = { width: number; height: number };

export function formatoLabel(f?: ProjectFormato): string {
  if (!f?.width || !f?.height) return "1920×1080 (16:9 horizontal)";
  const r = f.width / f.height;
  const aspect = r > 1.5 ? "16:9 horizontal"
    : r > 1.05 ? "horizontal ancho"
    : r > 0.95 ? "1:1 cuadrado"
    : r > 0.7 ? "4:5 vertical"
    : "9:16 vertical (Reels/TikTok/Shorts)";
  return `${f.width}×${f.height} (${aspect})`;
}

export function buildFormatoDoc(f?: ProjectFormato): string {
  const vertical = Boolean(f && f.height > f.width);
  const square = Boolean(f && Math.abs(f.width / f.height - 1) < 0.05);
  const lines = [
    `FORMATO DEL VÍDEO: ${formatoLabel(f)}. Compón para ESTE lienzo.`,
  ];
  if (vertical) {
    lines.push(
      "- Vertical: apila en columna, cajas anchas (w 78–92) y más altas; texto más grande; deja libre el 12% superior e inferior (UI de la app).",
      "- Lower-thirds en vertical: y 72–80. Un solo foco por momento.",
    );
  } else if (square) {
    lines.push("- Cuadrado: centra la composición; cajas w 60–88; evita elementos pegados a los bordes.");
  } else {
    lines.push(
      "- Horizontal: usa los tercios; los datos/tarjetas funcionan bien en un lateral (x 28 o 72) si el vídeo muestra a una persona al otro lado.",
      "- Lower-thirds: y 80–88 con w 55–75. Badges/kickers: y 8–14.",
    );
  }
  return lines.join("\n");
}

/** Guía de composición: la IA DEBE posicionar cada bloque (transform en % del canvas). */
export function buildTransformDefaultsDoc(): string {
  const lines = [
    "TRANSFORM (OBLIGATORIO en cada bloque — coordenadas en % del canvas; x/y = CENTRO de la caja, w/h = tamaño):",
    '- Formato: "transform": { "x": 50, "y": 82, "w": 60, "h": 14 } (añade "lockAspect": true solo en logos/avatares).',
    "- COMPONE con intención: no lo dejes todo centrado. Tamaño según jerarquía (dato clave grande, apoyo pequeño).",
    "- Zona segura: deja 4–6% de margen a los bordes. Nunca tapes el centro del vídeo con bloques opacos grandes >6s.",
    "- El contenido LLENA su caja w×h; usa props.escalaTipografia (0.4–3) para afinar el texto si hace falta.",
    "Tamaños de referencia por tipo (parte de aquí y ajusta):",
  ];
  for (const [type, t] of Object.entries(DEFAULT_TRANSFORMS)) {
    if (!t) continue;
    lines.push(`  ${type}: w=${t.w} h=${t.h} x=${t.x} y=${t.y}${t.lockAspect ? " lockAspect" : ""}`);
  }
  return lines.join("\n");
}

/**
 * Sistema de movimiento que la IA puede usar (todo determinista y editable
 * después en el editor: keyframes en la timeline, entrada/salida en el inspector).
 */
export const MOTION_DOC = `MOVIMIENTO (OBLIGATORIO — un gráfico sin motion no es profesional; elige UNA vía por bloque):
0) PRESET (la vía más simple y segura): "motion" en props con uno de:
   "hero" (titulares) · "lower-third" (rótulos inferiores) · "kpi" (datos/números) · "panel" (tarjetas laterales) · "cta" (llamadas a la acción) · "soft" (sutil, para fondos)
   Ej: "props": { "texto": "3.2x ROI", "motion": "kpi" }
1) ENTRADA/SALIDA (control fino, vale para cualquier tipo): añade en props:
   "entrada": fade|fade-up|fade-down|slide-left|slide-right|scale-in|pop  ·  "salida": fade|fade-up|fade-down|slide-left|slide-right|scale-out
   Opcionales: "delayEntrada" (seg, para escalonar bloques que coinciden), "duracionEntrada" (0.3–0.8), "duracionSalida".
   Da SIEMPRE salida a los bloques que terminan antes que el vídeo (que no desaparezcan de golpe).
2) KEYFRAMES ("animations", hermano de props — para movimiento dirigido tipo motion graphics):
   "animations": { "<canal>": [ { "sec": 0, "value": 0 }, { "sec": 0.6, "value": 1, "easing": "ease-out" } ] }
   Canales: opacity (0–1) · x, y (% centro) · w, h (% tamaño) · rotation (grados). sec = segundos desde el inicio DEL BLOQUE.
   Easings: linear | ease-in | ease-out | ease-in-out | hold. Máx 3 canales y 6 puntos por canal. El ÚLTIMO punto de cada canal es el estado de reposo.
   RECETAS (adapta tiempos/valores):
   · hero-in:      y [{sec:0,value:58},{sec:0.6,value:50,easing:"ease-out"}] + opacity [{sec:0,value:0},{sec:0.5,value:1}]
   · lower-third:  x [{sec:0,value:-25},{sec:0.5,value:30,easing:"ease-out"},{sec:D-0.4,value:30},{sec:D,value:-25,easing:"ease-in"}] (D = durationSec)
   · float sutil:  y [{sec:0,value:50},{sec:D/2,value:48.6,easing:"ease-in-out"},{sec:D,value:50,easing:"ease-in-out"}]
   · énfasis:      w [{sec:0,value:36},{sec:0.4,value:42,easing:"ease-out"}] (y h en proporción)
   Movimientos SUTILES (2–10% de desplazamiento). No mezcles animations con entrada/salida en el mismo bloque.
3) FREEBLOCK — motion interno sincronizado con el vídeo vía variables CSS (además de props.animacion para la entrada):
   var(--t) = progreso de entrada 0→1 (con easing) · var(--p) = progreso total del clip 0→1 · var(--frame) = frame actual.
   Ej: .fill{width:calc(var(--p)*78%)} · .item{opacity:var(--t)} · .glow{opacity:calc(0.4 + var(--t)*0.6)}
   NUNCA uses CSS animation/@keyframes ni transition (no se sincronizan con el render): SIEMPRE var(--t)/var(--p).
4) CAPAS ("layers", hermano de props — la vía para motion graphics de verdad en un freeblock: cada elemento se mueve por separado):
   En el html marca cada elemento a animar con data-layer="nombre" (div o inline-block; un span inline no se transforma).
   "layers": [ { "target": "titulo", "split": "word", "stagger": 3, "preset": "rise", "at": 0.2, "duration": 0.5, "out": { "preset": "fade" } },
               { "target": "barra", "origin": "0% 50%", "tracks": { "scaleX": [ { "sec": 0.5, "value": 0, "ease": "snap" }, { "sec": 1.1, "value": 1 } ] } } ]
   · preset (entrada): fade|rise|drop|slide-left|slide-right|scale-in|pop|blur-in|wipe-up|wipe-down|wipe-left|wipe-right|flip-up, con "at" y "duration" en seg.
   · out (salida): fade|rise|drop|slide-left|slide-right|scale-out|blur-out|wipe-*. Más corta que la entrada.
   · split: word|letter|children + stagger (2–4 frames) → cada palabra/letra/hijo entra escalonado.
   · ease: snap|soft|emphasized|accelerate|spring|spring-soft|spring-bouncy. tracks: keyframes propios sobre opacity, x, y, selfX, selfY, scale, scaleX, scaleY, rotate, rotateX, rotateY, blur, clipTop/Right/Bottom/Left, color, background.
   Orden de lectura: primero lo principal, luego lo secundario (desfasa los "at" 0.1–0.3 s). No repitas el mismo preset en todas las capas.
   Con layers NO uses entrada/animacion en ese bloque. Para un fondo o escena a pantalla completa: "sinMargen": true y transform 100×100.`;

export function buildMontarTypesDoc(): string {
  const types = [
    "text", "badge", "cta", "bulletlist", "statbar", "quote", "freeblock",
    "lowerthird", "overlay", "imageoverlay", "intro", "outro", "countup", "steps",
  ] as const;
  const lines: string[] = ["Tipos para montaje (elige los más adecuados):"];
  for (const type of types) {
    const meta = CLIP_META[type];
    if (!meta) continue;
    if (type === "freeblock") {
      lines.push(`- freeblock: { html, css } — diseños premium`);
      continue;
    }
    const props = meta.fields.slice(0, 6).map(f => f.key).join(", ");
    lines.push(`- ${type}: { ${props} }`);
  }
  return lines.join("\n");
}

/**
 * Formato EXACTO de las props de datos (son strings con mini-DSL, NO arrays de
 * objetos). Documentarlo es crítico: sin esto los modelos devuelven arrays y los
 * charts renderizan "[object Object]".
 */
const DATA_PROP_FORMATS: Record<string, string> = {
  "barchart.datos": 'string "Etiqueta|valor" por línea — ej "Enero|45\\nFebrero|62\\nMarzo|78"',
  "linechart.datos": 'string "Etiqueta|valor" por línea — ej "L1|20\\nL2|48\\nL3|75"',
  "areachart.datos": 'string "Etiqueta|valor" por línea',
  "piechart.datos": 'string "Etiqueta|valor" por línea',
  "donutchart.datos": 'string "Etiqueta|valor" por línea',
  "progressbars.datos": 'string "Etiqueta|valor(0-100)" por línea — ej "Ventas|80\\nMarketing|55"',
  "bulletlist.items": 'string con un ítem por línea — ej "Primer punto\\nSegundo punto\\nTercero"',
  "steps.items": "string con un paso por línea",
  "pricing.items": "string con una característica por línea",
  "modulecard.items": "string con una línea por módulo",
  "iconrow.items": 'string "emoji|texto" por línea — ej "🚀|Rápido\\n🔒|Seguro\\n💰|Rentable"',
  "milestones.hitos": 'string "título|subtítulo" por línea — ej "Semana 1|Fundamentos\\nSemana 2|Práctica"',
};

export function buildLlmTypesDocExtended(): string {
  const lines: string[] = ["Tipos permitidos y props (props opcionales; usa las que aporten):"];
  for (const type of AI_BLOCK_TYPES) {
    const meta = CLIP_META[type];
    if (!meta) continue;
    if (type === "freeblock") {
      lines.push(`- freeblock: { html (markup, comillas simples), css (hoja de estilos), animacion?: pop|scale-in|fade-up|slide-left|slide-right|fade } — diseño libre premium`);
      continue;
    }
    const props = meta.fields.map(f => {
      const opts = f.chips ?? f.options;
      const enumPart = opts?.length ? `: ${opts.map(o => o.value).join("|")}` : "";
      const range = f.type === "number" && f.min != null && f.max != null ? `(${f.min}–${f.max})` : "";
      return `${f.key}${enumPart}${range}?`;
    });
    const desc = meta.description ? ` — ${meta.description}` : "";
    lines.push(`- ${type}: { ${props.join(", ")} }${desc}`);
    for (const f of meta.fields) {
      const fmt = DATA_PROP_FORMATS[`${type}.${f.key}`];
      if (fmt) lines.push(`    · ${f.key}: ${fmt}`);
    }
  }
  lines.push("- Cualquier tipo con transform puede incluir props.customCss (CSS extra scoped)");
  lines.push('- Todos los tipos aceptan las props de movimiento "entrada"/"salida"/"delayEntrada" (ver MOVIMIENTO)');
  return lines.join("\n");
}

export function buildGenerarBloquesPrompt(opts: {
  transcripcion?: string;
  brief?: string;
  duracionSeg: number;
  bookmarks?: { frame: number; label?: string }[];
  sceneContext?: { activeName: string; scenes: { name: string; durationSec: number; clipCount: number }[] };
  fps?: number;
  /** Resolución real del proyecto — la composición depende del aspect ratio. */
  formato?: ProjectFormato;
  /** Resumen compacto de los clips ya existentes en la timeline. */
  timelineResumen?: string;
}): string {
  const fps = opts.fps ?? 30;
  const bookmarksDoc = formatBookmarksForPrompt(opts.bookmarks, fps);
  const scenesDoc = formatSceneContextForPrompt(opts.sceneContext);
  const timelineDoc = opts.timelineResumen?.trim()
    ? `\n\nCLIPS YA EXISTENTES EN LA TIMELINE (no los dupliques; evita solapar sus posiciones y tiempos):\n${opts.timelineResumen.trim().slice(0, 2200)}`
    : "";
  const tiposDoc = buildLlmTypesDocExtended();
  const transformDoc = buildTransformDefaultsDoc();
  const rules = `Reglas:
- ${buildFormatoDoc(opts.formato)}
- track 2–4 para gráficos (usa pistas distintas si dos bloques coinciden en el tiempo); colorbg SOLO como fondo breve de un momento concreto (≤6s, nunca todo el vídeo tapando el contenido)
- startSec y durationSec dentro de 0–${opts.duracionSeg} (mín 1s)
- 3–8 bloques, sincronizados con el contenido; escalona con delayEntrada los que empiecen a la vez
- Usa freeblock para momentos visuales destacados (cards, citas estilizadas)
- Usa tipos estándar (badge, bulletlist, cta…) para patrones claros
- ${brandColorsDoc()}
- ${TYPE_STRATEGY_DOC}
${transformDoc}
${MOTION_DOC}
${FREEBLOCK_LAYOUT_RULES}
${FREEBLOCK_DESIGN_SYSTEM}
${pickFreeblockExamples(opts.brief ?? opts.transcripcion ?? "", effectivePalette())}
${CATALOG_NOTE_FOR_BLOQUES}
- CRÍTICO: en html usa SIEMPRE comillas simples para atributos (class='foo', style='...')
- JSON sin markdown: { "plan": "1-2 frases: composición (dónde va cada cosa), ritmo y qué motion usarás", "bloques": [{ "type", "track", "startSec", "durationSec", "transform", "props", "animations"?, "catalogRef"? }] }
- Escribe el "plan" PRIMERO y luego materialízalo en los bloques (coherencia plan → bloques).
- CRÍTICO: escribe el JSON FUERA de cualquier bloque <think>. No omitas el JSON.${bookmarksDoc}${scenesDoc}${timelineDoc}`;

  if (opts.transcripcion?.trim()) {
    const instrucciones = opts.brief?.trim()
      ? `\nINSTRUCCIONES ADICIONALES DEL USUARIO (estilo, contexto, restricciones):\n${opts.brief.trim()}\n`
      : "";
    return `Eres editor de vídeo profesional${brandSuffix()}. Genera bloques gráficos sincronizados con la transcripción.

${tiposDoc}

${rules}
${instrucciones}
TRANSCRIPCIÓN:
${opts.transcripcion.trim().slice(0, 4000)}`;
  }

  return `Eres editor de vídeo profesional${brandSuffix()}. Crea bloques gráficos para un vídeo sobre:
"${opts.brief?.trim() ?? ""}"

Duración total: ${opts.duracionSeg} segundos.

${tiposDoc}

${rules}`;
}

export function formatBookmarksForPrompt(
  bookmarks: { frame: number; label?: string }[] | undefined,
  fps = 30,
): string {
  if (!bookmarks?.length) return "";
  const lines = bookmarks.map(b => {
    const sec = (b.frame / fps).toFixed(1);
    return `- ${sec}s (frame ${b.frame})${b.label ? `: ${b.label}` : ""}`;
  });
  return `

MARCADORES DEL EDITOR (ancla bloques gráficos cerca de estos tiempos; respeta el orden):
${lines.join("\n")}`;
}

export function formatSceneContextForPrompt(
  sceneContext: { activeName: string; scenes: { name: string; durationSec: number; clipCount: number }[] } | undefined,
): string {
  if (!sceneContext?.scenes.length || sceneContext.scenes.length <= 1) return "";
  const lines = sceneContext.scenes.map(s =>
    `- ${s.name}${s.name === sceneContext.activeName ? " (escena activa)" : ""}: ~${s.durationSec}s, ${s.clipCount} clip(s)`,
  );
  return `

ESCENAS DEL PROYECTO (estructura del vídeo; alinea bloques con la escena activa «${sceneContext.activeName}»):
${lines.join("\n")}`;
}

export function buildGenerarElementoPrompt(opts: {
  brief: string;
  count?: number;
  formato?: ProjectFormato;
}): string {
  const tiposDoc = buildLlmTypesDocExtended();
  const n = Math.min(3, Math.max(1, opts.count ?? 1));

  return `Eres diseñador de motion graphics${brandSuffix()}. Crea ${n} ELEMENTO(S) REUTILIZABLE(S) para la biblioteca del editor (presets que el usuario arrastra a la timeline).

${tiposDoc}

${brandColorsDoc()}
${TYPE_STRATEGY_DOC}
- ${buildFormatoDoc(opts.formato)}
${buildTransformDefaultsDoc()}
${MOTION_DOC}
${FREEBLOCK_LAYOUT_RULES}
${FREEBLOCK_DESIGN_SYSTEM}
${pickFreeblockExamples(opts.brief, effectivePalette())}

CRÍTICO: en html usa SIEMPRE comillas simples para atributos (class='foo', style='color:red').
Preferencia: si el brief pide diseño custom, gradientes o look único → freeblock con html+css completos.
Si pide badge, lista, CTA, precio → usa ese clipType (escalan solos).
Incluye transform con el tamaño/posición idóneos para el elemento (w y h entre 15 y 92, x/y entre 0 y 100).
Incluye movimiento: entrada/salida o animations, según MOVIMIENTO.

JSON sin markdown:
{
  "elementos": [{
    "name": "Nombre corto",
    "icon": "emoji",
    "clipType": "freeblock|badge|...",
    "durationSec": 3,
    "transform": { "x": 50, "y": 50, "w": 60, "h": 34 },
    "props": { },
    "animations": { },
    "description": "Para qué sirve"
  }]
}

BRIEF DEL USUARIO:
${opts.brief.trim()}

CRÍTICO: escribe el JSON FUERA de cualquier bloque <think>. No omitas el JSON.`;
}

export function buildRefinarElementoPrompt(opts: {
  brief: string;
  base: {
    name?: string;
    icon?: string;
    clipType?: string;
    props?: Record<string, unknown>;
    transform?: Record<string, unknown>;
    durationSec?: number;
    description?: string;
  };
}): string {
  const tiposDoc = buildLlmTypesDocExtended();
  const baseJson = JSON.stringify({
    name: opts.base.name,
    icon: opts.base.icon,
    clipType: opts.base.clipType,
    props: opts.base.props ?? {},
    transform: opts.base.transform,
    durationSec: opts.base.durationSec ?? 3,
    description: opts.base.description,
  }, null, 2);

  return `Eres diseñador de motion graphics${brandSuffix()}. REFINA un elemento existente del editor según el pedido del usuario.

${tiposDoc}

${brandColorsDoc()}
${TYPE_STRATEGY_DOC}
${buildTransformDefaultsDoc()}
${MOTION_DOC}
${FREEBLOCK_LAYOUT_RULES}
${FREEBLOCK_DESIGN_SYSTEM}

Mantén el mismo clipType salvo que el usuario pida explícitamente cambiar de tipo.
Conserva la estructura general; aplica solo los cambios pedidos (textos, colores, estilo, layout).
Si el elemento es freeblock, MANTÉN el nivel de acabado (clamp + unidades de contenedor, jerarquía, sombras) — nunca simplifiques el CSS existente.
Devuelve UN elemento refinado.

JSON sin markdown:
{
  "elementos": [{
    "name": "Nombre corto",
    "icon": "emoji",
    "clipType": "${opts.base.clipType ?? "badge"}",
    "durationSec": ${opts.base.durationSec ?? 3},
    "props": { },
    "description": "Para qué sirve"
  }]
}

ELEMENTO ACTUAL:
${baseJson}

CAMBIOS SOLICITADOS:
${opts.brief.trim()}

CRÍTICO: escribe el JSON FUERA de cualquier bloque <think>. No omitas el JSON.`;
}

export function buildGenerarProyectoPrompt(opts: {
  transcripcion: string;
  segmentos?: { inicio: number; fin: number; texto: string }[];
  duracionSeg: number;
  plantilla?: string;
  intro?: boolean;
  outro?: boolean;
  captions?: string;
  bloques?: boolean;
  trimSilencios?: boolean;
  silencios?: { inicio: number; fin: number }[];
}): string {
  const tiposDoc = buildLlmTypesDocExtended();
  const segDoc = opts.segmentos?.length
    ? `\nSEGMENTOS (${opts.segmentos.length}):\n${opts.segmentos.slice(0, 30).map(s =>
        `[${s.inicio.toFixed(1)}s–${s.fin.toFixed(1)}s] ${s.texto}`,
      ).join("\n")}`
    : "";

  return `Eres editor senior de vídeo${brandSuffix()}. Analiza la transcripción y propón una edición completa.

PLANTILLA: ${opts.plantilla ?? "leccion"}
DURACIÓN TOTAL: ${opts.duracionSeg} segundos

${tiposDoc}

${brandColorsDoc()}
${TYPE_STRATEGY_DOC}

Genera:
1. "resumen": párrafo corto de la propuesta editorial
2. "cambios": lista de 3–6 acciones que harás (strings)
3. "textos": { titulo, subtitulo, conceptoClave, cta } para intro/outro
4. "bloques": 4–10 gráficos sincronizados (type, track, startSec, durationSec, props)
   - NO incluyas intro text ni outro cta (el servidor los añade)
   - NO incluyas captions (el servidor los añade si se piden)
5. "trimSugerido": { inicio, fin } en segundos si conviene recortar silencios

Reglas bloques:
- track 2 gráficos, track 3 captions (no los generes si captions activo)
- startSec/durationSec dentro de 0–${opts.duracionSeg}, mín 1s
- Sincroniza con segmentos temporales

JSON sin markdown:
{ "resumen", "cambios", "textos", "bloques", "trimSugerido" }

TRANSCRIPCIÓN:
${opts.transcripcion.trim().slice(0, 5000)}${segDoc}`;
}

export type MontarAssetDoc = {
  id: string;
  type: "video" | "image" | "audio";
  name: string;
  prompt: string;
  durationSec: number;
  role?: "timeline" | "referencia";
  transcripcion?: string;
  segmentos?: { inicio: number; fin: number; texto: string }[];
  analisisVisual?: string;
};

export type ReferenciaVisualDoc = {
  name: string;
  prompt: string;
  analisisVisual: string;
};

const TIMELINE_MODEL_DOC = `MODELO DE TIMELINE (AIEditor — 30 FPS):
- track 0 «Vídeo»: clips de vídeo EN SECUENCIA — el primero en startSec=0, el segundo justo después del primero, etc. NUNCA dos vídeos en el mismo startSec salvo montaje paralelo explícito en el brief.
- track 1 «Marca»: intro de marca, outro, watermark (opcional).
- track 2+ «Gráficos»: text, badge, cta, bulletlist, freeblock, statbar… Sincronizados con lo que se dice en el vídeo.
- track 3 «Subtítulos»: lowerthird u overlay si hay captions.
- track 5 «Audio»: música de fondo (volume 0.15–0.35), span desde 0 hasta fin del vídeo.

ORDEN EDITORIAL PROFESIONAL (respeta esta estructura):
1. Hook visual (0–3s): badge o text impactante
2. Intro de marca (opcional): intro o título
3. Desarrollo: vídeos en orden lógico + gráficos que refuerzan cada idea (bulletlist, statbar, quote)
4. Cierre: cta o outro en los últimos 3–5s
5. Logo/watermark: imageoverlay en esquina durante todo el vídeo si hay logo

SINCRONIZACIÓN: usa segmentos de transcripción para colocar gráficos y captions en el segundo exacto donde se menciona cada idea.`;

export type MontarPlanFase = {
  nombre: string;
  inicioSec: number;
  duracionSec: number;
  descripcion: string;
  elementos?: string[];
};

export type MontarPlanPregunta = {
  id: string;
  pregunta: string;
  opciones?: string[];
  requerida?: boolean;
};

export function buildMontarPlanificarPrompt(opts: {
  brief: string;
  assets: MontarAssetDoc[];
  duracionObjetivoSec?: number;
  conversacion?: { role: "user" | "assistant"; content: string }[];
}): string {
  const timelineAssets = opts.assets.filter(a => a.role !== "referencia");
  const assetsDoc = timelineAssets.map(a => {
    const seg = a.segmentos?.length
      ? `\n    segmentos: ${a.segmentos.slice(0, 20).map(s => `[${s.inicio.toFixed(1)}-${s.fin.toFixed(1)}] ${s.texto}`).join(" | ")}`
      : "";
    return `  - id: "${a.id}" | type: ${a.type} | name: ${a.name} | durationSec: ${a.durationSec.toFixed(1)}
    prompt_usuario: "${a.prompt}"${seg}`;
  }).join("\n");

  const convDoc = opts.conversacion?.length
    ? `\nCONVERSACIÓN PREVIA:\n${opts.conversacion.map(m => `${m.role === "user" ? "Usuario" : "Asistente"}: ${m.content}`).join("\n")}\n`
    : "";

  return `Eres director creativo y editor senior de vídeo${brandSuffix()}. ANTES de montar, analiza el brief y los assets y devuelve un PLAN EDITORIAL.

BRIEF:
${opts.brief.trim()}
${convDoc}
ARCHIVOS:
${assetsDoc}

Duración objetivo: ~${opts.duracionObjetivoSec ?? 60}s

${TIMELINE_MODEL_DOC}

${brandColorsDoc()}

Tu trabajo:
1. Analiza si el brief es suficiente o necesitas aclaraciones
2. Propón estructura por fases (intro → desarrollo → cierre)
3. Indica qué elemento usar en cada momento (badge, bulletlist, cta, freeblock…)
4. Si falta información crítica (tono, duración, orden de vídeos, CTA), haz 1–4 preguntas concretas con opciones
5. Si el brief es claro, preguntas puede ser array vacío

JSON sin markdown:
{
  "analisis": "2-4 frases sobre el enfoque editorial",
  "duracionEstimadaSec": 90,
  "estructura": [
    { "nombre": "Hook", "inicioSec": 0, "duracionSec": 3, "descripcion": "...", "elementos": ["badge", "text"] }
  ],
  "preguntas": [
    { "id": "tono", "pregunta": "¿Qué tono prefieres?", "opciones": ["Corporativo", "Cercano", "Urgente"], "requerida": true }
  ],
  "recomendaciones": ["Usar statbar para el dato clave en 0:45", "..."],
  "listoParaMontar": true
}

listoParaMontar=false si faltan respuestas críticas. CRÍTICO: JSON fuera de bloques <think>.`;
}

export function buildMontarProyectoPrompt(opts: {
  brief: string;
  assets: MontarAssetDoc[];
  referencias?: ReferenciaVisualDoc[];
  duracionObjetivoSec?: number;
  formato?: ProjectFormato;
  captions?: string;
  incluirGraficos?: boolean;
  bookmarks?: { frame: number; label?: string }[];
  fps?: number;
  plan?: {
    analisis?: string;
    estructura?: MontarPlanFase[];
    recomendaciones?: string[];
  };
  conversacion?: { role: "user" | "assistant"; content: string }[];
  refinar?: string;
}): string {
  const bookmarksDoc = formatBookmarksForPrompt(opts.bookmarks, opts.fps ?? 30);
  const tiposDoc = buildMontarTypesDoc();
  const timelineAssets = opts.assets.filter(a => a.role !== "referencia");
  const assetsDoc = timelineAssets.map(a => {
    const seg = a.segmentos?.length
      ? `\n    segmentos: ${a.segmentos.slice(0, 20).map(s => `[${s.inicio.toFixed(1)}-${s.fin.toFixed(1)}] ${s.texto}`).join(" | ")}`
      : "";
    const tx = a.transcripcion ? `\n    transcripcion: ${a.transcripcion.slice(0, 1200)}` : "";
    return `  - id: "${a.id}" | type: ${a.type} | name: ${a.name} | durationSec: ${a.durationSec.toFixed(1)}
    prompt_usuario: "${a.prompt}"${tx}${seg}`;
  }).join("\n");

  const refsDoc = [
    ...opts.assets.filter(a => a.role === "referencia" && a.analisisVisual).map(a =>
      `  - ${a.name}: "${a.prompt}"\n    analisis_visual: ${a.analisisVisual}`,
    ),
    ...(opts.referencias ?? []).map(r =>
      `  - ${r.name}: "${r.prompt}"\n    analisis_visual: ${r.analisisVisual}`,
    ),
  ].join("\n");

  const refsSection = refsDoc
    ? `\nREFERENCIAS VISUALES (solo estilo — NO uses assetRef, NO las pongas en timeline):\n${refsDoc}\nAplica colores, tipografía y mood de las referencias a los gráficos (freeblock, badge, text, cta…).\n`
    : "";

  const planDoc = opts.plan
    ? `\nPLAN EDITORIAL APROBADO (síguelo estrictamente):\n${opts.plan.analisis ?? ""}\nFases:\n${(opts.plan.estructura ?? []).map(f =>
      `- ${f.nombre} (${f.inicioSec}s, ${f.duracionSec}s): ${f.descripcion}${f.elementos?.length ? ` → ${f.elementos.join(", ")}` : ""}`,
    ).join("\n")}\n${opts.plan.recomendaciones?.length ? `Recomendaciones: ${opts.plan.recomendaciones.join("; ")}` : ""}\n`
    : "";

  const convDoc = opts.conversacion?.length
    ? `\nCONTEXTO DE CONVERSACIÓN:\n${opts.conversacion.map(m => `${m.role === "user" ? "Usuario" : "Asistente"}: ${m.content}`).join("\n")}\n`
    : "";

  const refinarDoc = opts.refinar?.trim()
    ? `\nAJUSTES SOLICITADOS (aplica sobre la propuesta anterior):\n${opts.refinar.trim()}\n`
    : "";

  return `Eres editor de vídeo profesional${brandSuffix()}. Monta una timeline COMPLETA, ORDENADA y COHERENTE a partir de los archivos del usuario.

BRIEF GLOBAL:
${opts.brief.trim()}
${planDoc}${convDoc}${refinarDoc}${refsSection}
ARCHIVOS EN TIMELINE (usa assetRef solo con estos ids):
${assetsDoc}

${tiposDoc}

${brandColorsDoc()}
${TYPE_STRATEGY_DOC}
- ${buildFormatoDoc(opts.formato)}
${buildTransformDefaultsDoc()}
${MOTION_DOC}
${FREEBLOCK_LAYOUT_RULES}
${FREEBLOCK_DESIGN_SYSTEM}
${pickFreeblockExamples(opts.brief, effectivePalette())}

${TIMELINE_MODEL_DOC}

Notas de transform en el montaje: los clips video/audio NO llevan transform (llenan el lienzo).
imageoverlay/watermark: transform en esquina { "x": 90, "y": 10, "w": 18, "h": 12, "lockAspect": true }.
El resto de gráficos SÍ llevan transform compuesto (ver TRANSFORM arriba).

REGLAS CRÍTICAS DE MONTAJE:
${bookmarksDoc}
- VÍDEOS (track 0): colócalos EN SECUENCIA. Vídeo 1 startSec=0; vídeo 2 startSec = fin del vídeo 1; etc. Respeta prompt_usuario para orden (intro → principal → outro).
- GRÁFICOS (track 2): 3–8 elementos profesionales sincronizados con transcripción/segmentos. Usa freeblock para momentos premium.
- CAPTIONS (track 3): ${opts.captions && opts.captions !== "none" ? `genera ${opts.captions} alineados con segmentos` : "no generes"}
- AUDIO fondo (track 5): assetRef tipo audio, startSec=0, durationSec = duración total
- Media: { "assetRef": "a1", "type": "video|audio|imageoverlay", "trimStartSec": 0 }
- Duración total objetivo: ~${opts.duracionObjetivoSec ?? "suma de vídeos"}s · mínimo 1s/clip · FPS=30
${opts.incluirGraficos === false ? "- Solo media, sin gráficos extra" : "- Calidad broadcast: hook, datos con statbar, lista con bulletlist, cierre con cta"}

Incluye textos: { "titulo", "subtitulo", "cta" } para intro/outro.

JSON sin markdown:
{
  "resumen": "párrafo del montaje",
  "cambios": ["acción 1", "acción 2"],
  "textos": { "titulo": "...", "subtitulo": "...", "cta": "..." },
  "clips": [
    { "assetRef": "a1", "type": "video", "track": 0, "startSec": 0, "durationSec": 10, "trimStartSec": 0, "props": { "volume": 1 } },
    { "type": "badge", "track": 2, "startSec": 0.5, "durationSec": 2.5, "transform": { "x": 50, "y": 12, "w": 34, "h": 9 }, "props": { "texto": "NUEVO", "estilo": "solid", "entrada": "pop", "salida": "fade" } },
    { "type": "bulletlist", "track": 2, "startSec": 12, "durationSec": 5, "transform": { "x": 50, "y": 50, "w": 72, "h": 56 }, "props": { "titulo": "Claves", "items": "Primera clave\\nSegunda clave\\nTercera clave", "entrada": "fade-up", "salida": "fade" } },
    { "type": "cta", "track": 2, "startSec": 55, "durationSec": 4, "transform": { "x": 50, "y": 78, "w": 64, "h": 26 }, "props": { "titulo": "Empieza hoy", "estilo": "solid", "entrada": "scale-in" } }
  ]
}

CRÍTICO: escribe el JSON completo FUERA de cualquier bloque <think>. No omitas el JSON.`;
}

/** Extrae el primer objeto/array JSON balanceado desde `start` */
function extractBalancedJson(text: string, open: "{" | "[" = "{"): string | null {
  const close = open === "{" ? "}" : "]";
  const start = text.indexOf(open);
  if (start < 0) return null;

  let depth = 0;
  let inStr = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (escaped) { escaped = false; continue; }
    if (inStr) {
      if (c === "\\") escaped = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; continue; }
    if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

/** Extrae TODOS los objetos JSON balanceados de nivel superior del texto. */
function extractAllBalancedObjects(text: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < text.length) {
    const start = text.indexOf("{", i);
    if (start < 0) break;
    let depth = 0, inStr = false, escaped = false, end = -1;
    for (let j = start; j < text.length; j++) {
      const c = text[j];
      if (escaped) { escaped = false; continue; }
      if (inStr) {
        if (c === "\\") escaped = true;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') { inStr = true; continue; }
      if (c === "{") depth++;
      else if (c === "}") { depth--; if (depth === 0) { end = j; break; } }
    }
    if (end < 0) break;
    out.push(text.slice(start, end + 1));
    i = end + 1;
  }
  return out;
}

/** Busca JSON dentro de bloques de razonamiento (MiniMax M3, etc.) */
function extractJsonFromThinkingBlocks(raw: string): string | null {
  const patterns = [
    /<think>([\s\S]*?)<\/redacted_thinking>/gi,
    /<think(?:ing)?>([\s\S]*?)<\/think(?:ing)?>/gi,
  ];
  for (const re of patterns) {
    for (const m of raw.matchAll(re)) {
      const inner = m[1]?.trim();
      if (!inner) continue;
      const candidate = extractBalancedJson(inner) ?? extractBalancedJson(inner, "[");
      if (candidate) return candidate;
    }
  }
  return null;
}

/** Quita bloques de razonamiento (MiniMax M3, etc.) antes de parsear JSON.
 *  Si el modelo solo razonó en inglés sin JSON fuera, busca JSON dentro de think blocks. */
export function stripLlmThinking(raw: string): string {
  const fromBlocks = extractJsonFromThinkingBlocks(raw);
  if (fromBlocks) return fromBlocks;

  const stripped = raw
    .replace(/<think>[\s\S]*?<\/redacted_thinking>/gi, "")
    .replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, "")
    .trim();

  if (stripped.includes("{") || stripped.includes("[")) return stripped;

  const fromRaw = extractBalancedJson(raw) ?? extractBalancedJson(raw, "[");
  if (fromRaw) return fromRaw;

  const inner = raw.match(/<(?:redacted_thinking|think(?:ing)?)>([\s\S]*?)<\/(?:redacted_thinking|think(?:ing)?)>/i);
  const innerText = inner?.[1]?.trim();
  if (innerText && (innerText.includes("{") || innerText.includes("["))) return innerText;

  return stripped || raw.trim();
}

/** Repara JSON generado por LLMs: escaneo carácter a carácter para escapar comillas y
 *  saltos de línea literales dentro de strings JSON (error frecuente en HTML/CSS de freeblocks). */
function repairLlmJson(s: string): string {
  const out: string[] = [];
  let inStr = false;
  let escaped = false;

  for (let i = 0; i < s.length; i++) {
    const c = s[i];

    if (escaped) {
      out.push(c);
      escaped = false;
      continue;
    }
    if (c === "\\") {
      escaped = true;
      out.push(c);
      continue;
    }

    if (c === '"') {
      if (!inStr) {
        inStr = true;
        out.push(c);
        continue;
      }
      // Determinar si esta comilla CIERRA el string (siguiente char no-espacio es structural)
      let j = i + 1;
      while (j < s.length && (s[j] === " " || s[j] === "\t")) j++;
      const next = s[j] ?? "";
      if (":,}]\"'\r\n".includes(next) || j >= s.length) {
        inStr = false;
        out.push(c);
      } else {
        // Comilla sin escapar dentro del string → escapar
        out.push('\\"');
      }
      continue;
    }

    if (inStr) {
      // Saltos de línea literales dentro de un string JSON → escapar
      if (c === "\n") { out.push("\\n"); continue; }
      if (c === "\r") { out.push("\\r"); continue; }
      if (c === "\t") { out.push("\\t"); continue; }
    }

    out.push(c);
  }

  return out.join("");
}

/** Extrae JSON aunque venga envuelto en ```json, texto en inglés o bloques think.
 *  Con `opts.expectKey`, prefiere el objeto que contiene esa clave (el ÚLTIMO,
 *  que suele ser la respuesta final tras el razonamiento de modelos como M3). */
export function parseLlmJson<T = unknown>(raw: string, opts?: { expectKey?: string }): T {
  if (opts?.expectKey) {
    let best: T | undefined;
    for (const c of extractAllBalancedObjects(raw)) {
      let parsed: unknown;
      try { parsed = JSON.parse(c); }
      catch { try { parsed = JSON.parse(repairLlmJson(c)); } catch { continue; } }
      if (parsed && typeof parsed === "object" && opts.expectKey in (parsed as Record<string, unknown>)) {
        best = parsed as T; // el último que contiene la clave gana
      }
    }
    if (best !== undefined) return best;
  }

  const sources = [
    stripLlmThinking(raw.trim()),
    extractJsonFromThinkingBlocks(raw),
    extractBalancedJson(raw),
    extractBalancedJson(raw, "["),
  ].filter((s): s is string => !!s);

  for (let t of sources) {
    const fence = t.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
    if (fence) t = fence[1].trim();
    else if (t.startsWith("```")) {
      t = t.replace(/^```(?:json)?\n?/i, "").replace(/\n?```$/i, "");
    }

    // 1. parse directo
    try { return JSON.parse(t) as T; } catch { /* continúa */ }

    // 2. objeto balanceado
    const obj = extractBalancedJson(t) ?? t.match(/\{[\s\S]*\}/)?.[0];
    if (obj) {
      try { return JSON.parse(obj) as T; } catch { /* continúa */ }
      try { return JSON.parse(repairLlmJson(obj)) as T; } catch { /* continúa */ }
    }

    // 3. array balanceado
    const arr = extractBalancedJson(t, "[") ?? t.match(/\[[\s\S]*\]/)?.[0];
    if (arr) {
      try { return JSON.parse(arr) as T; } catch { /* continúa */ }
      try { return JSON.parse(repairLlmJson(arr)) as T; } catch { /* continúa */ }
    }
  }

  const preview = raw.replace(/\s+/g, " ").trim().slice(0, 100);
  throw new Error(`No se pudo extraer JSON de la respuesta IA (${preview}…)`);
}
