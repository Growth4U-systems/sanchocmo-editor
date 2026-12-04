import { useEffect, useRef, useState } from "react";
import type { RowFieldColumn } from "../../registry/types";
import { emptyRowFieldRow, moveRowFieldRow, parseRowField, serializeRowField, type RowFieldRow } from "../utils/rowFields";

/**
 * Editor de filas para campos "rows" (listas y datos de gráficos): añadir,
 * quitar, reordenar y editar valores sin escribir "|" ni JSON a mano. El
 * prop sigue siendo el mismo string plano que ya consumen los componentes
 * de render — este editor solo cambia cómo se escribe, no el formato.
 *
 * Lleva las filas en estado LOCAL (no derivado del prop en cada render):
 * una fila recién añadida está vacía, y `serializeRowField` omite líneas
 * vacías (con razón: una línea "||" sin contenido no significa nada para
 * el render) — si las filas se recalcularan directamente desde el prop
 * serializado, la fila nueva desaparecería en cuanto se añade, antes de
 * que el usuario llegue a escribir nada en ella. Solo se resincroniza
 * desde el prop cuando cambia por una vía externa a este editor (deshacer,
 * cambiar de clip, una propuesta de IA aplicada).
 */
export function RowListEditor({ value, columns, onChange }: {
  value: unknown;
  columns: RowFieldColumn[];
  onChange: (next: string) => void;
}) {
  const [asText, setAsText] = useState(false);
  const [rows, setRows] = useState<RowFieldRow[]>(() => parseRowField(value, columns));
  const lastPushed = useRef<string | null>(null);

  useEffect(() => {
    const current = typeof value === "string" ? value : "";
    if (current !== lastPushed.current) setRows(parseRowField(value, columns));
    // Solo debe resincronizar cuando el prop cambia por fuera de este editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = (next: RowFieldRow[]) => {
    setRows(next);
    const serialized = serializeRowField(next, columns);
    lastPushed.current = serialized;
    onChange(serialized);
  };

  if (asText) {
    return (
      <div className="row-list-editor">
        <textarea
          className="field-textarea"
          rows={Math.max(3, rows.length + 1)}
          value={typeof value === "string" ? value : ""}
          onChange={e => onChange(e.target.value)}
        />
        <button type="button" className="toolbar-btn" onClick={() => setAsText(false)}>Volver a la vista de filas</button>
      </div>
    );
  }

  return (
    <div className="row-list-editor">
      {rows.map((row, i) => (
        <div className="row-list-item" key={i}>
          {columns.map(col => (
            <input
              key={col.key}
              type={col.type === "number" ? "number" : col.type === "color" ? "color" : "text"}
              className="row-list-cell"
              placeholder={col.label}
              title={col.label}
              value={row[col.key] ?? ""}
              onChange={e => commit(rows.map((r, idx) => (idx === i ? { ...r, [col.key]: e.target.value } : r)))}
            />
          ))}
          <div className="row-list-actions">
            <button type="button" className="row-list-btn" title="Subir" aria-label="Subir" disabled={i === 0}
              onClick={() => commit(moveRowFieldRow(rows, i, -1))}>↑</button>
            <button type="button" className="row-list-btn" title="Bajar" aria-label="Bajar" disabled={i === rows.length - 1}
              onClick={() => commit(moveRowFieldRow(rows, i, 1))}>↓</button>
            <button type="button" className="row-list-btn row-list-btn--danger" title="Eliminar fila" aria-label="Eliminar fila"
              onClick={() => commit(rows.filter((_, idx) => idx !== i))}>×</button>
          </div>
        </div>
      ))}
      {rows.length === 0 && <p className="ia-hint">Sin filas todavía.</p>}
      <div className="row-list-footer">
        <button type="button" className="toolbar-btn" onClick={() => commit([...rows, emptyRowFieldRow(columns)])}>+ Añadir fila</button>
        <button type="button" className="toolbar-btn" onClick={() => setAsText(true)}>Editar como texto</button>
      </div>
    </div>
  );
}
