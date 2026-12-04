import { modShortcut } from "../utils/constants";

type Section = { titulo: string; items: [string, string][] };

const SECTIONS: Section[] = [
  { titulo: "Reproducción", items: [
    ["Espacio / K", "Play / Pausa"],
    ["J", "−1 segundo"],
    ["L", "+1 segundo"],
    ["⇧J / ⇧L", "−5 / +5 segundos"],
    ["← →", "± 1 frame"],
    ["⇧← ⇧→", "± 10 frames"],
    ["Home / End", "Inicio / Final"],
  ]},
  { titulo: "Canvas", items: [
    ["← → ↑ ↓", "Mover clip con transform"],
    ["⇧ + flechas", "Mover clip 10%"],
  ]},
  { titulo: "Edición", items: [
    [modShortcut("Ctrl+Z"), "Deshacer"],
    [modShortcut("Ctrl+Shift+Z"), "Rehacer"],
    ["Del", "Eliminar clip (no bloqueados)"],
    [modShortcut("Ctrl+D"), "Duplicar"],
    ["S", "Separar (dos trozos)"],
    ["Q", "Cortar y quedarse con la izquierda"],
    ["W", "Cortar y quedarse con la derecha"],
    ["B", "Marcador en playhead"],
    ["Alt+clic marcador", "Cambiar color"],
    ["Doble clic marcador", "Editar nota"],
    ["N", "Toggle ripple (borrar/mover/trim)"],
    [modShortcut("Ctrl+S"), "Forzar guardado"],
  ]},
  { titulo: "Selección", items: [
    [modShortcut("Ctrl+A"), "Seleccionar todo"],
    ["⇧+Clic", "Multi-selección"],
    ["Esc", "Deseleccionar"],
  ]},
  { titulo: "Timeline", items: [
    [modShortcut("Ctrl+Rueda"), "Zoom"],
    [modShortcut("Ctrl++ / Ctrl+-"), "Zoom"],
    ["Shift+clic marcador", "Quitar marcador"],
  ]},
  { titulo: "Vista", items: [
    ["F", "Pantalla completa"],
    ["?", "Este panel"],
  ]},
  { titulo: "Paneles", items: [
    [modShortcut("Ctrl+B"), "Mostrar / ocultar panel izquierdo"],
    [modShortcut("Ctrl+Shift+B"), "Mostrar / ocultar inspector"],
    [modShortcut("Ctrl+J"), "Mostrar / minimizar timeline"],
    ["Doble clic en borde", "Restablecer tamaño del panel"],
  ]},
];

type Props = { onClose: () => void };

export function ShortcutsOverlay({ onClose }: Props) {
  return (
    <div className="shortcuts-overlay" onClick={onClose}>
      <div className="shortcuts-panel" onClick={e => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 style={{ fontSize: 15, fontWeight: 700 }}>Atajos de teclado</h3>
          <button type="button" className="icon-btn" onClick={onClose}>✕</button>
        </div>
        {SECTIONS.map(sec => (
          <div key={sec.titulo} style={{ marginBottom: 16 }}>
            <div style={{
              fontSize: 10, fontWeight: 700, letterSpacing: "0.1em",
              textTransform: "uppercase", color: "var(--text-3)", marginBottom: 8,
            }}>{sec.titulo}</div>
            {sec.items.map(([k, v]) => (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "4px 0", fontSize: 12 }}>
                <span style={{
                  fontFamily: "monospace", color: "var(--text)",
                  background: "var(--surface)", padding: "2px 6px", borderRadius: 3,
                }}>{k}</span>
                <span style={{ color: "var(--text-2)" }}>{v}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
