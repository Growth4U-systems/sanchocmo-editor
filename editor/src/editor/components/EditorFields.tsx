import { useRef, useState } from "react";
import type { Clip } from "../../compositions/DynamicSequence";
import type { ClipMeta, FieldDef, ChipOption } from "../../registry";
import { CLIP_META, supportsTransform } from "../../registry";
import { CUSTOM_CSS_FIELD } from "../../registry/styleFields";
import { ColorPicker } from "../ColorPicker";
import { FreeBlockEditor } from "../FriendlyEditor";
import { RowListEditor } from "./RowListEditor";

// ─── ImageField: subir/elegir imagen del proyecto en vez de pegar una URL ──────
type LibraryImage = { name: string; url: string };

function ImageField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [library, setLibrary] = useState<LibraryImage[] | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const [error, setError] = useState("");

  const loadLibrary = () => {
    setShowLibrary(s => !s);
    if (library !== null) return;
    fetch("/api/assets?type=image")
      .then(r => r.ok ? r.json() : [])
      .then((list: LibraryImage[]) => setLibrary(list))
      .catch(() => setLibrary([]));
  };

  const uploadFile = async (file: File) => {
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/assets/upload?type=image", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Error al subir la imagen");
      onChange(data.url);
      setLibrary(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error al subir la imagen");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="field-image">
      {value && (
        <div className="field-image-preview-wrap">
          <img className="field-image-preview" src={value} alt="" />
        </div>
      )}
      <div className="field-image-actions">
        <button type="button" className="toolbar-btn" disabled={uploading} onClick={() => fileRef.current?.click()}>
          {uploading ? "Subiendo…" : value ? "Cambiar imagen" : "Subir imagen"}
        </button>
        <button type="button" className="toolbar-btn" disabled={uploading} onClick={loadLibrary}>
          De tu proyecto
        </button>
        {value && (
          <button type="button" className="toolbar-btn" disabled={uploading} onClick={() => onChange("")}>
            Quitar
          </button>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={e => { const f = e.target.files?.[0]; if (f) void uploadFile(f); e.target.value = ""; }}
      />
      {error && <span className="field-hint field-image-error">{error}</span>}
      {showLibrary && (
        <div className="field-image-library">
          {library === null && <span className="field-hint">Cargando…</span>}
          {library !== null && library.length === 0 && <span className="field-hint">Aún no hay imágenes subidas a este proyecto.</span>}
          {library !== null && library.length > 0 && (
            <div className="field-image-library-grid">
              {library.map(img => (
                <button
                  key={img.name}
                  type="button"
                  className={`field-image-library-thumb${value === img.url ? " active" : ""}`}
                  title={img.name}
                  onClick={() => { onChange(img.url); setShowLibrary(false); }}
                >
                  <img
                    src={`/api/assets/thumbnail/image/${encodeURIComponent(img.name)}`}
                    alt=""
                    onError={e => { (e.target as HTMLImageElement).src = img.url; }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      <button type="button" className="field-image-url-toggle" onClick={() => setShowUrl(s => !s)}>
        {showUrl ? "Ocultar URL manual" : "Usar una URL en su lugar"}
      </button>
      {showUrl && (
        <input type="text" value={value} onChange={e => onChange(e.target.value)} placeholder="https://…" />
      )}
    </div>
  );
}

// ─── Toggle ───────────────────────────────────────────────────────────────────
export function Toggle({
  checked, onChange,
}: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span className="toggle-slider" />
    </label>
  );
}

// ─── ChipSelect (chips de selección rápida) ───────────────────────────────────
export function ChipSelect({
  options, value, onChange,
}: { options: ChipOption[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="chip-row">
      {options.map(o => (
        <button
          key={o.value}
          type="button"
          className={`chip-btn ${value === o.value ? "active" : ""}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ─── PropField: renderiza un campo del inspector según su type ─────────────────
type PropFieldProps = {
  f: FieldDef;
  value: unknown;
  onChange: (k: string, v: unknown) => void;
};

export function PropField({ f, value, onChange }: PropFieldProps) {
  return (
    <div className={`field field-${f.group ?? "main"}`}>
      <label>{f.label}</label>
      {f.type === "rows" && f.rowColumns && (
        <RowListEditor value={value} columns={f.rowColumns} onChange={v => onChange(f.key, v)} />
      )}
      {f.type === "textarea" && (
        <textarea
          className={["css", "html", "customCss"].includes(f.key) ? "field-textarea props-code-textarea" : "field-textarea"}
          rows={["css", "html", "customCss"].includes(f.key) ? 8 : 3}
          spellCheck={["css", "html", "customCss"].includes(f.key) ? false : undefined}
          value={(value as string | number | null | undefined) ?? ""}
          onChange={e => onChange(f.key, e.target.value)}
        />
      )}
      {f.type === "text" && (
        <input type="text" value={(value as string | number | null | undefined) ?? ""}
          onChange={e => onChange(f.key, e.target.value)} />
      )}
      {f.type === "image" && (
        <ImageField value={String(value ?? "")} onChange={v => onChange(f.key, v)} />
      )}
      {f.type === "number" && (
        <input type="number" min={f.min} max={f.max} step={f.step ?? 1}
          value={(value as number | null | undefined) ?? 0}
          onChange={e => onChange(f.key, +e.target.value)} />
      )}
      {f.type === "range" && (
        <div className="range-row">
          <input type="range" min={f.min ?? 0} max={f.max ?? 1} step={f.step ?? 0.01}
            value={(value as number | null | undefined) ?? 0}
            onChange={e => onChange(f.key, +e.target.value)} />
          <span className="range-val">
            {f.max === 1 ? `${Math.round(Number(value ?? 0) * 100)}%` : Number(value ?? 0).toFixed(1)}
          </span>
        </div>
      )}
      {f.type === "boolean" && (
        <div className="toggle-row" style={{ padding: 0 }}>
          <Toggle checked={!!value} onChange={v => onChange(f.key, v)} />
        </div>
      )}
      {f.type === "chips" && f.chips && (
        <ChipSelect
          options={f.chips}
          value={String(value ?? f.chips[0]?.value)}
          onChange={v => onChange(f.key, v)}
        />
      )}
      {f.type === "select" && (
        <select value={(value as string | number | null | undefined) ?? f.options?.[0]?.value}
          onChange={e => onChange(f.key, e.target.value)}>
          {f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
      {f.type === "color" && (
        <ColorPicker
          variant="inline"
          value={(value as string | null | undefined) ?? ""}
          onChange={v => onChange(f.key, v)}
          allowTransparent
        />
      )}
      {f.hint && <span className="field-hint">{f.hint}</span>}
    </div>
  );
}

// ─── InspectorFields: agrupa campos en "main", "style", "advanced", "css" ──────
type InspectorFieldsProps = {
  clip: Clip;
  meta: ClipMeta;
  onChangeProp: (k: string, v: unknown) => void;
  variant?: "full" | "simple";
  /** Oculta CSS personalizado (se edita en pestaña Estilos) */
  hideCssFields?: boolean;
};

export function InspectorFields({ clip, meta, onChangeProp, variant = "full", hideCssFields = false }: InspectorFieldsProps) {
  if (clip.type === "freeblock") {
    return (
      <>
        <FreeBlockEditor props={clip.props} onChangeProp={onChangeProp} compact={variant === "simple"} variant="text" />
      </>
    );
  }

  // Los campos con sección propia van en plegables con su nombre, en el orden en que aparecen.
  const sections = [...new Set(meta.fields.map(f => f.section).filter((s): s is string => !!s))];
  const loose = meta.fields.filter(f => !f.section);
  const main = loose.filter(f => (f.group ?? "main") === "main");
  const style = loose.filter(f => f.group === "style");
  const advanced = loose.filter(f => f.group === "advanced");
  const cssExtra =
    !hideCssFields
    && !meta.fields.some(f => f.key === "customCss")
    && supportsTransform(clip.type)
      ? [CUSTOM_CSS_FIELD] : [];

  const render = (fields: FieldDef[]) => fields.map(f => (
    <PropField key={f.key} f={f} value={clip.props[f.key]} onChange={(k, v) => onChangeProp(k, v)} />
  ));

  const styleOpen = variant === "full";
  const showAdvanced = variant === "full";

  return (
    <>
      {meta.description && variant === "full" && <p className="inspector-desc">{meta.description}</p>}
      {main.length > 0 && <div className="r-section inspector-main-fields">{render(main)}</div>}
      {sections.map((section, i) => (
        <details key={section} className="r-section inspector-details" open={i === 0 && main.length === 0}>
          <summary>{section}</summary>
          {render(meta.fields.filter(f => f.section === section))}
        </details>
      ))}
      {style.length > 0 && (
        <details className="r-section inspector-details" open={styleOpen}>
          <summary>Colores y estilo</summary>
          {render(style)}
        </details>
      )}
      {showAdvanced && advanced.length > 0 && (
        <details className="r-section inspector-details">
          <summary>Más opciones</summary>
          {render(advanced)}
        </details>
      )}
      {showAdvanced && cssExtra.length > 0 && (
        <details className="r-section inspector-details">
          <summary>CSS personalizado</summary>
          <p className="field-hint">Capa extra sobre el bloque. Ej: <code>.badge {"{ letter-spacing: 0.1em; }"}</code></p>
          {render(cssExtra)}
        </details>
      )}
    </>
  );
}

// Re-exporta el meta por defecto para evitar imports adicionales en el editor principal
export { CLIP_META };
