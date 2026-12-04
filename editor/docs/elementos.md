# Elementos — Modelo unificado de edición

Guía de referencia para clips gráficos, presets («Mis elementos») y el panel de propiedades del editor.

**IA V3:** el inspector permite convertir textos e imágenes del HTML en campos
editables y restaurar el original. Cuando hay un override HTML oculta los controles
del componente que ya no afectan a la imagen. Los packs nuevos usan versión 2;
se siguen leyendo los anteriores. Consulta los [límites y pruebas](IA_V3_ESTADO.md).

---

## Resumen: un solo panel, tres capas

Todos los bloques gráficos se editan en el **mismo panel** (inspector derecho o modal «Diseñar»). Ya no hay pestañas separadas Contenido / Estilos / JSON.

| Sección del panel | Qué guarda | Cuándo usarla |
|-------------------|-----------|---------------|
| **Contenido** | `props` del tipo (textos, colores, números…) | Edición normal — campos visuales del bloque |
| **HTML y CSS** | `props.html`, `props.css` (+ `customCss` en freeblock) | Diseño libre o retocar estilos con código |
| **JSON avanzado** | Todo `props` + `transform` | Solo import/export o IA — colapsado por defecto |

Además, en la timeline:

| Sección | Qué guarda |
|---------|-----------|
| **Posición en pantalla** | `clip.transform` (x, y, w, h, rotación, opacidad) |
| **Tiempo y pista** | `startFrame`, `durationFrames`, `track` |

---

## Cómo se renderiza un elemento

```
                    ┌─────────────────────────────────────┐
                    │  ¿props.html tiene contenido?       │
                    └──────────────┬──────────────────────┘
                           sí      │      no
                    ┌──────────────▼──────────────┐      │
                    │  FreeBlock (HTML + CSS)      │      │
                    └─────────────────────────────┘      │
                                           ┌─────────────▼─────────────┐
                                           │  Componente React del tipo │
                                           │  (TituloAnimado, Badge…)   │
                                           └─────────────┬───────────────┘
                                                         │
                                           ┌─────────────▼───────────────┐
                                           │  ¿props.css / customCss?    │
                                           │  → ClipStyleWrapper (scope) │
                                           └─────────────────────────────┘
```

### Modo componente (por defecto)

- El bloque usa su componente React (`text` → `TituloAnimado`, `badge` → `Badge`, etc.).
- Los campos de **Contenido** mapean a props del componente (`titulo`, `colorTexto`, `fontSize`…).
- **CSS** sin HTML aplica sobre el componente con selectores de etiqueta: `h2 { … }`, `p { … }`.

### Modo HTML (override)

- Si `props.html` **no está vacío**, el componente tipado se **sustituye** por `FreeBlock`.
- `props.css` estiliza las clases del HTML.
- Los campos de Contenido del tipo original dejan de afectar al render (salvo que reutilices sus valores al escribir el HTML a mano).

### Modo freeblock (`clipType: "freeblock"`)

- Siempre diseño libre.
- **Contenido** → campo `texto` (modo rápido si no hay HTML).
- **HTML y CSS** → muestra el markup y estilos **efectivos** (incluida la plantilla por defecto si están vacíos).
- Al editar HTML/CSS en el panel, el valor se **persiste** en `props` — ya no hay «código invisible» que no se podía modificar.

---

## Estructura de datos

### Clip en timeline

```typescript
type Clip = {
  id: string;
  type: ClipType;           // ej. "text", "badge", "freeblock"
  track: number;
  startFrame: number;
  durationFrames: number;
  props: Record<string, unknown>;
  transform?: ClipTransform;  // posición libre en canvas
  locked?: boolean;
};
```

### Element Pack (preset / «Mis elementos»)

```typescript
type ElementPack = {
  version: 1;
  id: string;
  name: string;
  icon: string;             // emoji del panel
  clipType: ClipType;
  props: Record<string, unknown>;
  transform?: ClipTransform;
  durationSec: number;
  source: "system" | "user";
  tags?: string[];
  description?: string;
};
```

Guardado en `~/AIEditor/elements/` y embebido en proyectos `.aieditor` como `customElements[]`.

### Props universales (cualquier tipo con transform)

| Clave | Tipo | Uso |
|-------|------|-----|
| `html` | string | Markup personalizado — activa modo HTML |
| `css` | string | Hoja de estilos (con HTML o sobre componente) |
| `customCss` | string | Capa CSS extra (legacy; preferir `css`) |
| `escalaTipografia` | number | Multiplicador global de texto/iconos (0.5–2) |

### Transform (posición libre)

```typescript
type ClipTransform = {
  x: number;        // % centro horizontal (0–100)
  y: number;        // % centro vertical
  w: number;        // % ancho del canvas
  h: number;        // % alto del canvas
  rotation: number; // grados
  opacity: number;  // 0–1
  lockAspect: boolean;
};
```

