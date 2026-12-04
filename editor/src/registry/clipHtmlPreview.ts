import type { ClipType } from "../compositions/DynamicSequence";
import {
  clipEffectiveCssProp,
  escapeFreeblockHtml,
  freeblockEffectiveCss,
  freeblockEffectiveHtml,
} from "./freeblockDefaults";

export { escapeFreeblockHtml as escapeClipHtml, clipEffectiveCssProp } from "./freeblockDefaults";

function s(v: unknown): string {
  return String(v ?? "").trim();
}

function lines(v: unknown): string[] {
  return String(v ?? "").split("\n").map(l => l.trim()).filter(Boolean);
}

function esc(v: unknown): string {
  return escapeFreeblockHtml(s(v));
}

function block(className: string, inner: string): string {
  return `<div class="ae-block ${className}">\n${inner}\n</div>`;
}

/** true si el usuario guardó HTML explícito (modo override) */
export function hasStoredHtml(props: Record<string, unknown>): boolean {
  return Boolean(s(props.html));
}

/** HTML override real — ignora copias accidentales del preview generado */
export function htmlOverrideForRender(clipType: ClipType, props: Record<string, unknown>): string {
  if (clipType === "freeblock") return "";
  const raw = s(props.html);
  if (!raw) return "";
  if (raw === generateClipHtml(clipType, props)) return "";
  return raw;
}

export function hasIntentionalHtmlOverride(clipType: ClipType, props: Record<string, unknown>): boolean {
  return Boolean(htmlOverrideForRender(clipType, props));
}

/** HTML que se muestra en el editor y que refleja lo renderizado */
export function clipEffectiveHtml(clipType: ClipType, props: Record<string, unknown>): string {
  const stored = s(props.html);
  if (stored) return stored;
  if (clipType === "freeblock") return freeblockEffectiveHtml(props);
  return generateClipHtml(clipType, props);
}

/** CSS que se muestra en el editor */
export function clipEffectiveCssDisplay(clipType: ClipType, props: Record<string, unknown>): string {
  const stored = clipEffectiveCssProp(props);
  if (stored) return stored;
  if (clipType === "freeblock") return freeblockEffectiveCss(props);
  return suggestClipCss(clipType, props);
}

