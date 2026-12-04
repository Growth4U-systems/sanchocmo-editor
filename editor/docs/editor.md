# Editor — Arquitectura y funcionamiento

## Arranque

```bash
npm run dev
```

Levanta dos procesos:
- **Editor UI** en `http://localhost:3000` (Vite + React)
- **Servidor IA/render** en `http://localhost:3002` (Express + tsx)

El proxy de Vite redirige `/api/*` → `localhost:3002` automáticamente.

## Layout

```
┌──────────────────────────────────────────────────────────────┐
│  Topbar: logo · modo · ⚙ Ajustes · .aieditor · export preset  │ 48px
├──────────┬───────────────────────────────┬───────────────────┤
│ Panel    │                               │                   │
│ izquierdo│    Preview (Player)           │  Inspector        │
│ 240px    │    + CanvasOverlay            │  280px            │
│          │                               │                   │
├──────────┴───────────────────────────────┴───────────────────┤
│  Transport bar (play/pausa/step/velocidad/timecode/fullscreen)│ 44px
│  Timeline interactiva (ruler + tracks + zoom)                │ ~200px
└──────────────────────────────────────────────────────────────┘
```

Grid CSS: `48px 1fr 290px` (filas) × `240px 1fr 280px` (columnas).

## Componente principal

`src/editor/EditorApp.tsx` — estado global y orquestación (>2600 líneas).

Estado central:
```typescript
const [clips, setClips]                 // fuente de verdad
const [history, setHistory]             // undo/redo stack
const [selectedIds, setSelectedIds]     // Set<string> — multi-selección
const [currentFrame, setCurrentFrame]
const [isPlaying, setIsPlaying]
const [speed, setSpeed]
const [zoom, setZoom]                   // zoom del timeline (píxeles por frame)
const [trackNames, setTrackNames]       // nombres de pista personalizados
const [projects, setProjects]           // proyectos cargados desde servidor
```

## Player de Remotion

```tsx
<div className="preview-canvas" ref={canvasContainerRef} style={{ position: "relative" }}>
  <Player
    component={DynamicSequence}
    inputProps={{ clips, totalFrames }}
    durationInFrames={totalFrames}
    fps={30}
    compositionWidth={1920}
    compositionHeight={1080}
    controls={false}
    acknowledgeRemotionLicense
  />
  <CanvasOverlay
    clip={selectedClip}
    containerRef={canvasContainerRef}
    onTransformChange={updateTransform}
    onCommit={commitDrag}
  />
</div>
```

El Player NO tiene controles integrados. El transport bar y la timeline los sustituyen.

## CanvasOverlay — Handles de transformación

`src/editor/CanvasOverlay.tsx` — overlay posicionado absolutamente sobre el Player.

Solo visible cuando el clip seleccionado tiene `clip.transform` definido:

- **Mover**: arrastrar el interior del bounding box → actualiza `transform.x`, `transform.y`
- **Resize**: 8 handles (esquinas + bordes medios) → actualiza `transform.w`, `transform.h`
  - Respeta `lockAspect` al redimensionar por esquinas
- **Rotar**: handle verde lima sobre el top-center → actualiza `transform.rotation`
- **Snap**: guías azules al alinear a 0%, 50% y 100% del canvas
- **Nudge**: teclas de flecha mueven 1% (10% con Shift), capturado en fase capture para no conflictuar con el playback

`commitDrag()` se llama al soltar el mouse, pusheando al historial de undo.

## ColorPicker

`src/editor/ColorPicker.tsx` — selector de color como popover.

- Input hex `#RRGGBB` + swatch de preview
- Selector de color nativo como picker secundario
- 10 chips de colores de marca (de `src/brand/colors.ts`)
- Slider de opacidad (0–100%) — genera `#RRGGBBAA` cuando < 100%
- Checkbox "Sin color (transparente)"
- Se cierra al hacer click fuera

Disponible en todos los campos `type: "color"` del Inspector.

## Panel izquierdo — Tabs

| Tab | Contenido |
|-----|-----------|
| ➕ Añadir | Tipos de clip, vídeo principal, biblioteca «Mis elementos» |
| 🔊 Audio | Volumen del vídeo + pistas de audio independientes |
| 💬 Subtítulos | Transcripción Whisper local + estilos de caption |
| 📁 Media | Librería de vídeos/imágenes/audio con thumbnails |
| ✨ IA | Montaje, gráficos y media IA — ver `docs/ia.md` |

Plantillas, proyectos guardados, renders y ajustes de proyecto están en la **pantalla de inicio** y el **topbar** (no en el panel lateral).

## Panel derecho — Inspector

Edita las propiedades del clip seleccionado mediante **`UnifiedElementEditor`** (Contenido / HTML+CSS / JSON). Para clips con transform, incluye sección «Posición en pantalla». Ver **`docs/inspector.md`** y **`docs/elementos.md`**.

## Atajos de teclado

| Tecla | Acción |
|-------|--------|
| Espacio / K | Play / Pausa |
| ← / → | −1 / +1 frame |
| Shift+← / Shift+→ | −10 / +10 frames |
| Home / End | Inicio / Final |
| Delete | Eliminar clips seleccionados |
| Ctrl+Z / Ctrl+Shift+Z | Undo / Redo |
| Ctrl+D | Duplicar clip seleccionado |
| S | Separar clip en el playhead |
| Ctrl+A | Seleccionar todos los clips |
| F | Fullscreen preview |
| ? | Overlay de atajos |
| Arrows (clip selected + transform) | Nudge 1% (Shift: 10%) |
| Ctrl+Scroll en timeline | Zoom in/out |

## applyClips — mutación con historial

**Todas** las mutaciones de clips deben pasar por `applyClips(newClips, pushToHistory)`:

```typescript
function applyClips(newClips: Clip[], push = true) {
  if (push) setHistory(h => [...h.slice(-49), clips]);
  setClips(newClips);
  clipsDirtyRef.current = true;  // señala que hay cambios sin guardar
}
```

Nunca llamar a `setClips` directamente. Nunca llamar a `applyClips(clips, false)` a menos que sea una actualización visual temporal (como durante el drag).

## Auto-save

`clipsDirtyRef` se pone a `true` cada vez que se llama a `applyClips`. Un timer de 30s verifica si hay cambios y llama a `forceSave()`, que persiste el proyecto actual en el servidor como `__autosave__`. Al arrancar, si existe un autosave, se muestra un banner de recuperación.

## Estilos

`src/editor/editor.css` — dark theme con variables CSS:

```css
--bg: #0D0D0F         /* fondo general */
--panel: #16161A      /* paneles */
--surface: #1F1F24    /* superficies dentro de paneles */
--primary: #5E1EF8    /* color principal */
--accent: #A8FF43     /* acento */
--text: #F3F1EC       /* crema */
--text-2: #9B97A8     /* texto secundario */
--border: #2A2A35     /* bordes */
```
