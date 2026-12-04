import sanitizeHtml from "sanitize-html";
import postcss from "postcss";

/** Shared by the editor and Remotion. Never overwrite the stored legacy source. */
export function safeDesignCss(css: string): string {
  try {
    const root = postcss.parse(css);
    root.walkComments(c => { c.remove(); });
    root.walkAtRules(rule => {
      if (!["media", "supports", "container", "layer"].includes(rule.name.toLowerCase()) || /[<>\\]/.test(rule.params)) rule.remove();
    });
    root.walkRules(rule => { if (/[<>\\]/.test(rule.selector)) rule.remove(); });
    root.walkDecls(decl => {
      const text = `${decl.prop}:${decl.value}`;
      if (/\\|[<>]|expression\s*\(|javascript\s*:|behavior\s*:|-moz-binding|url\s*\(/i.test(text)
        || /^(animation|transition)(-|$)/i.test(decl.prop)) decl.remove();
    });
    return root.toString();
  } catch { return ""; }
}

export function safeDesignHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [...sanitizeHtml.defaults.allowedTags, "img", "svg", "path", "circle", "rect", "line", "polyline", "polygon", "g", "defs", "linearGradient", "stop"],
    allowedAttributes: {
      // data-layer: ancla de las capas animadas (motionLayers.ts).
      "*": ["class", "title", "style", "role", "aria-label", "data-layer"],
      img: ["src", "alt", "width", "height"],
      svg: ["viewBox", "width", "height", "fill", "xmlns"],
      path: ["d", "fill", "stroke", "stroke-width"],
      circle: ["cx", "cy", "r", "fill", "stroke"],
      rect: ["x", "y", "width", "height", "rx", "fill", "stroke"],
      line: ["x1", "x2", "y1", "y2", "stroke", "stroke-width"],
      polyline: ["points", "fill", "stroke"], polygon: ["points", "fill", "stroke"],
      g: ["transform", "fill", "stroke"],
    },
    allowedSchemes: ["https", "http", "blob"],
    allowProtocolRelative: false,
    parser: { lowerCaseTags: false, lowerCaseAttributeNames: false },
    transformTags: {
      "*": (tagName, attribs) => {
        const clean = { ...attribs };
        if (clean.style) clean.style = safeDesignCss(`a{${clean.style}}`).replace(/^a\{|\}$/g, "");
        return { tagName, attribs: clean };
      },
    },
  });
}
