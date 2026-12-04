import { z } from "zod";
import { safeDesignHtml } from "./safeDesign";

export const editableFieldsSchema = z.array(z.object({
  key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/),
  label: z.string().min(1).max(80),
  type: z.enum(["text", "image", "color", "number"]),
  value: z.union([z.string().max(20_000), z.number()]),
}).superRefine((field, ctx) => {
  if (field.type === "number" ? typeof field.value !== "number" : typeof field.value !== "string") {
    ctx.addIssue({ code: "custom", path: ["value"], message: "El valor no corresponde al tipo de campo." });
  }
  if (field.type === "color" && !/^#[0-9a-f]{6}$/i.test(String(field.value))) {
    ctx.addIssue({ code: "custom", path: ["value"], message: "Usa un color hexadecimal de seis cifras." });
  }
})).max(80).refine(fields => new Set(fields.map(f => f.key)).size === fields.length, "Claves de campos duplicadas");
export type EditableField = z.infer<typeof editableFieldsSchema>[number];
export function editableFields(value: unknown): EditableField[] {
  const parsed = editableFieldsSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function bindDesign(html: string, fields: unknown): string {
  const values = new Map(editableFields(fields).map(f => [f.key, String(f.value)]));
  return safeDesignHtml(html.replace(/\{\{([a-zA-Z][a-zA-Z0-9_]*)\}\}/g, (_, key: string) => escape(values.get(key) ?? "")));
}

/** Explicit UI conversion: preserves the source separately; never runs on load. */
export function extractEditableDesign(html: string): { html: string; editable: EditableField[] } {
  const doc = new DOMParser().parseFromString(safeDesignHtml(html), "text/html");
  const editable: EditableField[] = [];
  const walk = (node: Node) => {
    if (editable.length >= 80) return;
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      const key = `texto${editable.length + 1}`;
      editable.push({ key, label: `Texto ${editable.length + 1}`, type: "text", value: node.textContent });
      node.textContent = `{{${key}}}`;
    } else if (node instanceof HTMLImageElement) {
      const key = `imagen${editable.length + 1}`;
      editable.push({ key, label: node.alt || "Imagen", type: "image", value: node.getAttribute("src") ?? "" });
      node.setAttribute("src", `{{${key}}}`);
    } else Array.from(node.childNodes).forEach(walk);
  };
  walk(doc.body);
  return { html: doc.body.innerHTML, editable };
}