Tipos **con** transform: `text`, `lowerthird`, `overlay`, `badge`, `cta`, `freeblock`, etc. (ver `TRANSFORM_TYPES` en `src/registry/transforms.ts`).

Tipos **sin** transform: `video`, `intro`, `outro`, `audio`, `transition` — ocupan el canvas completo o su layout interno.

---

## Campos de contenido por tipo

Definidos en `src/registry/clipMeta.ts`. Grupos en el inspector:

- **main** — textos y datos principales (siempre visibles)
- **style** — colores, tamaños, animaciones (sección «Colores y estilo»)
- **advanced** — opciones menos frecuentes («Más opciones»)

### Texto

| Tipo | Campos principales |
|------|-------------------|
| `text` | `titulo`, `subtitulo`, `fontSizeTitulo`, `fontSizeSubtitulo`, `tema`, `posicion`, colores |
| `lowerthird` | `nombre`, `cargo`, `tamanioNombre`, colores |
| `overlay` | `texto`, `acento`, `fontSize`, colores |
| `typewriter` | `text`, `fontSize`, `showCursor`, colores |
| `textbox` | `texto`, `fontSize`, bordes, `alineacion`, `sombra` |
| `quote` | `texto`, `autor`, tamaños, colores |
| `custom` | `texto`, `fontSize`, `color`, `fondo`, `bordeColor`, `negrita` |

### Visual / UI

| Tipo | Campos principales |
|------|-------------------|
| `badge` | `texto`, `emoji`, `estilo`, `tamano`, colores |
| `cta` | `titulo`, `subtitulo`, `boton`, `emoji`, `estilo`, colores |
| `sticker` | `emoji`, `iconSize`, `animacion`, `colorFondo` |
| `shape` | `tipo` (rect/circle/line), `colorRelleno`, `grosorBorde`, `grosorLinea` |
| `statbar` | `label`, `valor`, `maximo`, `sufijo`, `animacion`, colores |
| `countup` | `from`, `to`, `suffix`, `label`, tamaños, colores |
| `countdown` | `desde`, `label`, `mostrarCirculo`, colores |
| `compare` | `textoAntes`, `textoDespues`, etiquetas, colores columnas |
| `pricing` | `titulo`, `precio`, `periodo`, `items`, `boton`, `destacado`, colores |
| `profile` | `nombre`, `cargo`, `bio`, `avatarUrl`, `emoji`, `layout`, colores |
| `alert` | `texto`, `subtitulo`, `tipo`, `emoji`, `ancho`, colores |
| `modulecard` | `numero`, `totalModulos`, `titulo`, `progreso`, `items`, colores |

### Listas y datos

| Tipo | Formato de listas |
|------|-------------------|
| `bulletlist` | `items`: un punto por línea |
| `steps` | `items`: un paso por línea |
| `iconrow` | `items`: `emoji\|texto` por línea |
| `barchart` | `datos`: `etiqueta\|valor` por línea |
| `milestones` | `hitos`: `nombre\|subtítulo` por línea |
| `pricing` | `items`: un beneficio por línea |

### Media y estructura

| Tipo | Campos |
|------|--------|
| `video` | `src`, `serverSrc`, `startAt`, `volume` |
| `audio` | `src`, `volume`, `startAt`, `fadeIn`, `fadeOut` |
| `imageoverlay` | `src`, `opacidad`, `animacion` |
| `colorbg` | `color`, `color2`, `angulo` |
| `transition` | `subtipo`, `color` |
| `intro` / `outro` | props de marca (Ajustes → Marca) |
| `watermark` | (sin props — posición vía transform) |
| `freeblock` | `texto`, `html`, `css`, `alineacion`, `customCss` |

Referencia JSON completa para LLMs: `schema/clip-types.json`, `docs/llm-elements.md`.

---

## HTML y CSS — guía práctica

### Plantilla freeblock por defecto

Si un `freeblock` no tiene `html`/`css` guardados, el editor **muestra** la plantilla que se renderiza (editable de inmediato).

### HTML generado en todos los tipos

Para bloques tipados (`text`, `badge`, `cta`…), si `props.html` está vacío el panel **genera** el HTML a partir de los campos de Contenido (`titulo`, `texto`, `items`…). Ya no verás el textarea vacío.

- **Sin editar HTML** → el HTML del panel se sincroniza al cambiar Contenido; el vídeo usa el componente React.
- **Tras editar HTML** → modo override (`props.html` guardado); usa «Volver al componente» para resetear.
- **CSS** → si está vacío, se muestran estilos sugeridos según los colores de Contenido.

