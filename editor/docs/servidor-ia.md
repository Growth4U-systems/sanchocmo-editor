# Servidor IA — API Reference

## Arranque

```bash
npm run ia          # solo el servidor
npm run dev         # editor + servidor juntos
```

Puerto: `3002`. El editor (Vite en 3000) proxea `/api/*` automáticamente.

## Variables de entorno

```env
OPENAI_API_KEY=sk-...              # Visión + texto (si aiTextProvider=openai)
ANTHROPIC_API_KEY=sk-ant-...        # Texto JSON + visión (si aiTextProvider=claude)
MINIMAX_API_KEY=...                  # MiniMax M3 (text/img to video)
HIGGSFIELD_CREDENTIALS=KEY_ID:KEY_SECRET   # Higgsfield (text2image, img2video)
USER_DATA_DIR=                       # vacío = ~/AIEditor
```

Las keys también se pueden configurar desde `⚙ Ajustes` en la UI — se guardan en `~/AIEditor/config.json`. **Prioridad: Ajustes (config.json) > `.env` > defaults** — lo que cambies en la UI siempre gana.

**Proveedor de texto/visión:** `preferences.aiModels.textProvider` (`"claude"` | `"claude-code"` | `"openai"` | `"minimax"` | `"custom"`). Legacy: `preferences.aiTextProvider`. `claude-code` usa el CLI `claude` local logueado (suscripción, sin API key; experimental, sin visión).

**Modelo por función:** `preferences.aiModels.taskProviders` y `taskModels` para tareas `chat`, `montaje`, `graficos`, `elementos`, `textos`, `vision`. Si vacío, usa el proveedor predeterminado.

**Timeout LLM:** todas las llamadas tienen timeout (`LLM_TIMEOUT_MS`, por defecto 240 000 ms).

---

## GET `/api/ai/models`

Catálogo de modelos y selección activa.

**Respuesta:**
```json
{
  "catalog": { "claudeText": [...], "minimaxText": [...], "whisper": [...], ... },
  "active": { "textProvider": "minimax", "taskProviders": {}, "taskModels": {}, ... },
  "tasks": {
    "montaje": { "provider": "minimax", "model": "MiniMax-M3", "label": "MiniMax · MiniMax M3" },
    "graficos": { ... },
    "elementos": { ... },
    "textos": { ... },
    "vision": { ... }
  },
  "labels": { "text": "...", "vision": "...", "media": "...", "whisper": "..." }
}
```

---

## GET `/api/status`

Estado del servidor y credenciales.

**Respuesta:**
```json
{
  "firstRun": false,
  "userDataDir": "/Users/user/AIEditor",
  "minimax": true,
  "openai": true,
  "anthropic": true,
  "bundleListo": true,
  "bundling": false
}
```

---

## GET `/api/config`

Devuelve la configuración actual (nunca devuelve keys completas).

**Respuesta:**
```json
{
  "hasOpenAI": true,
  "openaiKeyMask": "••••sk-1",
  "hasAnthropic": true,
  "anthropicKeyMask": "••••ant-1",
  "hasMinimax": true,
  "minimaxKeyMask": "••••xyz1",
  "hasHiggsfield": true,
  "higgsfieldMask": "••••abcd",
  "aiTextProvider": "claude",
  "brand": { "primary": "#5E1EF8", "secondary": "#B9CBFF", "accent": "#A8FF43" },
  "preferences": { "autoSave": true, "aiTextProvider": "claude" },
  "userDataDir": "/Users/user/AIEditor"
}
```

## POST `/api/config`

Actualiza la configuración. Solo se actualizan los campos enviados.

**Request:**
```json
{
  "openaiKey": "sk-...",
  "anthropicKey": "sk-ant-...",
  "minimaxKey": "...",
  "higgsfieldCredentials": "KEY_ID:KEY_SECRET",
  "preferences": { "autoSave": false, "aiTextProvider": "openai" }
}
```

---

## Referencias visuales (visión IA)

