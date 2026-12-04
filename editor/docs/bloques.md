# Bloques (tipos de clip)

Cada clip tiene un `type` que determina qué componente Remotion renderiza. Los tipos con soporte para `transform` (posición/tamaño/rotación libre) se marcan con ✦.

---

## `video` — Vídeo bruto

Renderiza el vídeo subido por el usuario con `OffthreadVideo`.

| Prop | Tipo | Descripción |
|------|------|-------------|
| `src` | string | URL para preview (blob:// en editor) |
| `serverSrc` | string | URL http:// para render server-side |
| `startAt` | number | Offset en segundos dentro del vídeo fuente |

Sin `src`: muestra un placeholder verde oscuro con icono de play.

---

## `intro` — Intro de marca

Animación de entrada de 3 segundos. **90 frames** fijos.

Componente: `src/components/brand/BrandIntro.tsx`

| Prop | Tipo | Descripción |
|------|------|-------------|
| `mostrarTagline` | boolean | Mostrar/ocultar la línea de texto bajo el logo |

---

## `outro` — Outro de marca

Pantalla de cierre de 4 segundos con URL y CTA. **120 frames** fijos.

Componente: `src/components/brand/BrandOutro.tsx`

| Prop | Tipo | Descripción |
|------|------|-------------|
| `urlWeb` | string | URL mostrada (vacío = web de la marca en Ajustes) |
| `textoCta` | string | Texto del botón/llamada a la acción |

---

## ✦ `text` — Título Animado

Título con subtítulo animado. **120 frames** por defecto. Soporta transform.

Componente: `src/components/motion/TituloAnimado.tsx`

| Prop | Tipo | Opciones |
|------|------|----------|
| `titulo` | string | — |
| `subtitulo` | string | — |
| `posicion` | select | `top` · `center` · `bottom` |
| `tema` | select | `dark` · `light` |

---

## ✦ `lowerthird` — Lower Third

Nombre y cargo del ponente. **120 frames** por defecto. Soporta transform.

Componente: `src/components/motion/LowerThird.tsx`

| Prop | Tipo | Descripción |
|------|------|-------------|
| `nombre` | string | Nombre completo |
| `cargo` | string | Cargo o descripción |

---

## ✦ `overlay` — Text Overlay

Frase destacada con una palabra en color lima. **90 frames** por defecto. Soporta transform.

Componente: `src/components/motion/TextOverlay.tsx`

| Prop | Tipo | Opciones |
|------|------|----------|
| `texto` | string | Frase completa |
| `acento` | string | Palabra a resaltar en lima |
| `posicion` | select | `top` · `center` · `bottom` |

---

## ✦ `watermark` — Marca de agua

Logo de la marca (Ajustes → Marca) en esquina superior derecha. `locked: true` en todas las plantillas.

Componente: `src/components/brand/Watermark.tsx`

---

## ✦ `typewriter` — Efecto Typewriter

Texto que aparece carácter a carácter. **120 frames** por defecto. Soporta transform.

Componente: `src/components/motion/TypewriterText.tsx`

| Prop | Tipo | Default |
|------|------|---------|
| `text` | string | `"Escribe aquí..."` |
| `fontSize` | number | `64` |
| `showCursor` | boolean | `true` |

---

## ✦ `countup` — Contador animado

Número que cuenta de un valor a otro con easing. **90 frames** por defecto. Soporta transform.

Componente: `src/components/motion/CountUp.tsx`

| Prop | Tipo | Default |
|------|------|---------|
| `from` | number | `0` |
| `to` | number | `100` |
| `suffix` | string | `""` |
| `label` | string | `""` (texto bajo el número) |

---

## `transition` — Transición

Transición animada entre dos clips. No soporta transform (ocupa siempre full-canvas).

Componente: se selecciona por `props.subtipo`.

| Subtipo | Componente |
|---------|-----------|
| `fade` | `FadeTransition` |
| `glitch` | `GlitchTransition` |
| `slide` | `SlideTransition` |
| `zoom` | `ZoomTransition` |

| Prop | Tipo | Descripción |
|------|------|-------------|
| `subtipo` | select | fade/glitch/slide/zoom |
| `color` | color | Color del fade (solo `fade`) |
| `direction` | select | left/right/up/down (solo `slide`) |

---

## `audio` — Pista de audio

Pista de música o efectos con fade in/out.

Componente: `src/components/motion/AudioTrack.tsx`

| Prop | Tipo | Default |
|------|------|---------|
| `volume` | range 0–1 | `1` |
| `startAt` | number | `0` |
| `fadeIn` | range 0–3 | `0` (segundos) |
| `fadeOut` | range 0–3 | `0` (segundos) |

---

## ✦ `imageoverlay` — Imagen superpuesta

Imagen con animación de entrada. Soporta transform.

Componente: `src/components/motion/ImageOverlay.tsx`

| Prop | Tipo | Default |
|------|------|---------|
| `src` | string | URL de la imagen |
| `posicion` | select | `bottom-right` |
| `escala` | range 0.1–1 | `0.25` |
| `opacidad` | range 0–1 | `1` |
| `animacion` | select | fade/slide/scale |

Botón "🎬 Animar con IA" en el preview → genera vídeo animado con MiniMax M3.

---

## ✦ `colorbg` — Fondo de color

Color sólido o gradiente. Soporta transform.

Componente: `src/components/motion/ColorBackground.tsx`

| Prop | Tipo | Descripción |
|------|------|-------------|
| `color` | color | Color primario |
| `color2` | color | Color secundario (gradiente) — opcional |
| `angulo` | range 0–360 | Ángulo del gradiente en grados |

---

## Transform types (✦)

Los tipos con posición libre están en `TRANSFORM_TYPES` (`src/registry/transforms.ts`): todos los bloques gráficos excepto `video`, `intro`, `outro`, `audio`, `transition`.

Lista completa: `text`, `lowerthird`, `overlay`, `imageoverlay`, `colorbg`, `watermark`, `countup`, `typewriter`, `custom`, `textbox`, `shape`, `sticker`, `statbar`, `cta`, `countdown`, `quote`, `bulletlist`, `steps`, `badge`, `compare`, `pricing`, `iconrow`, `profile`, `barchart`, `alert`, `milestones`, `modulecard`, `freeblock`.

Cuando `clip.transform` está definido, `TransformLayer` en `DynamicSequence.tsx` posiciona con coordenadas center-based (% del canvas).

```typescript
type ClipTransform = {
  x: number;       // % del centro horizontal (0–100)
  y: number;       // % del centro vertical (0–100)
  w: number;       // % del ancho del canvas
  h: number;       // % del alto del canvas
  rotation: number;
  opacity: number; // 0–1
  lockAspect: boolean;
};
```

---

## Bloques gráficos adicionales (30+ tipos)

Además de los tipos documentados arriba, el editor incluye:

| Categoría | Tipos |
|-----------|-------|
| Texto / UI | `textbox`, `custom`, `quote`, `badge`, `cta`, `alert` |
| Datos | `statbar`, `countdown`, `bulletlist`, `steps`, `iconrow`, `barchart`, `milestones` |
| Tarjetas | `compare`, `pricing`, `profile`, `modulecard` |
| Visual | `shape`, `sticker`, `freeblock` |

Campos, defaults y guía de edición: **`docs/elementos.md`**. Schema JSON: `schema/clip-types.json`.

**Override HTML:** si cualquier tipo tiene `props.html` no vacío, se renderiza como `FreeBlock` en lugar del componente React.

---

## Añadir un bloque nuevo

1. Crear componente en `src/components/motion/NuevoBloque.tsx`
2. Añadir entrada en **`CLIP_META`** en `src/registry/clipMeta.ts` (`label`, `icon`, `defaultDuration`, `defaultProps`, `fields`, opcional `defaultTransform`)
3. Registrar en `clipComponents.ts` y añadir case en `ClipRenderer` (`DynamicSequence.tsx`)
4. Si soporta transform: añadir a `TRANSFORM_TYPES` + `DEFAULT_TRANSFORMS` en `src/registry/transforms.ts`
5. Si la IA puede proponerlo: `AI_BLOCK_TYPES` en `registry/index.ts` + prompt en `aiPrompts.ts`
6. `npm run schema:export` → actualiza `schema/clip-types.json`

---

## Orden de renderizado

`DynamicSequence` renderiza clips en orden de `track` (menor = más abajo en el stack visual):

```typescript
const sorted = [...clips].sort((a, b) =>
  a.track !== b.track ? a.track - b.track : (a.zIndex ?? 0) - (b.zIndex ?? 0)
);
```

Track 0 = fondo (vídeo principal). Track 1 = marca/watermark. Track 2+ = gráficos/texto.