function generateClipHtml(clipType: ClipType, props: Record<string, unknown>): string {
  switch (clipType) {
    case "text":
      return block("ae-text", [
        s(props.subtitulo) ? `  <h2 class="title">${esc(props.titulo)}</h2>\n  <p class="subtitle">${esc(props.subtitulo)}</p>`
          : `  <h2 class="title">${esc(props.titulo) || "Tu título aquí"}</h2>`,
      ].filter(Boolean).join("\n"));

    case "lowerthird":
      return block("ae-lowerthird", `  <p class="name">${esc(props.nombre) || "Nombre"}</p>\n  <p class="role">${esc(props.cargo)}</p>`);

    case "overlay":
      return block("ae-overlay", `  <p class="text">${esc(props.texto) || "Tu frase aquí"}</p>`);

    case "countup":
      return block("ae-countup", [
        `  <p class="number">${esc(props.from)}→${esc(props.to)}${esc(props.suffix)}</p>`,
        s(props.label) ? `  <p class="label">${esc(props.label)}</p>` : "",
      ].filter(Boolean).join("\n"));

    case "typewriter":
      return block("ae-typewriter", `  <p class="text">${esc(props.text) || "Escribe aquí…"}</p>`);

    case "custom":
      return block("ae-custom", `  <p class="text">${esc(props.texto) || "Tu texto"}</p>`);

    case "textbox":
      return block("ae-textbox", `  <p class="text">${esc(props.texto) || "Escribe aquí…"}</p>`);

    case "quote":
      return block("ae-quote", [
        `  <blockquote class="quote">${esc(props.texto) || "Tu cita"}</blockquote>`,
        s(props.autor) ? `  <p class="author">— ${esc(props.autor)}</p>` : "",
      ].filter(Boolean).join("\n"));

    case "badge":
      return block("ae-badge", `  <span class="badge">${esc(props.emoji)} ${esc(props.texto) || "NUEVO"}</span>`);

    case "cta":
      return block("ae-cta", [
        `  <h2 class="title">${esc(props.titulo) || "¿Quieres saber más?"}</h2>`,
        s(props.subtitulo) ? `  <p class="subtitle">${esc(props.subtitulo)}</p>` : "",
        `  <button class="btn" type="button">${esc(props.emoji)} ${esc(props.boton) || "Ver ahora →"}</button>`,
      ].filter(Boolean).join("\n"));

    case "sticker":
      return block("ae-sticker", `  <span class="emoji">${esc(props.emoji) || "🚀"}</span>`);

    case "statbar":
      return block("ae-statbar", [
        `  <p class="label">${esc(props.label) || "Completado"}</p>`,
        `  <div class="bar"><span class="fill" style="width:${Number(props.valor ?? 75)}%"></span></div>`,
        `  <p class="value">${esc(props.valor)}${esc(props.sufijo)}</p>`,
      ].join("\n"));

    case "countdown":
      return block("ae-countdown", [
        `  <p class="number">${esc(props.desde) || "5"}</p>`,
        s(props.label) ? `  <p class="label">${esc(props.label)}</p>` : "",
      ].filter(Boolean).join("\n"));

    case "bulletlist": {
      const items = lines(props.items).map(it => `    <li class="item">${esc(it)}</li>`).join("\n");
      return block("ae-bulletlist", [
        s(props.titulo) ? `  <h3 class="title">${esc(props.titulo)}</h3>` : "",
        items ? `  <ul class="list">\n${items}\n  </ul>` : '  <ul class="list"><li class="item">Punto clave</li></ul>',
      ].filter(Boolean).join("\n"));
    }

    case "steps": {
      const items = lines(props.items).map((it, i) => `    <li class="step"><span class="num">${i + 1}</span> ${esc(it)}</li>`).join("\n");
      return block("ae-steps", [
        s(props.titulo) ? `  <h3 class="title">${esc(props.titulo)}</h3>` : "",
        `  <ol class="list">\n${items || "    <li class=\"step\"><span class=\"num\">1</span> Paso</li>"}\n  </ol>`,
      ].filter(Boolean).join("\n"));
    }

    case "compare":
      return block("ae-compare", [
        `  <div class="col before"><p class="tag">${esc(props.etiquetaAntes) || "Antes"}</p><p class="body">${esc(props.textoAntes)}</p></div>`,
        `  <div class="vs">VS</div>`,
        `  <div class="col after"><p class="tag">${esc(props.etiquetaDespues) || "Después"}</p><p class="body">${esc(props.textoDespues)}</p></div>`,
      ].join("\n"));

    case "pricing": {
      const items = lines(props.items).map(it => `    <li class="item">${esc(it)}</li>`).join("\n");
      return block("ae-pricing", [
        `  <h2 class="title">${esc(props.titulo)}</h2>`,
        `  <p class="price">${esc(props.precio)}<span class="period">${esc(props.periodo)}</span></p>`,
        s(props.subtitulo) ? `  <p class="subtitle">${esc(props.subtitulo)}</p>` : "",
        items ? `  <ul class="list">\n${items}\n  </ul>` : "",
        `  <button class="btn" type="button">${esc(props.boton) || "Reservar →"}</button>`,
      ].filter(Boolean).join("\n"));
    }

    case "iconrow": {
      const rows = lines(props.items).map(row => {
        const [emoji, ...rest] = row.split("|");
        const label = rest.join("|").trim() || row;
        return `    <div class="icon"><span class="emoji">${esc(emoji?.trim() || "✨")}</span><span class="label">${esc(label)}</span></div>`;
      }).join("\n");
      return block("ae-iconrow", [
        s(props.titulo) ? `  <h3 class="title">${esc(props.titulo)}</h3>` : "",
        `  <div class="row">\n${rows || "    <div class=\"icon\"><span class=\"emoji\">🎓</span><span class=\"label\">Item</span></div>"}\n  </div>`,
      ].filter(Boolean).join("\n"));
    }

    case "profile":
      return block("ae-profile", [
        `  <div class="avatar">${props.avatarUrl ? `<img src="${esc(props.avatarUrl)}" alt="" />` : esc(props.emoji) || esc(props.iniciales) || "👤"}</div>`,
        `  <h2 class="name">${esc(props.nombre) || "Nombre"}</h2>`,
        `  <p class="role">${esc(props.cargo)}</p>`,
        s(props.bio) ? `  <p class="bio">${esc(props.bio)}</p>` : "",
      ].filter(Boolean).join("\n"));

    case "barchart": {
      const bars = lines(props.datos).map(row => {
        const [label, val] = row.split("|");
        return `    <div class="bar-row"><span class="label">${esc(label?.trim())}</span><span class="bar" style="width:${esc(val?.trim())}%"></span></div>`;
      }).join("\n");
      return block("ae-barchart", [
        s(props.titulo) ? `  <h3 class="title">${esc(props.titulo)}</h3>` : "",
        `  <div class="chart">\n${bars || "    <div class=\"bar-row\"><span class=\"label\">A</span><span class=\"bar\" style=\"width:50%\"></span></div>"}\n  </div>`,
      ].filter(Boolean).join("\n"));
    }

    case "alert":
      return block("ae-alert", [
        `  <p class="message">${esc(props.emoji)} ${esc(props.texto) || "Mensaje"}</p>`,
        s(props.subtitulo) ? `  <p class="sub">${esc(props.subtitulo)}</p>` : "",
      ].filter(Boolean).join("\n"));

    case "milestones": {
      const ms = lines(props.hitos).map((row, i) => {
        const [name, sub] = row.split("|");
        const active = i + 1 === Number(props.activo ?? 1) ? " active" : "";
        return `    <div class="milestone${active}"><span class="name">${esc(name?.trim())}</span><span class="sub">${esc(sub?.trim())}</span></div>`;
      }).join("\n");
      return block("ae-milestones", [
        s(props.titulo) ? `  <h3 class="title">${esc(props.titulo)}</h3>` : "",
        `  <div class="track">\n${ms || "    <div class=\"milestone active\"><span class=\"name\">Hito</span></div>"}\n  </div>`,
      ].filter(Boolean).join("\n"));
    }

    case "modulecard": {
      const items = lines(props.items).map(it => `    <li class="item">${esc(it)}</li>`).join("\n");
      return block("ae-modulecard", [
        `  <p class="module-num">Módulo ${esc(props.numero)}/${esc(props.totalModulos)}</p>`,
        `  <h2 class="title">${esc(props.emoji)} ${esc(props.titulo)}</h2>`,
        s(props.subtitulo) ? `  <p class="subtitle">${esc(props.subtitulo)}</p>` : "",
        `  <div class="progress"><span style="width:${Number(props.progreso ?? 0)}%"></span></div>`,
        items ? `  <ul class="list">\n${items}\n  </ul>` : "",
      ].filter(Boolean).join("\n"));
    }

    case "shape":
      return block(`ae-shape ae-shape--${s(props.tipo) || "rectangle"}`, `  <div class="shape"></div>`);

    case "colorbg":
      return `<div class="ae-block ae-colorbg" style="background:${esc(props.color) || "#0F172A"}"></div>`;

    case "imageoverlay":
      return s(props.src)
        ? `<div class="ae-block ae-imageoverlay"><img class="image" src="${esc(props.src)}" alt="" /></div>`
        : `<div class="ae-block ae-imageoverlay"><p class="placeholder">Sin imagen — añade URL en Contenido</p></div>`;

    case "watermark":
      return `<div class="ae-block ae-watermark"><span class="logo">LOGO</span></div>`;

    default:
      return block(`ae-${clipType}`, `  <!-- ${clipType} -->`);
  }
}