Varios endpoints aceptan imágenes o vídeos de **referencia de estilo**. El servidor:

1. Resuelve la URL a archivo local (`~/AIEditor/assets/...`)
2. Extrae un frame si es vídeo (`visionService.extractVideoFrameJpeg`)
3. Analiza píxeles con Claude u OpenAI (`analyzeImageWithVision`)
4. Inyecta el resumen como `estiloVisual` en el prompt del LLM

**No se insertan en el timeline** cuando se usan como referencia pura (`role: "referencia"` en montar-proyecto).

**Formato común `referencias`:**
```json
[
  {
    "url": "http://localhost:3002/user-assets/images/ref.jpg",
    "type": "image",
    "name": "brand-ref.jpg",
    "prompt": "Colores y tipografía premium oscura"
  }
]
```

Máximo recomendado: 3 referencias en gráficos, 5 en montaje.

---

## POST `/api/agent-step` (SSE) — agente con tool-use nativo

Un paso del bucle agéntico del chat. Las tools van en el parámetro `tools` de la API del proveedor (Anthropic tool-use / OpenAI function calling); el cliente ejecuta las `toolCalls` sobre su copia del timeline y vuelve a llamar con los `tool_result`. Usa el proveedor/modelo de la tarea `chat`.

**Request:**
```json
{
  "messages": [
    { "role": "user", "content": "Acorta la intro a 5s" },
    { "role": "assistant", "content": "", "toolCalls": [{ "id": "t1", "name": "trimClip", "args": { "clipId": "abc", "durationSec": 5 } }] },
    { "role": "tool", "results": [{ "id": "t1", "name": "trimClip", "content": "{\"ok\":true,\"summary\":\"Ajustado a 5s\"}" }] }
  ],
  "tools": [{ "name": "trimClip", "description": "…", "input_schema": {} }],
  "projectState": { "totalSec": 90, "clipCount": 12, "clips": [] },
  "transcript": "…",
  "aiContext": "…",
  "selectedClipId": "abc"
}
```

**Eventos SSE:** `{"token":"…"}` (streaming de texto, proveedores Anthropic) · `{"done":true,"text":"…","toolCalls":[…]}` · `{"error":"…","code":"TOOLS_UNSUPPORTED"?}`. Con `TOOLS_UNSUPPORTED` el cliente cae a `/api/agent-plan`.

---

## POST `/api/agent-plan` — plan de un turno (fallback)

Devuelve `{ reply, actions: [{name, args}] }` en un solo turno con las tools embebidas en el prompt. Lo usan proveedores sin function calling. Request: `{ instruction, projectState, tools, transcript?, conversation?, aiContext? }`.

---

## POST `/api/director` — sugerencias proactivas

Analiza el proyecto y devuelve `{ suggestions: [{id, title, reason, severity, tool:{name,args}}] }` — una acción por sugerencia, que el cliente aplica con `runTimelineTool` si el usuario acepta. Request: `{ projectState, tools, transcript?, aiContext? }`.

---

## POST `/api/project-context` — memoria del proyecto

Deducir el contexto del proyecto (audiencia, tono, tema) a partir de transcripción/resumen. Request: `{ transcript?, projectSummary?, current? }` → `{ context }`.

---

## POST `/api/generar-bloques`

Genera capas gráficas (badges, títulos, CTA…) para superponer sobre un vídeo existente.

**Request:**
```json
{
  "transcripcion": "Texto del vídeo…",
  "duracionSeg": 90,
  "referencias": [
    { "url": "/user-assets/images/estilo.jpg", "type": "image", "name": "estilo.jpg", "prompt": "Look oscuro y elegante" }
  ]
}
```

Alternativa sin transcripción: `{ "brief": "3 tips de ventas con badges", "duracionSeg": 60 }`.

**Respuesta:**
```json
{
  "bloques": [
    { "type": "text", "track": 2, "startSec": 0, "durationSec": 4, "props": { "titulo": "…" } }
  ]
}
```

