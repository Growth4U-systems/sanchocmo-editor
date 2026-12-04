/**
 * Librería de diseño para freeblocks generados por IA (Fase 1+2).
 * - FREEBLOCK_DESIGN_SYSTEM: kit de marca (fuentes, paleta, escalas, principios).
 * - FREEBLOCK_GALLERY: ejemplos premium curados (few-shot).
 * - pickFreeblockExamples: inyecta los 2 ejemplos más afines al brief.
 *
 * Las 7 Google Fonts se cargan globalmente (ver brand/googleFonts.ts), así que el
 * CSS puede referenciarlas por nombre: 'Figtree','Inter','Poppins','Roboto',
 * 'Open Sans','Montserrat','Lora'. Nada de backdrop-filter (falla en render headless).
 */

export const FREEBLOCK_DESIGN_SYSTEM = `KIT DE DISEÑO (aplícalo para un acabado profesional y visual):
- FUENTES (font-family): 'Montserrat'/'Poppins' para titulares con carácter · 'Inter'/'Figtree' para UI y cuerpo · 'Lora' (serif) para citas/editorial. Combina como máximo 2 fuentes. Declara siempre font-family en la raíz.
- PALETA: usa los colores de marca indicados en el prompt (fondo oscuro, texto claro, un acento para CTAs y detalles). Texto claro sobre fondo oscuro; usa el acento con moderación (10–20% de la superficie), no lo satures.
- ESPACIADO (unidades cqmin, escalan con la caja): gap 2–3cqmin · padding raíz 6–9cqmin · radius 3–5cqmin.
- PROFUNDIDAD: sombra suave box-shadow:0 12px 40px rgba(0,0,0,.4) · borde sutil 1px rgba(255,255,255,.08) · opcional glow radial de acento con ::before (position:absolute;inset:0). NO uses backdrop-filter.
- JERARQUÍA: un titular grande y bold + un apoyo menor con opacidad ~0.65. line-height 1.05–1.15 en títulos, 1.35–1.45 en cuerpo. letter-spacing -.02em en títulos grandes; +.12em y uppercase en kickers/etiquetas.
- PRINCIPIOS: mucho aire, alto contraste, alineación consistente, máximo 3 niveles de información. Detalle premium: gradientes sutiles, número/acento con gradiente (-webkit-background-clip:text). Menos es más.
- ANIMACIÓN: props.animacion (hermana de html/css) para la entrada: "pop" (números, datos) · "scale-in" (tarjetas) · "slide-left"/"slide-right" · "fade-up" (por defecto) · "fade". Para motion interno sincronizado usa las variables var(--t) (entrada 0→1), var(--p) (progreso total 0→1) en el CSS: .fill{width:calc(var(--p)*80%)} · .sub{opacity:var(--t)}. PROHIBIDO CSS animation/@keyframes/transition (no se sincronizan con el render).`;

export type FreeblockExample = {
  name: string;
  tags: string[];
  html: string;
  css: string;
};

