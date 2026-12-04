/** HTML/CSS por defecto del bloque libre — mismo contenido que renderiza FreeBlock cuando props están vacíos */
export const FREEBLOCK_DEFAULT_HTML = `<div class="card">
  <p class="title">Tu bloque libre</p>
  <p class="body">Edita HTML y CSS en el inspector o pégalo desde tu LLM.</p>
</div>`;

export const FREEBLOCK_DEFAULT_CSS = `.card {
  background: rgba(15,23,42, 0.92);
  border-left: 0.2em solid #22D3EE;
  border-radius: 0.6em;
  padding: 1em 1.4em;
  max-width: 100%;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
}
.title {
  margin: 0 0 0.4em;
  font-size: min(2.2cqw, 3.5cqh);
  font-weight: 800;
  color: #F8FAFC;
  line-height: 1.2;
}
.body {
  margin: 0;
  font-size: min(1.3cqw, 2.2cqh);
  color: rgba(248,250,252, 0.85);
  line-height: 1.45;
}`;

/**
 * Base segura para CSS de freeblock generado por IA. Se antepone (menor prioridad
 * en la cascada) para NO pisar las reglas del autor: solo cubre lo que la IA olvide.
 * Evita los fallos típicos de tamaño/espaciado: padding que desborda la caja
 * (box-sizing), texto que se sale (overflow-wrap) y flex que no encoge (min-width).
 */
const FREEBLOCK_CSS_BASELINE = "*{box-sizing:border-box;overflow-wrap:break-word;min-width:0}";

export function professionalizeFreeblockCss(css: unknown): string {
  const trimmed = String(css ?? "").trim();
  if (!trimmed || trimmed.startsWith(FREEBLOCK_CSS_BASELINE)) return trimmed;
  return `${FREEBLOCK_CSS_BASELINE}\n${trimmed}`;
}

export function escapeFreeblockHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** HTML que realmente se renderiza en freeblock (para mostrar en el editor) */
export function freeblockEffectiveHtml(props: Record<string, unknown>): string {
  const html = String(props.html ?? "").trim();
  if (html) return html;
  const texto = String(props.texto ?? "").trim();
  if (texto) {
    return `<div class="card"><p class="body">${escapeFreeblockHtml(texto)}</p></div>`;
  }
  return FREEBLOCK_DEFAULT_HTML;
}

/** CSS que realmente se renderiza en freeblock */
export function freeblockEffectiveCss(props: Record<string, unknown>): string {
  return String(props.css ?? "").trim() || FREEBLOCK_DEFAULT_CSS;
}

export function clipEffectiveCssProp(props: Record<string, unknown>): string {
  const css = String(props.css ?? "").trim();
  const custom = String(props.customCss ?? "").trim();
  if (css && custom) return `${css}\n${custom}`;
  return css || custom;
}