---

## POST `/api/generar-elemento`

Genera uno o más Element Packs para la biblioteca del usuario.

**Request:**
```json
{
  "brief": "Badge dorado PREMIUM con estrella",
  "count": 1,
  "referencias": [
    { "url": "/user-assets/images/ref.png", "type": "image", "name": "ref.png", "prompt": "Estilo del elemento" }
  ]
}
```

**Respuesta:**
```json
{ "elementos": [ { "id": "…", "name": "…", "clipType": "badge", "props": { } } ] }
```

---

## POST `/api/refinar-elemento`

Refina un Element Pack existente aplicando cambios descritos en lenguaje natural.

**Request:**
```json
{
  "brief": "Texto más grande, color lima #A8FF43, estilo neón más intenso",
  "elemento": {
    "id": "el-abc",
    "name": "Badge Hola",
    "clipType": "badge",
    "props": { "texto": "HOLA", "estilo": "solid" },
    "durationSec": 3
  },
  "referencias": []
}
```

**Respuesta:**
```json
{ "elemento": { "id": "el-abc", "name": "...", "clipType": "badge", "props": { ... }, "durationSec": 3 } }
```

Usa la tarea IA `elementos` (`resolveTaskModel("elementos")`).

---

## POST `/api/generar-proyecto`

Propuesta de edición completa desde una transcripción (intro, outro, captions, bloques gráficos).

**Request:**
```json
{
  "transcripcion": "Texto completo…",
  "segmentos": [{ "inicio": 0, "fin": 4, "texto": "…" }],
  "duracionSeg": 120,
  "plantilla": "leccion",
  "opciones": {
    "intro": true,
    "outro": true,
    "captions": "lowerthird",
    "bloques": true,
    "trimSilencios": false
  }
}
```

**Respuesta:** `{ "propuesta": { "resumen", "cambios", "clips", "duracionTotalSec" } }`

---

## POST `/api/montar-proyecto`

Montaje multi-asset: sube varios vídeos/imágenes/audios con prompt por archivo. Opcionalmente transcribe vídeos y añade gráficos.

**Request:**
```json
{
  "brief": "Píldora 90s sobre ventas B2B, estilo oscuro",
  "assets": [
    {
      "url": "http://localhost:3002/user-assets/videos/intro.mp4",
      "type": "video",
      "name": "intro.mp4",
      "prompt": "Intro 3 segundos con logo",
      "role": "timeline"
    },
    {
      "url": "http://localhost:3002/user-assets/images/moodboard.jpg",
      "type": "image",
      "name": "moodboard.jpg",
      "prompt": "Paleta morada y tipografía bold",
      "role": "referencia"
    }
  ],
  "opciones": {
    "captions": "lowerthird",
    "transcribir": true,
    "incluirGraficos": true
  }
}
```

- `role`: `"timeline"` (default) — entra al vídeo · `"referencia"` — solo estilo visual
- Al menos un asset debe ser `timeline`

**Respuesta:**
```json
{
  "propuesta": {
    "resumen": "…",
    "cambios": ["…"],
    "clips": [ { "type": "video", "track": 0, "startSec": 0, "durationSec": 90, "props": {} } ],
    "duracionTotalSec": 90,
    "referenciasAnalizadas": 1
  }
}
```

---

## POST `/api/transcribe`

Sube un vídeo, transcribe con Whisper y detecta silencios.

**Request:** `multipart/form-data`
```
field: video — File (mp4, mov, webm, etc.)
```

**Respuesta (200):**
```json
{
  "texto": "Hola, bienvenidos a esta lección...",
  "duracion": 45.2,
  "segmentos": [
    { "inicio": 0.5, "fin": 4.2, "texto": "Hola, bienvenidos" }
  ],
  "silencios": [{ "inicio": 4.2, "fin": 5.8 }],
  "recorte": { "inicio": 0, "fin": 43 },
  "serverVideoUrl": "http://localhost:3002/uploads/abc123"
}
```

