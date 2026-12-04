# Línea del tiempo (Timeline)

## Arquitectura

El componente `Timeline` vive en `src/editor/components/Timeline.tsx` y se usa desde `EditorApp.tsx`. Coordina con el Player de Remotion para seek en tiempo real.

## Estructura visual

```
┌──────┬──────────────────────────────────────────────
│ Pista│  0s    1s    2s    3s    4s    5s ...    ← Regla
│Vídeo │  [─────────────────────────────] ‖        ← Track 0
│Marca │        [───────────────────────]           ← Track 1
│Gráf 1│        [──────] [─────────────]            ← Track 2
└──────┴──────────────────────────────────────────────
                          ↑
                       Playhead
```

## Zoom

`Ctrl+Scroll` sobre la timeline → zoom in/out. También con botones `−` `+` en la esquina inferior derecha.

| Control | Efecto |
|---------|--------|
| `Ctrl+Scroll hacia arriba` | Zoom in (`pxPerFrame × 1.2`) |
| `Ctrl+Scroll hacia abajo` | Zoom out (`pxPerFrame / 1.2`) |
| Botón `−` | `pxPerFrame / 1.5` |
| Botón `+` | `pxPerFrame × 1.5` |
| Botón `⊡` | Auto-fit (ver toda la composición) |

Rango: 0.3 – 30 px/frame.

## Coordenadas

- `pxPerFrame`: factor de zoom (píxeles por frame)
- `startFrame × pxPerFrame` = posición `left` del segmento
- `durationFrames × pxPerFrame` = ancho `width` del segmento

## Nombres de pista

Doble-click en la etiqueta de pista → input inline para renombrar. `trackNames: Record<number, string>` state en EditorApp:

```typescript
const [trackNames, setTrackNames] = useState<Record<number, string>>({ 0: "Vídeo", 1: "Marca" });
```

Los nombres personalizados persisten en el proyecto guardado.

## Regla de tiempo

Densidad de ticks adaptativa:

| Duración total | Paso de ticks |
|---|---|
| ≤ 10s | 0.5s |
| ≤ 30s | 1s |
| ≤ 90s | 5s |
| ≤ 300s | 10s |
| > 300s | 30s |

## Playhead

Línea vertical que muestra el frame actual. Interacción:
- **Click en pistas** → seek al frame correspondiente
- **Arrastrar la cabeza** (triángulo superior) → scrubbing en tiempo real

## Interacción con clips

```
[◀|━━━━━━━━━━━━━━━━━━━━━━━━━━━|▶]
  ↑  ↑                          ↑
  │  Cuerpo (drag para mover)   │
  │                             Trim derecho
  Trim izquierdo
```

### Mover clip (zona central)
Desplaza `startFrame` manteniendo `durationFrames`.

### Trim izquierdo
Cambia `startFrame` y ajusta `durationFrames` para mantener el punto final.

### Trim derecho
Solo cambia `durationFrames`.

Duración mínima: `MIN_CLIP_FRAMES = 30` (1 segundo a 30fps).

## Snap magnético

Durante cualquier drag, el frame se "engancha" a puntos de snap cercanos (umbral: 8px):

```typescript
const snapPoints = [
  0,              // inicio absoluto
  currentFrame,   // posición del playhead
  totalFrames,    // fin de la composición
  ...clips.flatMap(c => [c.startFrame, c.startFrame + c.durationFrames])
];
```

## Multi-selección

- **Click**: selecciona un clip
- **Shift+click**: añade/quita al selection set
- **Ctrl+A**: selecciona todos
- **Delete**: elimina todos los seleccionados en un solo `applyClips()`
- **Drag** de clip con multi-selección: mueve todos con offset relativo

## Clips bloqueados

Los clips con `locked: true` no tienen handles de trim ni cuerpo arrastrable. Cursor `default`. Se pueden seleccionar para ver sus propiedades en el Inspector.

## Waveform en clips de audio

Los clips `type: "audio"` muestran una visualización de waveform en barras. El servidor provee los datos vía:

```
GET /api/assets/waveform/:filename → Float32Array como JSON
```

Los datos se cachean en el cliente en `waveformCache` (Map<string, Float32Array>) para no hacer fetches repetidos.

## Visualización de thumbnails

Los clips `type: "video"` e `type: "imageoverlay"` en el panel de Assets muestran thumbnails reales generados por el servidor (`/api/assets/thumbnail/video/:fn` y `/api/assets/thumbnail/image/:fn`). Pendiente: mostrar también como fondo en los clips del timeline (E5).
