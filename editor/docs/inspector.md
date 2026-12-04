# Inspector — Panel de propiedades contextual

## Qué es

El panel derecho (280px) del editor. Muestra campos editables del clip seleccionado en la timeline.

**Modelo unificado:** los bloques gráficos usan `UnifiedElementEditor` con secciones colapsables — Contenido, HTML y CSS, JSON avanzado. Guía completa en **`docs/elementos.md`**.

**Archivos clave:** `src/editor/components/Inspector.tsx` · `UnifiedElementEditor.tsx` · `src/registry/clipMeta.ts` (`CLIP_META`).

---

## Estados

### Sin clip seleccionado

- Si hay clip de vídeo en el proyecto: vista de **Audio del vídeo** con enlace a pestaña 🔊 Audio.
- Si no: instrucciones para seleccionar un clip.

### Con clip seleccionado

```
┌─────────────────────────┐
│ [icono] Tipo de clip  ✕ │  ← Header (+ ✎ Diseñar si aplica)
├─────────────────────────┤
│ Audio del vídeo         │  ← Solo video/audio (AudioMixerPanel)
│  Volumen · Mute · Fades │
├─────────────────────────┤
│ Contenido               │  ← UnifiedElementEditor
│  [campos del tipo]      │
│ HTML y CSS              │
│ JSON avanzado           │
├─────────────────────────┤
│ Posición y duración     │  ← Colapsable (timing)
│ Transformar             │  ← Colapsable (si TRANSFORM_TYPES)
├─────────────────────────┤
│ Recorte y archivo       │  ← Solo clip "video"
│  Upload · startAt       │
│  → Ir a Subtítulos      │
└─────────────────────────┘
```

---

## Sección timing (común a todos)

| Campo | Propiedad | Unidad |
|-------|-----------|--------|
| Inicio | `startFrame` | Segundos (×30 → frames) |
| Duración | `durationFrames` | Segundos (×30 → frames) |
| Pista | `track` | Entero (0=vídeo, 1=marca, 2+=gráficos) |

Duración mínima: 1 segundo (30 frames).

---

## Sección Transformar

Visible para tipos en `TRANSFORM_TYPES` (`src/registry/transforms.ts`):

`text`, `lowerthird`, `overlay`, `imageoverlay`, `colorbg`, `watermark`, `countup`, `typewriter`, `custom`, `textbox`, `shape`, `sticker`, `statbar`, `cta`, `countdown`, `quote`, `bulletlist`, `steps`, `badge`, `compare`, `pricing`, `iconrow`, `profile`, `barchart`, `alert`, `milestones`, `modulecard`, `freeblock`.

| Campo | Descripción |
|-------|-------------|
| X / Y | Posición del centro (% del canvas) |
| W / H | Dimensiones (% del canvas) |
| Rotación | Grados (−180 a 180) |
| Opacidad | Slider 0–100% |
| 🔒 Lock aspect | Mantiene proporción W:H al redimensionar |

Acciones rápidas: **Centrar** · **Pantalla completa** · **Reset** (restaura `DEFAULT_TRANSFORMS[type]`).

También editable con **CanvasOverlay** sobre el Player (handles de resize/rotación).

---

## UnifiedElementEditor — secciones

| Sección | Qué guarda |
|---------|-----------|
| **Contenido** | Props del tipo (`titulo`, `texto`, colores…) según `CLIP_META[type].fields` |
| **HTML y CSS** | `props.html`, `props.css` — override a `FreeBlock` si hay HTML |
| **JSON avanzado** | `props` + `transform` completo — colapsado por defecto |

Campos agrupados por `field.group`: `main` · `style` · `advanced`.

Botón **✎ Diseñar** en el header abre `ClipDesignModal` (editor ampliado con preview).

---

## AudioMixerPanel

Para clips `video` y `audio`:

| Control | Prop |
|---------|------|
| Volumen | `volume` (0–1) |
| Mute | `muted` |
| Fade in/out | `fadeIn`, `fadeOut` (solo `audio`) |

El audio del vídeo principal también se controla desde la pestaña **🔊 Audio** del panel izquierdo.

---

## Tipos de campo (PropField)

| `type` | Renderiza |
|--------|-----------|
| `"text"` | `<input type="text">` |
| `"number"` | `<input type="number">` con min/max/step |
| `"boolean"` | Toggle switch |
| `"select"` | `<select>` con `options[]` |
| `"range"` | Slider + valor numérico |
| `"color"` | `<ColorPicker>` — paleta de marca + opacidad |

Definidos en `src/editor/components/EditorFields.tsx`.

---

## Campos por tipo (resumen)

Metadata completa en `src/registry/clipMeta.ts`. Referencia detallada por tipo: **`docs/elementos.md`** y **`docs/bloques.md`**.

### Estructura
- **`video`**: `src`, `serverSrc`, `startAt`, `volume`, `muted`
- **`audio`**: `src`, `volume`, `startAt`, `fadeIn`, `fadeOut`
- **`transition`**: `subtipo`, `color`, `direction`
- **`imageoverlay`**: `src`, `opacidad`, `animacion` + botón **Animar con IA** (MiniMax)

### Texto clásico
- **`text`**: `titulo`, `subtitulo`, tamaños, `tema`, colores
- **`lowerthird`**: `nombre`, `cargo`
- **`overlay`**: `texto`, `acento`
- **`typewriter`**: `text`, `fontSize`, `showCursor`
- **`countup`**: `from`, `to`, `suffix`, `label`

### Bloques gráficos (30+ tipos)
`badge`, `cta`, `pricing`, `bulletlist`, `statbar`, `quote`, `barchart`, `freeblock`, etc. — ver `docs/elementos.md`.

---

## Actualización en tiempo real

Cada cambio re-seek del Player para actualizar el preview. Durante drag en canvas: `updateTransform(id, patch)` sin historial; `commitDrag()` al soltar.

---

## Añadir nuevos campos

1. Definición en `CLIP_META[type].fields` en **`src/registry/clipMeta.ts`**
2. Valor por defecto en `CLIP_META[type].defaultProps`
3. Manejar la prop en el componente motion correspondiente
4. `npm run schema:export` si cambias el schema público

`PropField` y `UnifiedElementEditor` son genéricos — no suelen necesitar cambios.