function cssRule(selector: string, prop: string, value: unknown): string {
  const v = s(value);
  if (!v) return "";
  return `${selector} {\n  ${prop}: ${v};\n}`;
}

function suggestClipCss(clipType: ClipType, props: Record<string, unknown>): string {
  const rules: string[] = [];

  switch (clipType) {
    case "text":
      rules.push(
        cssRule(".title", "color", props.colorTitulo || "#F8FAFC"),
        cssRule(".subtitle", "color", props.colorSubtitulo || "rgba(248,250,252,0.85)"),
      );
      break;
    case "lowerthird":
      rules.push(
        cssRule(".name", "color", props.colorNombre || "#F8FAFC"),
        cssRule(".role", "color", props.colorCargo || "rgba(248,250,252,0.8)"),
      );
      break;
    case "overlay":
      rules.push(cssRule(".text", "color", props.colorTexto || "#F8FAFC"));
      break;
    case "badge":
      rules.push(
        cssRule(".badge", "background", props.colorFondo || "rgba(34,211,238,0.15)"),
        cssRule(".badge", "color", props.colorTexto || "#22D3EE"),
      );
      break;
    case "cta":
      rules.push(
        cssRule(".title", "color", props.colorTitulo || "#F8FAFC"),
        cssRule(".btn", "background", props.colorBoton || "#22D3EE"),
      );
      break;
    case "custom":
    case "textbox":
      rules.push(
        cssRule(".text", "color", props.color || "#F8FAFC"),
        cssRule(".ae-block", "background", props.fondo || props.colorFondo || "rgba(22,22,26,0.85)"),
      );
      break;
    default:
      rules.push(
        "/* Estilos del bloque — usa clases del HTML o etiquetas h2, p, .btn… */",
        "h2, .title { color: #F8FAFC; }",
        "p, .text, .body { color: rgba(248,250,252, 0.9); }",
      );
  }

  const body = rules.filter(Boolean).join("\n\n");
  return body || [
    "/* Edita el CSS — se aplica al bloque en el vídeo */",
    ".ae-block { }",
  ].join("\n");
}