```html
<div class="card">
  <p class="title">Tu bloque libre</p>
  <p class="body">Edita HTML y CSS en el inspector…</p>
</div>
```

```css
.card {
  background: rgba(23, 54, 60, 0.92);
  border-left: 0.2em solid #A8FF43;
  border-radius: 0.6em;
  padding: 1em 1.4em;
}
.title { font-size: min(2.2cqw, 3.5cqh); color: #F3F1EC; }
.body  { font-size: min(1.3cqw, 2.2cqh); color: rgba(243,241,236,0.85); }
```

Constantes: `src/registry/freeblockDefaults.ts`.

### CSS sobre componentes tipados (sin HTML)

Ejemplo en un clip `text` (renderiza `<h2>` y `<p>`):

```css
h2 {
  color: #A8FF43;
  letter-spacing: 0.06em;
}
p {
  color: #F3F1EC;
  opacity: 0.9;
}
```

El CSS se aplica con scope `[data-clip-scope="<clipId>"]` y prioridad sobre estilos inline del componente.

### Colores de marca

| Nombre | Hex |
|--------|-----|
| Lima acento | `#A8FF43` |
| Teal oscuro | `#17363C` |
| Morado | `#5E1EF8` |
| Crema texto | `#F3F1EC` |
| Carbón | `#1D1D1B` |

Ver `src/brand/colors.ts` y `docs/brand.md`.

### Unidades en CSS de vídeo

Usa unidades relativas al contenedor del clip:

- `cqw` / `cqh` — % del transform box (`container-type: size`)
- `em` — relativo al font-size del elemento
- Evita `px` fijos de 1920×1080 salvo casos puntuales

---

## JSON avanzado (opcional)

Sección colapsada al final del panel. Formato:

```json
{
  "props": {
    "titulo": "Mi título",
    "css": "h2 { color: #A8FF43; }"
  },
  "transform": {
    "x": 50, "y": 45, "w": 78, "h": 26,
    "rotation": 0, "opacity": 1, "lockAspect": false
  }
}
```

Requiere pulsar **Aplicar** (o ⌘+Enter). Para edición diaria usa **Contenido** + **HTML y CSS**.

---

## Flujos habituales

### Editar un título del timeline

1. Selecciona el clip → panel **Propiedades**
2. **Contenido** → cambia `titulo`, colores, tamaños
3. Opcional: **HTML y CSS** → CSS con `h2 { … }` para detalles finos
4. **Posición en pantalla** → mueve/redimensiona en el canvas

### Crear preset reutilizable

1. Diseña el clip en timeline
2. «★ Guardar en Mis elementos»
3. O exporta Element Packs desde el panel izquierdo

### Pegar diseño desde IA / LLM

1. Genera JSON Element Pack (`docs/llm-elements.md`)
2. Panel izquierdo → Importar elementos
3. O pega `html` + `css` en **HTML y CSS**

### Convertir bloque tipado a diseño libre

1. Abre **HTML y CSS**
2. Escribe tu HTML (o copia el contenido actual)
3. Añade CSS con tus clases
4. El componente original queda sustituido

---

## Archivos clave del código

| Archivo | Responsabilidad |
|---------|-----------------|
| `src/registry/clipMeta.ts` | Campos y defaults por tipo |
| `src/registry/transforms.ts` | Transform por defecto |
| `src/registry/freeblockDefaults.ts` | Plantilla HTML/CSS freeblock |
| `src/registry/elementPack.ts` | Schema Element Pack |
| `src/editor/components/UnifiedElementEditor.tsx` | Panel unificado |
| `src/compositions/DynamicSequence.tsx` | Render: componente vs HTML vs CSS |
| `src/components/motion/FreeBlock.tsx` | Render HTML/CSS |
| `src/components/motion/ClipStyleWrapper.tsx` | CSS scoped sobre componentes |

---

## Preguntas frecuentes

**¿Por qué no veía el CSS al editar un freeblock nuevo?**  
Antes el textarea estaba vacío pero el vídeo mostraba la plantilla por defecto. Ahora el editor muestra el HTML/CSS **efectivo** y al editar se guarda en `props`.

**¿Necesito JSON?**  
No para uso normal. Solo para import masivo, debugging o integraciones IA.

**¿`posicion` en props vs `transform`?**  
`posicion` (top/center/bottom) solo aplica en componentes sin caja de transform explícita. En la práctica casi todos los gráficos usan `transform` del canvas.

**¿Puedo mezclar campos de Contenido y HTML?**  
Sí en el JSON, pero en render: si hay `html`, manda el HTML. Los campos del tipo no se aplican al visual hasta que borres el HTML.

---

*Última actualización: 2026-06-29 — alineado con `UnifiedElementEditor`, `clipMeta.ts`, 30+ tipos de clip.*