export const FREEBLOCK_GALLERY: FreeblockExample[] = [
  {
    name: "Hero con gradiente",
    tags: ["hero", "portada", "intro", "anuncio", "curso", "titulo", "bienvenida", "lanzamiento", "cabecera"],
    html: "<div class='fb'><span class='kicker'>LANZAMIENTO</span><h1 class='ttl'>Lleva tu producto más lejos</h1><p class='sub'>Resultados medibles desde la primera semana</p></div>",
    css: ".fb{width:100%;height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:clamp(8px,2.2cqmin,20px);padding:clamp(24px,8cqmin,64px);font-family:'Montserrat',sans-serif;background:radial-gradient(120% 120% at 50% 0%,#1E3A5F 0%,#0F172A 45%,#0B1220 100%);border-radius:clamp(14px,3.5cqmin,28px);overflow:hidden;position:relative}.fb::before{content:'';position:absolute;inset:0;background:radial-gradient(60% 50% at 50% -10%,rgba(34,211,238,.18),transparent 70%);pointer-events:none}.kicker{position:relative;font-size:clamp(10px,2.4cqmin,15px);font-weight:700;letter-spacing:.16em;color:#22D3EE;text-transform:uppercase}.ttl{position:relative;margin:0;font-size:clamp(26px,8.5cqmin,60px);font-weight:800;line-height:1.05;letter-spacing:-.02em;color:#F8FAFC}.sub{position:relative;margin:0;font-size:clamp(13px,3.4cqmin,22px);color:rgba(248,250,252,.7);line-height:1.35}",
  },
  {
    name: "Tarjeta de dato",
    tags: ["dato", "numero", "metrica", "resultado", "porcentaje", "kpi", "estadistica", "cifra", "stat"],
    html: "<div class='fb'><div class='num'>+87%</div><div class='lbl'>Aumento de conversión</div><div class='hint'>media de nuestros clientes</div></div>",
    css: ".fb{width:100%;height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;gap:clamp(4px,1.4cqmin,12px);padding:clamp(20px,7cqmin,56px);font-family:'Poppins',sans-serif;background:linear-gradient(135deg,#111827,#1E293B);border:1px solid rgba(255,255,255,.08);border-radius:clamp(14px,3.5cqmin,28px);box-shadow:0 12px 40px rgba(0,0,0,.4);overflow:hidden}.num{font-size:clamp(40px,16cqmin,120px);font-weight:800;line-height:1;letter-spacing:-.03em;background:linear-gradient(135deg,#22D3EE,#6366F1);-webkit-background-clip:text;background-clip:text;color:transparent}.lbl{font-size:clamp(14px,4cqmin,26px);font-weight:700;color:#F8FAFC}.hint{font-size:clamp(11px,2.6cqmin,16px);color:rgba(248,250,252,.55)}",
  },
  {
    name: "Cita / testimonio",
    tags: ["cita", "testimonio", "frase", "opinion", "comilla", "review", "valoracion"],
    html: "<div class='fb'><div class='mark'>&ldquo;</div><p class='q'>La estructura de cierre me cambió el juego por completo</p><div class='who'><span class='dot'></span>María G. · Directora Comercial</div></div>",
    css: ".fb{width:100%;height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;gap:clamp(6px,2cqmin,16px);padding:clamp(24px,8cqmin,60px);font-family:'Lora',serif;background:linear-gradient(135deg,#0F172A,#0B1220);border-left:clamp(4px,1cqmin,7px) solid #22D3EE;border-radius:clamp(12px,3cqmin,22px);overflow:hidden}.mark{font-size:clamp(40px,12cqmin,90px);line-height:.6;color:#22D3EE;opacity:.5}.q{margin:0;font-size:clamp(18px,5.2cqmin,36px);font-weight:600;line-height:1.3;color:#F8FAFC}.who{display:flex;align-items:center;gap:.6em;font-family:'Inter',sans-serif;font-size:clamp(11px,2.8cqmin,17px);color:rgba(248,250,252,.65)}.dot{width:.5em;height:.5em;border-radius:50%;background:#22D3EE}",
  },
  {
    name: "Lista de features",
    tags: ["lista", "features", "puntos", "claves", "beneficios", "checklist", "pasos", "ventajas", "incluye", "temario"],
    html: "<div class='fb'><h3 class='ttl'>Qué incluye</h3><ul class='list'><li><span class='ic'>✓</span>Configuración en minutos</li><li><span class='ic'>✓</span>Soporte prioritario</li><li><span class='ic'>✓</span>Integraciones incluidas</li></ul></div>",
    css: ".fb{width:100%;height:100%;box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;gap:clamp(10px,3cqmin,22px);padding:clamp(22px,7cqmin,56px);font-family:'Inter',sans-serif;background:#111827;border:1px solid rgba(255,255,255,.08);border-radius:clamp(14px,3.5cqmin,26px);overflow:hidden}.ttl{margin:0;font-family:'Poppins',sans-serif;font-size:clamp(16px,4.6cqmin,30px);font-weight:800;color:#F8FAFC}.list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:clamp(8px,2.4cqmin,16px)}.list li{display:flex;align-items:center;gap:.7em;font-size:clamp(13px,3.4cqmin,22px);color:rgba(248,250,252,.85)}.ic{flex:none;display:grid;place-items:center;width:1.6em;height:1.6em;border-radius:50%;background:rgba(34,211,238,.15);color:#22D3EE;font-weight:800;font-size:.75em}",
  },
  {
    name: "Comparativa antes/después",
    tags: ["comparativa", "antes", "despues", "vs", "comparacion", "versus", "cambio", "transformacion"],
    html: "<div class='fb'><div class='col bad'><span class='h'>ANTES</span><p>Improvisas cada llamada</p></div><div class='col good'><span class='h'>DESPUÉS</span><p>Sigues un método probado</p></div></div>",
    css: ".fb{width:100%;height:100%;box-sizing:border-box;display:flex;gap:clamp(8px,2.4cqmin,18px);padding:clamp(16px,5cqmin,40px);font-family:'Inter',sans-serif;background:#0B1220;border-radius:clamp(12px,3cqmin,22px);overflow:hidden}.col{flex:1;display:flex;flex-direction:column;gap:clamp(6px,1.8cqmin,12px);justify-content:center;padding:clamp(12px,4cqmin,28px);border-radius:clamp(10px,2.5cqmin,18px)}.col p{margin:0;font-size:clamp(12px,3.2cqmin,20px);line-height:1.3}.h{font-size:clamp(9px,2.2cqmin,14px);font-weight:800;letter-spacing:.1em}.bad{background:rgba(255,92,122,.1);color:rgba(248,250,252,.7)}.bad .h{color:#FF5C7A}.good{background:rgba(34,211,238,.12);color:#F8FAFC}.good .h{color:#22D3EE}",
  },
  {
    name: "Badge / tarjeta premium",
    tags: ["badge", "etiqueta", "nuevo", "destacado", "premium", "glass", "tarjeta", "sello", "acceso"],
    html: "<div class='fb'><div class='glass'><span class='tag'>PREMIUM</span><h2 class='t'>Acceso Pro</h2><p class='s'>Todo desbloqueado</p></div></div>",
    css: ".fb{width:100%;height:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:clamp(16px,5cqmin,40px);font-family:'Poppins',sans-serif;background:linear-gradient(135deg,#6366F1,#0F172A);border-radius:clamp(14px,3.5cqmin,28px);overflow:hidden}.glass{display:flex;flex-direction:column;align-items:center;gap:clamp(6px,1.8cqmin,14px);text-align:center;padding:clamp(18px,6cqmin,44px);border-radius:clamp(12px,3cqmin,22px);background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);box-shadow:0 10px 40px rgba(0,0,0,.35)}.tag{font-size:clamp(9px,2.2cqmin,13px);font-weight:800;letter-spacing:.14em;color:#22D3EE}.t{margin:0;font-size:clamp(22px,7cqmin,48px);font-weight:800;color:#fff;line-height:1.05}.s{margin:0;font-size:clamp(12px,3cqmin,19px);color:rgba(255,255,255,.75)}",
  },
];

const stripAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Colores «de autor» usados en la galería → clave de paleta a la que mapean. */
const GALLERY_COLOR_TOKENS: [pattern: RegExp, key: string][] = [
  [/#22D3EE/gi, "accent"],
  [/#6366F1/gi, "primary"],
  [/#0F172A/gi, "teal"],
  [/#1E3A5F/gi, "teal"],
  [/#0B1220/gi, "charcoal"],
  [/#F8FAFC/gi, "cream"],
];
const GALLERY_RGB_TOKENS: [pattern: RegExp, key: string][] = [
  [/34,\s*211,\s*238/g, "accent"],
  [/99,\s*102,\s*241/g, "primary"],
  [/248,\s*250,\s*252/g, "cream"],
];

function hexToRgbTriplet(hex: string): string | null {
  const m = hex.trim().match(/^#?([0-9a-f]{6})$/i);
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

/** Sustituye los colores de autor de un ejemplo por la paleta de marca efectiva. */
function applyPalette(text: string, palette?: Record<string, string>): string {
  if (!palette) return text;
  let out = text;
  for (const [re, key] of GALLERY_COLOR_TOKENS) {
    const v = palette[key];
    if (v) out = out.replace(re, v);
  }
  for (const [re, key] of GALLERY_RGB_TOKENS) {
    const rgb = palette[key] ? hexToRgbTriplet(palette[key]!) : null;
    if (rgb) out = out.replace(re, rgb);
  }
  return out;
}

/**
 * Elige los `n` ejemplos más afines al brief (por solape de tags), interpola la
 * paleta de marca real y los formatea para el prompt.
 */
export function pickFreeblockExamples(brief: string, palette?: Record<string, string>, n = 2): string {
  const words = new Set(stripAccents(brief).split(/[^a-z0-9]+/).filter(Boolean));
  const scored = FREEBLOCK_GALLERY.map(ex => ({
    ex,
    score: ex.tags.reduce((acc, t) => acc + (words.has(stripAccents(t)) ? 1 : 0), 0),
  }));
  scored.sort((a, b) => b.score - a.score);

  const chosen = scored.filter(s => s.score > 0).slice(0, n).map(s => s.ex);
  if (chosen.length < n) {
    // Rellena con variedad (hero + features) si el brief no matcheó lo suficiente.
    for (const ex of [FREEBLOCK_GALLERY[0], FREEBLOCK_GALLERY[3], FREEBLOCK_GALLERY[1]]) {
      if (chosen.length >= n) break;
      if (!chosen.includes(ex)) chosen.push(ex);
    }
  }

  const blocks = chosen.map(ex =>
    `▸ «${ex.name}»\nhtml: ${applyPalette(ex.html, palette)}\ncss: ${applyPalette(ex.css, palette)}`,
  ).join("\n\n");

  return `EJEMPLOS PROFESIONALES (imita este NIVEL de acabado y estructura; adapta el contenido al brief, no los copies literalmente):\n\n${blocks}\n\n▸ Motion interno de ejemplo (barra que crece con el clip + texto que entra):\ncss extra: .fill{width:calc(var(--p)*82%);height:100%;border-radius:inherit;background:${palette?.accent ?? "#22D3EE"}} .sub{opacity:var(--t);transform:translateY(calc((1 - var(--t)) * 8px))}`;
}
