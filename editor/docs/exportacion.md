# Exportación

## Flujo completo

```
Usuario pulsa "Exportar MP4"
  │
  ├─ 1. Selecciona preset (720p / 1080p / 4K / 9:16 / 1:1)
  │
  ├─ 2. Transforma clips (blob:// → serverSrc para tipo "video")
  │
  ├─ 3. POST /api/render-stream (SSE) con { compositionId, inputProps, width, height }
  │
  ├─ 4. Servidor: getBundle() → bundle cacheado de src/index.ts
  │
  ├─ 5. Servidor: renderMedia → genera ~/AIEditor/renders/<id>.mp4
  │
  ├─ 6. SSE: { pct: N } → actualiza barra de progreso
  │
  └─ 7. SSE: { done: true, downloadUrl, filename } → auto-descarga
```

## Presets de render

Selector en el topbar:

| Preset | Resolución |
|--------|-----------|
| 720p | 1280×720 |
| 1080p | 1920×1080 |
| 4K | 3840×2160 |
| Vertical 9:16 | 1080×1920 |
| Cuadrado 1:1 | 1080×1080 |

## Endpoint SSE `/api/render-stream`

```
POST http://localhost:3002/api/render-stream
Content-Type: application/json

{
  "compositionId": "DynamicSequence",
  "inputProps": { "clips": [...], "totalFrames": 510 },
  "width": 1920,
  "height": 1080
}
```

Eventos SSE:
```
data: {"pct":10}
data: {"pct":45}
data: {"pct":100}
data: {"done":true,"downloadUrl":"http://localhost:3002/renders/...","filename":"..."}
```

## Cola de renders

El tab "Renders" en el panel izquierdo muestra la cola de renders con:
- Nombre del render + timestamp
- Barra de progreso (% via SSE)
- Botón de descarga cuando termina
- Botón de eliminación

Los renders se guardan en `{proyecto}/renders/` (con proyecto abierto) o `~/AIEditor/renders/` (legacy) y persisten entre sesiones.

## Transformación de clips antes del export

Los clips `type: "video"` usan `blob://` en el editor (no accesible desde el renderer headless). Antes de enviar al servidor se intercambia por `serverSrc`:

```typescript
const exportClips = clips.map(c =>
  c.type === "video" && c.props.serverSrc
    ? { ...c, props: { ...c.props, src: c.props.serverSrc } }
    : c
);
```

El `serverSrc` es la URL `http://localhost:3002/uploads/<fileId>` devuelta por `/api/transcribe`.

## Bundle cache

El bundle de Remotion (~30s la primera vez) se pre-compila al arrancar el servidor en background. El indicador en el topbar muestra si el bundle está listo. Una vez en caché, los renders son inmediatos.

## Calidad y codec

| Parámetro | Valor |
|-----------|-------|
| Codec | h264 |
| FPS | 30 |
| Formato | MP4 |
| Resolución | Según preset seleccionado |

## Paso previo al export con vídeo del usuario

Para que el export incluya el vídeo del ponente:

1. Seleccionar el clip de tipo `video` en la timeline
2. En el Inspector, subir el vídeo en la zona de upload
3. Pulsar "✨ Analizar con IA" (o solo "Subir" si no se necesita la transcripción)
4. Esperar confirmación de "✓ Subido al servidor"

Sin este paso, el clip de vídeo exportará el placeholder verde oscuro. Los clips de IA (texto, gráficos) sí se exportan correctamente sin necesidad de vídeo.
