import { useState } from "react";
import type { Clip } from "../compositions/DynamicSequence";
import type { ClipMeta, FieldDef, ChipOption } from "../registry";
import { ALIGN } from "../registry/chipOptions";

type OnChangeProp = (key: string, value: unknown) => void;

function ChipSelect({ options, value, onChange }: { options: ChipOption[]; value: string; onChange: (v: string) => void }) {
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

function SimpleField({ f, value, onChange }: { f: FieldDef; value: unknown; onChange: OnChangeProp }) {
  return (
    <div className="field field-simple">
      <label>{f.label}</label>
      {f.type === "textarea" && (
        <textarea
          className="field-textarea"
          rows={3}
          value={String(value ?? "")}
          onChange={e => onChange(f.key, e.target.value)}
        />
      )}
      {f.type === "text" && (
        <input type="text" value={String(value ?? "")} onChange={e => onChange(f.key, e.target.value)} />
      )}
      {f.type === "number" && (
        <input
          type="number"
          min={f.min}
          max={f.max}
          step={f.step ?? 1}
          value={Number(value ?? 0)}
          onChange={e => onChange(f.key, +e.target.value)}
        />
      )}
      {f.type === "chips" && f.chips && (
        <ChipSelect options={f.chips} value={String(value ?? f.chips[0]?.value ?? "")} onChange={v => onChange(f.key, v)} />
      )}
      {f.hint && <span className="field-hint">{f.hint}</span>}
    </div>
  );
}

/** Campos principales de texto — lo mínimo para editar sin abrir el inspector completo */
export function QuickEditFields({
  clip,
  meta,
  onChangeProp,
  maxFields = 4,
}: {
  clip: Clip;
  meta: ClipMeta;
  onChangeProp: OnChangeProp;
  maxFields?: number;
}) {
  const quick = meta.fields
    .filter(f => {
      if (clip.type === "freeblock") return f.key === "texto";
      return (f.group ?? "main") === "main" && ["text", "textarea", "number"].includes(f.type);
    })
    .slice(0, maxFields);

  if (quick.length === 0) return null;

  return (
    <div className="quick-edit-fields">
      {quick.map(f => (
        <SimpleField key={f.key} f={f} value={clip.props[f.key]} onChange={onChangeProp} />
      ))}
    </div>
  );
}

/** Editor amigable para bloques libres — sin jerga técnica al inicio */
export function FreeBlockEditor({
  props,
  onChangeProp,
  compact = false,
  variant = "full",
}: {
  props: Record<string, unknown>;
  onChangeProp: OnChangeProp;
  compact?: boolean;
  /** full = texto+html+css · text = solo texto · code = html+css */
  variant?: "full" | "text" | "code";
}) {
  const [tab, setTab] = useState<"texto" | "html" | "css">(variant === "code" ? "html" : "texto");
  const hasHtml = Boolean(String(props.html ?? "").trim());
  const hasCss = Boolean(String(props.css ?? "").trim());
  const codeTabs = (["html", "css"] as const);
  const allTabs = variant === "code" ? codeTabs : variant === "text" ? (["texto"] as const) : (["texto", "html", "css"] as const);

  return (
    <div className="freeblock-editor">
      {variant === "full" && (
        <p className="freeblock-editor-intro">
          {hasHtml
            ? "Este bloque usa diseño personalizado. Edita el texto rápido o abre HTML/Estilos."
            : "Escribe el texto que quieres mostrar. Para diseños avanzados, usa la pestaña Estilos del inspector."}
        </p>
      )}

      {allTabs.length > 1 && (
        <div className="freeblock-editor-tabs" role="tablist">
          {allTabs.map(t => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              className={`freeblock-editor-tab ${tab === t ? "active" : ""}`}
              onClick={() => setTab(t)}
            >
              {t === "texto" ? "✏️ Texto" : t === "html" ? "◇ Estructura" : "🎨 Estilos"}
              {t === "html" && hasHtml && <span className="freeblock-tab-dot" />}
              {t === "css" && hasCss && <span className="freeblock-tab-dot" />}
            </button>
          ))}
        </div>
      )}

      {(tab === "texto" || variant === "text") && (
        <div className="freeblock-editor-pane">
          <div className="field">
            <label>Texto visible</label>
            <textarea
              className="field-textarea"
              rows={compact ? 2 : 4}
              placeholder="Ej: MÓDULO 1 — Introducción al curso"
              value={String(props.texto ?? "")}
              onChange={e => onChangeProp("texto", e.target.value)}
            />
            <span className="field-hint">Se usa cuando no hay HTML personalizado</span>
          </div>
          <div className="field">
            <label>Alineación</label>
            <ChipSelect
              options={ALIGN}
              value={String(props.alineacion ?? "center")}
              onChange={v => onChangeProp("alineacion", v)}
            />
          </div>
        </div>
      )}

      {tab === "html" && (
        <div className="freeblock-editor-pane">
          <div className="field">
            <label>Estructura (HTML)</label>
            <textarea
              className="field-textarea props-code-textarea"
              rows={compact ? 6 : 10}
              spellCheck={false}
              placeholder={'<div class="card">\n  <h1 class="title">Título</h1>\n</div>'}
              value={String(props.html ?? "")}
              onChange={e => onChangeProp("html", e.target.value)}
            />
            <span className="field-hint">Etiquetas con clases propias. Ej: <code>.card</code>, <code>.title</code></span>
          </div>
        </div>
      )}

      {tab === "css" && (
        <div className="freeblock-editor-pane">
          <div className="field">
            <label>Estilos (CSS)</label>
            <textarea
              className="field-textarea props-code-textarea"
              rows={compact ? 6 : 10}
              spellCheck={false}
              placeholder={".card {\n  background: #17363C;\n  padding: 24px;\n  border-radius: 12px;\n}"}
              value={String(props.css ?? "")}
              onChange={e => onChangeProp("css", e.target.value)}
            />
            <span className="field-hint">Usa los colores de tu marca (⚙ Ajustes → Marca) para mantener coherencia.</span>
          </div>
        </div>
      )}
    </div>
  );
}