El archivo queda en `server/uploads/` para ser usado en el render.

---

## POST `/api/generar`

Genera textos (título, subtítulo, cita) con Claude desde una transcripción.

**Request:**
```json
{
  "transcripcion": "Texto completo...",
  "plantilla": "leccion"
}
```

`plantilla`: `"leccion"` · `"pildora"` · `"testimonio"`

**Respuesta:**
```json
{
  "titulo": "3 claves para cerrar ventas",
  "subtitulo": "Tu Marca · Módulo 2",
  "conceptoClave": "Escucha antes de vender"
}
```

Modelo: `claude-sonnet-5`, `max_tokens: 300`.

---

## POST `/api/render`

Renderiza a MP4 (síncrono, sin progreso).

**Request:**
```json
{
  "compositionId": "DynamicSequence",
  "inputProps": { "clips": [...], "totalFrames": 510 },
  "width": 1920,
  "height": 1080
}
```

**Respuesta:**
```json
{
  "filename": "DynamicSequence_1719500000000.mp4",
  "downloadUrl": "http://localhost:3002/renders/DynamicSequence_1719500000000.mp4"
}
```

---

## POST `/api/render-stream` (SSE)

Renderiza con progreso en tiempo real vía Server-Sent Events.

**Request:** igual que `/api/render` (+ `width`, `height` opcionales).

**Eventos SSE:**
```
data: {"pct":10}
data: {"pct":45}
data: {"pct":100}
data: {"done":true,"downloadUrl":"http://localhost:3002/renders/...","filename":"..."}
```

El cliente debe usar `EventSource` o leer el stream manualmente con `fetch`.

---

## Proyectos

```
GET    /api/projects
GET    /api/projects/recovery     → autosave recuperable
GET    /api/projects/:id
POST   /api/projects              → { name, clips, customElements?, trackNames? }
POST   /api/projects/create       → crear carpeta de proyecto
POST   /api/projects/open-folder  → abrir proyecto existente
POST   /api/projects/autosave
DELETE /api/projects/:id
```

Los proyectos se guardan como carpetas en `{workspace}/projects/<nombre>/project.json`.

---

### Edición externa (MCP / terminal)

| Endpoint | Uso |
|----------|-----|
| `GET /api/ops/schema` | Operaciones disponibles (las tools de `timelineTools.ts`) con JSON Schema |
| `GET /api/projects/:id/state?sceneId=` | Formato, `revision`, escenas y clips de una escena en segundos |
| `POST /api/projects/:id/ops` | `{ ops: [{ name, args }], sceneId?, baseRevision?, dryRun? }` → `{ revision, changed, results, issues }`. Todo o nada: 422 con `failedOp` si una operación falla; 409 si `baseRevision` ya no es la actual |
| `GET /api/projects/:id/lint?sceneId=` | `{ errors, warnings, scenes: [{ sceneId, issues }] }` |
| `POST /api/projects/:id/stills` | `{ seconds? \| frames? \| clipIds? \| count?, sceneId?, maxDim? }` → hasta 12 `frames: [{ frame, sec, image }]` (data URL JPEG) |
| `GET /api/projects/:id/events` | SSE: `{ revision }` al conectar y cada vez que `project.json` cambia en disco |

`revision` es una huella del `project.json` en disco. `GET /api/projects/:id` la incluye y `POST /api/projects` la devuelve; si el guardado envía un `baseRevision` distinto del actual responde **409** (`code: "REVISION_CONFLICT"`) salvo `force: true`. El guardado rechaza con 400 clips estructuralmente rotos (sin `id`, `type`, tiempos o `props`).

## Templates API

```
GET    /api/templates              → UserTemplate[]
POST   /api/templates              → { name, clips }
PUT    /api/templates/:id          → { name?, clips? }
DELETE /api/templates/:id
```

---

## Assets API

