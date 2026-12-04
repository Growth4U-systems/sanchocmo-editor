import { editableFields, extractEditableDesign } from "../../registry/editableDesign";

export function EditableDesignFields({ props, onChange }: {
  props: Record<string, unknown>; onChange: (patch: Record<string, unknown>) => void;
}) {
  const fields = editableFields(props.editable);
  if (!fields.length && typeof props.html === "string" && props.html.trim()) {
    return <button type="button" className="toolbar-btn" onClick={() => onChange({ ...extractEditableDesign(String(props.html)), originalHtml: props.html })}>
      Convertir textos e imágenes en campos editables
    </button>;
  }
  return <div>{fields.map((field, i) => <div className="field" key={field.key}>
    <label htmlFor={`design-${field.key}`}>{field.label}</label>
    <input id={`design-${field.key}`} type={field.type === "number" ? "number" : field.type === "color" ? "color" : "text"}
      value={field.value} onChange={e => {
        const next = [...fields];
        next[i] = { ...field, value: field.type === "number" ? Number(e.target.value) : e.target.value };
        onChange({ editable: next });
      }} />
  </div>)}{typeof props.originalHtml === "string" && <button type="button" className="toolbar-btn"
    onClick={() => onChange({ html: props.originalHtml, editable: [], originalHtml: "" })}>Restaurar HTML original</button>}</div>;
}
