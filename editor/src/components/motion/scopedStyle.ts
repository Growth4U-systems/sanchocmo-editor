import { safeDesignCss } from "../../registry/safeDesign";
/** Añade !important a declaraciones que no lo tengan (sobreescribe estilos inline de React) */
export function withImportantDeclarations(body: string): string {
  return String(body).replace(
    /([^{};]+):([^;{}]+)(;|$)/g,
    (_match, prop: string, val: string, end: string) => {
      const v = val.trim();
      if (!v || v.includes("!important")) {
        return `${prop}:${val}${end}`;
      }
      return `${prop}:${v} !important${end}`;
    },
  );
}

/** Extrae bloques de nivel superior { selector/preludio, cuerpo } con llaves balanceadas. */
function splitTopLevelBlocks(css: string): { prelude: string; body: string }[] {
  const out: { prelude: string; body: string }[] = [];
  let i = 0;
  let preludeStart = 0;
  while (i < css.length) {
    const ch = css[i];
    if (ch === "{") {
      const prelude = css.slice(preludeStart, i);
      let depth = 1;
      let j = i + 1;
      while (j < css.length && depth > 0) {
        if (css[j] === "{") depth++;
        else if (css[j] === "}") depth--;
        j++;
      }
      out.push({ prelude, body: css.slice(i + 1, Math.max(i + 1, j - 1)) });
      i = j;
      preludeStart = j;
    } else if (ch === ";") {
      // At-rule sin bloque (@import, @charset…): se descarta (no aplican en un clip).
      i++;
      preludeStart = i;
    } else {
      i++;
    }
  }
  return out;
}

/**
 * Prefija selectores CSS con un scope para no afectar al resto del canvas.
 * Soporta at-rules: `@media/@container/@supports` se conservan y se scopéa su
 * interior; `@keyframes`/`@font-face` se dejan intactos (sus "selectores" no
 * son selectores). El resto de at-rules con bloque se conservan tal cual.
 */
export function scopeStylesheet(
  css: string,
  scopeId: string,
  opts?: { important?: boolean },
): string {
  const trimmed = safeDesignCss(css).trim();
  if (!trimmed) return "";

  const attr = `[data-clip-scope="${scopeId}"]`;
  const important = opts?.important ?? false;

  const scopeSelector = (sel: string): string =>
    sel.split(",").map(part => {
      const p = part.trim();
      if (!p) return p;
      if (p.startsWith(attr)) return p;
      return `${attr} ${p}`;
    }).join(", ");

  const processBlocks = (source: string): string =>
    splitTopLevelBlocks(source).map(({ prelude, body }) => {
      const sel = prelude.trim();
      if (!sel) return "";
      if (sel.startsWith("@")) {
        const lower = sel.toLowerCase();
        if (lower.startsWith("@media") || lower.startsWith("@container") || lower.startsWith("@supports")) {
          return `${sel}{${processBlocks(body)}}`;
        }
        // @keyframes, @font-face, @property…: el interior no son selectores → intacto.
        return `${sel}{${body}}`;
      }
      const rules = important ? withImportantDeclarations(body) : body;
      return `${scopeSelector(sel)}{${rules}}`;
    }).join("");

  return processBlocks(trimmed);
}

export function stableScopeId(seed: string): string {
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = ((h << 5) - h + seed.charCodeAt(i)) | 0;
  }
  return `g${Math.abs(h).toString(36)}`;
}