```
POST   /api/assets/upload?type=video|image|audio   → sube a ~/AIEditor/assets/{type}/
POST   /api/assets/import-url { url, type?, projectId? } → descarga de un enlace (directo o yt-dlp) → { name, url, size, source }
GET    /api/assets?type=video|image|audio           → [{ name, size, url, updatedAt }]
DELETE /api/assets/:type/:filename
GET    /api/assets/thumbnail/video/:filename        → JPEG 160×90 (ffmpeg)
GET    /api/assets/thumbnail/image/:filename        → JPEG 160×90 (sharp/ffmpeg)
GET    /api/assets/waveform/:filename               → Float32Array como JSON
```

---

## POST `/api/minimax/text2video` (SSE)

Genera un vídeo desde texto usando MiniMax M3 **Hailuo 2.3** (`api.minimax.io/v1/video_generation`).

**Request:**
```json
{
  "prompt": "A professor explaining sales techniques in a studio setting",
  "durationSeconds": 6,
  "aspectRatio": "16:9"
}
```

**Eventos SSE:**
```
data: {"status":"generating","pct":20}
data: {"status":"downloading","pct":80}
data: {"status":"done","pct":100,"assetUrl":"/user-assets/videos/minimax_xxx.mp4"}
data: {"status":"error","error":"..."}
```

El vídeo descargado se guarda en `~/AIEditor/assets/videos/`.

---

## POST `/api/minimax/img2video` (SSE)

Anima una imagen usando MiniMax M3.

**Request:**
```json
{
  "imageUrl": "http://localhost:3002/user-assets/images/foto.jpg",
  "prompt": "The person starts talking, subtle background motion",
  "durationSeconds": 4
}
```

**Eventos SSE:** iguales que `text2video`.

---

## POST `/api/higgsfield/text2image` (SSE)

Genera una imagen desde texto con Higgsfield.

**Request:**
```json
{
  "prompt": "Dark premium brand moodboard, purple and neon green accents",
  "aspectRatio": "16:9"
}
```

**Eventos SSE:**
```
data: {"status":"generating","pct":30}
data: {"done":true,"assetUrl":"/user-assets/images/higgsfield_xxx.jpg","type":"image"}
data: {"error":"..."}
```

Requiere `HIGGSFIELD_CREDENTIALS` o `higgsfieldCredentials` en Ajustes (`KEY_ID:KEY_SECRET`).

---

## POST `/api/higgsfield/img2video` (SSE)

Anima una imagen existente con Higgsfield.

**Request:**
```json
{
  "imageUrl": "http://localhost:3002/user-assets/images/foto.jpg",
  "prompt": "Subtle cinematic motion, soft parallax"
}
```

**Eventos SSE:** igual que text2image; `type: "video"` en el evento `done`.

---

## HeyGen — `/api/heygen/*`

Avatares que hablan. `GET /api/heygen/avatars`, `/voices` y `/account` devuelven JSON;
`POST /api/heygen/avatar` y `/resume` son SSE. Cuerpos, eventos y errores en [`heygen.md`](heygen.md).

Requiere `HEYGEN_API_KEY` o `heygenKey` en Ajustes.

---

## Archivos estáticos

| Ruta | Directorio |
|------|-----------|
| `/renders/*` | renders del proyecto activo o workspace |
| `/user-assets/{videos,images,audio}/*` | assets globales (legacy) |
| `/project-assets/:projectId/:type/:file` | assets del proyecto abierto |
| `/uploads/*` | `server/uploads/` (temporal transcripción) |

---

## Bundle cache

El servidor pre-compila las composiciones Remotion al arrancar:

```typescript
// Al arrancar, sin await (background)
getBundle().catch(() => {})
```

El primer render espera a que el bundle esté listo (~30s). Los siguientes son inmediatos.

---

## Convenciones

- **ESM puro**: `server/index.ts` usa `import`, nunca `require()`.
- **Imports internos**: extensión `.js` (`import { X } from "./userDataService.js"`).
- **CORS** permitido: `localhost:3000` y `localhost:3001`.
