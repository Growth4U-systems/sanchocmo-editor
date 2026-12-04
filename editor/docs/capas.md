# Capas animadas

Animan los elementos **internos** de un diseño HTML (un freeblock, o cualquier clip con `props.html`): cada palabra de un titular, una barra que crece, tarjetas que giran una tras otra. Es el mismo dato lo escriba la IA o lo edites tú en el inspector.

## Cómo funciona

1. En el HTML del clip, cada elemento que se va a animar lleva `data-layer="nombre"`.
2. `props.layers` guarda una capa por nombre, con **pistas de keyframes** por propiedad.
3. En cada fotograma, `FreeBlock` calcula el estado de cada capa y lo aplica como CSS. No se usa `animation` ni `@keyframes` (no se sincronizan con el render).

Con capas, el bloque deja de aplicar su entrada enlatada (`animacion`): el movimiento lo definen ellas. La entrada/salida del clip entero (`entrada`, `salida`, `motion`) sigue disponible.

```html
<h1 data-layer="titulo">Edita con IA. Termina a mano.</h1>
<div class="barra" data-layer="barra"></div>
```

```json
"layers": [
  { "target": "titulo", "split": "word", "stagger": { "frames": 3 },
    "tracks": {
      "opacity": [ { "frame": 6, "value": 0, "ease": { "bezier": [0.16, 1, 0.3, 1] } }, { "frame": 21, "value": 1 } ],
      "selfY":   [ { "frame": 6, "value": 60, "ease": { "bezier": [0.16, 1, 0.3, 1] } }, { "frame": 21, "value": 0 } ]
    } },
  { "target": "barra", "origin": "0% 50%",
    "tracks": { "scaleX": [ { "frame": 12, "value": 0, "ease": { "spring": { "damping": 20, "stiffness": 200 } } }, { "frame": 33, "value": 1 } ] } }
]
```

## Propiedades de una pista

| Propiedad | Unidad |
|-----------|--------|
| `opacity` | 0–1 |
| `x`, `y` | % del ancho/alto del **bloque** |
| `selfX`, `selfY` | % del tamaño del **propio elemento** (100 = su ancho/alto) |
| `scale`, `scaleX`, `scaleY` | factor (1 = tamaño normal) |
| `rotate`, `rotateX`, `rotateY` | grados; X/Y son 3D (usa `perspective`, en % del ancho del bloque) |
| `blur` | 10 ≈ 1 % del ancho del bloque |
| `clipTop`, `clipRight`, `clipBottom`, `clipLeft` | % recortado desde ese borde (100 = oculto) |
| `color`, `background` | color CSS |

Antes del primer keyframe y después del último, la pista mantiene su valor. `ease` gobierna el tramo que **empieza** en ese keyframe:

- con nombre: `linear`, `ease-in`, `ease-out`, `ease-in-out`, `hold`
- `{ "bezier": [x1, y1, x2, y2] }` — curva libre
- `{ "spring": { "damping", "stiffness?", "mass?" } }` — muelle, estirado al tramo (el keyframe final marca cuándo se asienta)

## Partir en unidades

`split` anima por separado cada `word`, `letter` o hijo directo (`children`) del elemento; `stagger.frames` es el retraso entre unidades y `stagger.from` el orden (`start`, `end`, `center`, `random` con `seed`). Límites: 24 capas por clip, 120 unidades por capa, 12 keyframes por pista.

Los elementos `inline` (un `<span>` sin más) no admiten transformaciones: usa `display:inline-block` o un `<div>`.

## Formato para la IA

Las operaciones `setLayerMotion` y `addClip` (y `layers` en los bloques generados) aceptan una forma más corta que `normalizeAiLayers` (`src/registry/aiMotion.ts`) convierte a los keyframes explícitos de arriba:

```json
{ "target": "titulo", "split": "word", "stagger": 3,
  "preset": "rise", "at": 0.2, "duration": 0.5, "ease": "snap",
  "out": { "preset": "fade", "duration": 0.3 } }
```

- **Entradas** (`preset`): `fade`, `rise`, `drop`, `slide-left`, `slide-right`, `scale-in`, `pop`, `blur-in`, `wipe-up|down|left|right`, `flip-up`.
- **Salidas** (`out`): `fade`, `rise`, `drop`, `slide-left`, `slide-right`, `scale-out`, `blur-out`, `wipe-*`. Terminan con el clip; con escalonado se adelantan para que la última unidad también acabe a tiempo.
- **Curvas con nombre** (`ease`): `snap`, `soft`, `emphasized`, `accelerate`, `spring`, `spring-soft`, `spring-bouncy`.
- **Tiempos** de los keyframes de `tracks`: `sec`, `frame` o `beat` (con `bpm`).

El estilo de movimiento del proyecto pone la curva, la duración y el escalonado cuando la capa no los indica: ver [`oficio.md`](oficio.md).

## Edición manual

Inspector → **Capas animadas** (aparece cuando el diseño tiene elementos `data-layer`):

- **+ Animar «nombre»** crea la capa con la entrada y salida elegidas; **Rehacer** sustituye las pistas de la capa abierta.
- Por capa: animar por elemento/palabra/letra/hijo, frames de escalonado y su orden, pausar o quitar.
- Por pista: ◆ añade o quita un keyframe en el cursor de la línea de tiempo; cada keyframe tiene frame, valor y curva hasta el siguiente.
- **✎ Editar curva**: curva bezier con dos tiradores (o sus cuatro números) o muelle con amortiguación y rigidez; la gráfica es la curva real que usa el render.

En el **lienzo**, doble clic sobre un elemento con capa abre esa capa en el inspector.

En la **línea de tiempo**, los rombos del clip son sus keyframes: amarillos los de la caja (posición, tamaño, opacidad), del color de acento los de las capas. Un clic lleva el cursor a ese instante; arrastrar un rombo mueve en el tiempo todos los keyframes que caen en él, con su curva. Se deshace con ⌘Z.

Los keyframes de la **caja** del clip aceptan las mismas curvas (Inspector → Posición en pantalla → Curva al siguiente ◆).

Al dividir un clip o recortarlo por la izquierda, los keyframes de sus capas se desplazan con él.

## Diseños a pantalla completa

`sinMargen: true` (Inspector → «Sin margen interior») hace que el diseño llegue al borde de su caja. Con la caja a 100×100 sirve para fondos y escenas completas.

## Código

| Pieza | Archivo |
|-------|---------|
| Tipos, resolución por frame, CSS, partido de texto | `src/compositions/motionLayers.ts` |
| Render | `src/components/motion/FreeBlock.tsx` |
| Normalizador de la forma de la IA y presets | `src/registry/aiMotion.ts` |
| Contrato guardado (`motionLayersSchema`) | `src/registry/clipSchema.ts` |
| Operación `setLayerMotion` | `src/editor/actions/timelineTools.ts` |
| Editor manual | `src/editor/components/LayersEditor.tsx`, `EaseEditor.tsx` |
| Marcadores y arrastre de keyframes | `src/editor/utils/keyframes.ts` (`listKeyframeMarkers`, `moveKeyframesAt`), `Timeline.tsx` |
| Tests | `scripts/motion-layers.test.ts` |
