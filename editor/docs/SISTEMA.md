# AIEditor — Documentación completa del sistema

> **Entrega IA V3 (2026-09-08):** consulta [estado y límites verificados](IA_V3_ESTADO.md)
> para los nuevos borradores, contratos de clips, proveedores y campos HTML editables.
> Esa referencia actualiza las descripciones históricas de IA de este documento.

> **Handoff para otro LLM o desarrollador nuevo:** lee este archivo primero, luego `AGENTS.md` (convenciones de código). El resto de `docs/` profundiza por área.

---

## Índice

1. [Qué es y para qué sirve](#1-qué-es-y-para-qué-sirve)
2. [Arquitectura general](#2-arquitectura-general)
3. [Estructura del repositorio](#3-estructura-del-repositorio)
4. [Datos del usuario (local-first)](#4-datos-del-usuario-local-first)
5. [Stack y versiones](#5-stack-y-versiones)
6. [Arranque, puertos y scripts](#6-arranque-puertos-y-scripts)
7. [Configuración y variables de entorno](#7-configuración-y-variables-de-entorno)
8. [Integraciones externas](#8-integraciones-externas)
9. [Sistema de IA](#9-sistema-de-ia)
10. [API del servidor (referencia completa)](#10-api-del-servidor-referencia-completa)
11. [Modelo de datos](#11-modelo-de-datos)
12. [Composición Remotion y render](#12-composición-remotion-y-render)
13. [Editor frontend](#13-editor-frontend)
14. [Registry y Element Packs](#14-registry-y-element-packs)
15. [Sistema de previews](#15-sistema-de-previews)
16. [Flujos de usuario principales](#16-flujos-de-usuario-principales)
17. [Tests y calidad](#17-tests-y-calidad)
18. [Convenciones críticas para contribuir](#18-convenciones-críticas-para-contribuir)
19. [Mapa de archivos por responsabilidad](#19-mapa-de-archivos-por-responsabilidad)
20. [Problemas conocidos y troubleshooting](#20-problemas-conocidos-y-troubleshooting)
21. [Documentación relacionada](#21-documentación-relacionada)

---

## 1. Qué es y para qué sirve

**AIEditor** es un editor de vídeo estilo CapCut, **local-first**, para producir vídeos con IA en local. Combina:

- Timeline multipista con canvas interactivo (resize, rotación, snap)
- Composiciones Remotion renderizadas server-side a MP4
- IA integrada: transcripción local, generación de textos/gráficos/montajes, media generativa
- Biblioteca de elementos reutilizables (Element Packs)
- Plantillas, assets permanentes y proyectos fuera del repositorio git

**Principio rector:** el código vive en git; los datos del usuario **nunca** se commitean. `git pull` no borra proyectos ni keys.

---

## 2. Arquitectura general

```
┌─────────────────────────────────────────────────────────────────┐
│  Browser — http://localhost:3000                                │
│  React 19 + Vite (src/editor/)                                  │
│  EditorApp · IAPanel · Timeline · Player · CanvasOverlay        │
└───────────────────────────┬─────────────────────────────────────┘
                            │ proxy /api → :3002
┌───────────────────────────▼─────────────────────────────────────┐
│  Express 5 — http://localhost:3002 (server/index.ts)            │
│  ├─ Config / proyectos / assets / templates / elements          │
│  ├─ Whisper local (transcribeService)                           │
│  ├─ aiProvider → Claude | OpenAI | MiniMax (texto + visión)     │
│  ├─ minimaxService / higgsfieldService (media generativa)         │
│  ├─ visionService (referencias visuales)                        │
│  └─ @remotion/renderer (render-stream SSE)                      │
└───────────────────────────┬─────────────────────────────────────┘
                            │ lee/escribe
┌───────────────────────────▼─────────────────────────────────────┐
│  ~/AIEditor/ (o USER_DATA_DIR / launcher workspace)        │
│  config.json · projects/ · assets/ · renders/ · elements/       │
└─────────────────────────────────────────────────────────────────┘
```

**FPS fijo:** 30 en todo el sistema.  
**Duración mínima de clip:** 30 frames (1 segundo).

---

## 3. Estructura del repositorio

```
Remotion/
├── src/
│   ├── compositions/
│   │   └── DynamicSequence.tsx      # Composición principal — Clip, ClipType, TransformLayer
│   ├── components/
│   │   ├── brand/                   # BrandIntro, BrandOutro, Watermark, colors.ts
│   │   ├── motion/                  # ~30 componentes de clip (Badge, CTA, FreeBlock…)
│   │   └── transitions/             # Fade, Glitch, Slide, Zoom
│   ├── editor/
│   │   ├── EditorApp.tsx            # Componente raíz del editor (~2600+ líneas)
│   │   ├── ClipPreview.tsx          # Preview estático (Thumbnail) + animación (Player)
│   │   ├── components/
│   │   │   ├── IAPanel.tsx          # Panel IA — 3 tabs
│   │   │   ├── MontajePanel.tsx     # Tab Montar proyecto
│   │   │   ├── UnifiedElementEditor.tsx  # Inspector unificado
│   │   │   ├── ia/                  # ChatAgentPanel, AnadirBloquePanel, GenerarMediaPanel…
│   │   │   └── modals/              # SettingsPanel, ElementEditorModal, FirstRunWizard…
│   │   ├── utils/
│   │   │   ├── iaPreviewClip.ts     # Normalización de clips para preview embebido
│   │   │   └── proposedBlocks.ts    # Bloques IA → clips de timeline
│   │   └── editor.css
│   ├── registry/                    # clipMeta, styleFields, transforms, aiPrompts
│   └── elements/systemCatalog.ts    # Element Packs del sistema
├── server/
│   ├── index.ts                     # Todos los endpoints Express
│   ├── userDataService.ts           # Tipos de config, readConfig/writeConfig
│   ├── workspaceService.ts          # Workspace, proyectos, rutas de assets activos
│   ├── aiModels.ts                  # Catálogo de modelos, resolveTaskModel
│   ├── aiProvider.ts                # generateText, analyzeImageWithVision
│   ├── aiGenerateService.ts         # generar-bloques, elemento, refinar, proyecto
│   ├── aiErrors.ts / aiMock.ts      # Errores amigables + mock E2E
│   ├── montarProyectoService.ts     # Montaje multi-asset
│   ├── visionService.ts             # Análisis de referencias visuales
│   ├── transcribeService.ts         # Whisper local
│   ├── minimaxService.ts            # text2video, img2video
│   ├── higgsfieldService.ts         # text2image, img2video
│   ├── heygenService.ts             # avatares que hablan (HeyGen v3)
│   ├── avatarResync.ts              # reajuste de pantalla al ritmo de un avatar
│   ├── elementPackService.ts        # CRUD Element Packs en disco
│   └── ffmpegUtils.ts               # Thumbnails, duración, frames
├── docs/                            # Documentación por área (+ este archivo)
├── scripts/                         # Tests E2E, export-schema, probe-minimax
├── schema/clip-types.json           # Schema exportado de tipos de clip
├── AGENTS.md                        # Guía rápida para agentes IA (código)
└── package.json
```

---

## 4. Datos del usuario (local-first)

### Workspace global (`~/AIEditor/` por defecto)

```
~/AIEditor/
├── config.json           # API keys, brand, preferences (incl. aiModels)
├── projects/             # Índice de proyectos (legacy) + carpetas por proyecto
├── templates/            # Plantillas .json del usuario
├── elements/             # Element Packs guardados por el usuario
├── models/               # Modelos Whisper descargados (whisper-cpp)
├── assets/
│   ├── videos/
│   ├── images/
│   └── audio/
└── renders/              # MP4 exportados (sin proyecto abierto)
```

### Proyecto abierto (carpeta dedicada)

Cuando el usuario abre/crea un proyecto, los assets y renders van **dentro del proyecto**:

```
~/AIEditor/projects/mi-proyecto/
├── project.json          # clips, customElements, trackNames, renderPresetId
├── .autosave.json        # Recuperación de sesión
└── assets/{videos,images,audio}/
└── renders/
```

**Launcher:** `~/.aieditor/launcher.json` guarda `workspaceDir` si el usuario elige otra carpeta en el wizard.

**Prioridad de ruta workspace:**
1. `USER_DATA_DIR` en `.env`
2. `launcher.json` → `workspaceDir`
3. `~/AIEditor` (con migración automática si ya existía data legacy)

### config.json — esquema

```typescript
type UserConfig = {
  anthropicKey?: string;
  openaiKey?: string;
  minimaxKey?: string;
  higgsfieldCredentials?: string;  // formato KEY_ID:KEY_SECRET
  brand?: {
    primary, secondary, accent, teal, charcoal, beige, cream, white
  };
  preferences?: {
    fps?: number;
    defaultResolution?: string;
    autoSave?: boolean;
    autoSaveIntervalMs?: number;
    aiTextProvider?: "claude" | "openai" | "minimax";  // legacy, usar aiModels
    aiModels?: {
      textProvider?: "claude" | "openai" | "minimax";
      mediaProvider?: "minimax" | "higgsfield";
      taskProviders?: Partial<Record<AiTaskId, AiTextProvider>>;
      taskModels?: Partial<Record<AiTaskId, string>>;
      claudeText, claudeVision, openaiText, openaiVision;
      minimaxText, minimaxVision;
      whisper?: "tiny" | "base" | "small" | "medium";
      minimaxText2Video, minimaxImg2Video;
      higgsfieldText2Image, higgsfieldImg2Video;
    };
  };
};
```

**AiTaskId:** `"montaje" | "graficos" | "elementos" | "textos" | "vision"`

Las keys en `.env` tienen **prioridad** sobre `config.json`. La UI nunca devuelve keys completas (solo máscaras `••••last4`).

---

## 5. Stack y versiones

| Capa | Tecnología | Notas |
|------|-----------|-------|
| Vídeo | Remotion 4.0.484 | DynamicSequence, Player, Thumbnail, render |
| Frontend | React 19 + Vite 5 + TS 5.9 | Sin framework UI — CSS variables |
| Servidor | Express 5 + tsx | ESM puro, imports con `.js` |
| Transcripción | whisper-cpp-node | Local, modelo `small` por defecto (~465 MB) |
| Texto JSON | Claude / OpenAI / MiniMax M3 | Por tarea configurable |
| Visión | Mismo proveedor que tarea `vision` | Referencias de estilo |
| Vídeo IA | MiniMax Hailuo 2.3 | api.minimax.io |
| Imagen/vídeo IA | Higgsfield Flux / DoP | `@higgsfield/client` |
| Media utils | ffmpeg (PATH) | Thumbnails, waveforms |
| Validación | Zod 4 | Parsers de respuestas IA |

---

## 6. Arranque, puertos y scripts

| Puerto | Servicio |
|--------|----------|
| 3000 | Editor UI (Vite) — proxy `/api` → 3002 |
| 3002 | Servidor Express (IA + render + assets) |
| 3001 | Remotion Studio (opcional) |

```bash
npm run dev              # Editor + servidor (predev mata puertos 3000/3002)
npm run ia               # Solo servidor
npm run studio           # Remotion Studio
npm run build:editor     # Build producción del editor
npm run build            # Remotion bundle
npm run lint             # eslint src && tsc
npm run test:e2e         # API tests (AI_MOCK=1)
npm run test:e2e:minimax # Routing MiniMax M3 mock
npm run test:e2e:minimax:live  # API real MiniMax
npm run test:e2e:ui      # Playwright
npm run schema:export    # Exporta schema/clip-types.json
```

---

## 7. Configuración y variables de entorno

Ver `.env.example`. Resumen:

| Variable | Uso |
|----------|-----|
| `ANTHROPIC_API_KEY` | Claude texto + visión |
| `OPENAI_API_KEY` | OpenAI alternativo |
| `MINIMAX_API_KEY` | MiniMax texto, visión y vídeo |
| `HIGGSFIELD_CREDENTIALS` | `KEY_ID:KEY_SECRET` |
| `HEYGEN_API_KEY` | API key de HeyGen (avatares) |
| `USER_DATA_DIR` | Carpeta workspace alternativa |
| `AI_TEXT_PROVIDER` | `claude` \| `openai` \| `minimax` |
| `AI_MEDIA_PROVIDER` | `minimax` \| `higgsfield` |
| `CLAUDE_TEXT_MODEL` / `CLAUDE_VISION_MODEL` | Override modelo |
| `OPENAI_TEXT_MODEL` / `OPENAI_VISION_MODEL` | Override modelo |
| `MINIMAX_TEXT_MODEL` / `MINIMAX_VISION_MODEL` | Override modelo M3 |
| `MINIMAX_MODEL` / `MINIMAX_IMG2VID_MODEL` | Modelos Hailuo vídeo |
| `WHISPER_MODEL` | `tiny` \| `base` \| `small` \| `medium` |
| `MINIMAX_API_BASE` | Default `https://api.minimax.io` |
| `AI_MOCK=1` | Respuestas JSON fijas (tests, sin API) |
| `GITHUB_REPO` / `GITHUB_TOKEN` | Update check en repos privados |

**UI de ajustes:** `SettingsPanel.tsx` — pestañas General, IA (keys + modelo por función), Brand Kit, Almacenamiento, Actualización.

---

## 8. Integraciones externas

### 8.1 Anthropic Claude

- **SDK:** `@anthropic-ai/sdk`
- **Uso:** texto JSON (montaje, gráficos, elementos, textos), visión (referencias)
- **Modelos:** `claude-sonnet-5` (default), `claude-opus-4-8`, `claude-haiku-4-5`
- **Key:** `ANTHROPIC_API_KEY` o Ajustes
- **Errores:** 401 → mensaje amigable en `server/aiErrors.ts` + `formatAiError.ts` (UI)

### 8.2 OpenAI

- **Uso:** alternativa a Claude para texto y visión
- **API:** REST chat completions + vision
- **Modelos:** `gpt-4.1`, `gpt-4.1-mini`, `gpt-4o`, `o4-mini`
- **Key:** `OPENAI_API_KEY`

### 8.2.1 Codex local

Proveedor `codex`: ejecuta `codex exec` con la sesión ChatGPT del equipo para texto/JSON
y planes del chat. Configuración, límites y diagnóstico: **[docs/codex.md](codex.md)**.
No hace fallback automático a APIs de pago; las referencias visuales necesitan otro proveedor.

### 8.3 MiniMax M3

- **Texto/visión:** `POST {MINIMAX_API_BASE}/v1/chat/completions` con `response_format: json_object`
- **Vídeo:** `POST /v1/video_generation` + polling (Hailuo 2.3)
- **Modelos texto:** `MiniMax-M3` (default), M2.7, M2.5
- **Modelos vídeo:** `MiniMax-Hailuo-2.3`, Fast, 02, T2V-01, I2V-01
- **Importante:** Subscription Key ≠ API Key pay-as-you-go para vídeo. Ver `docs/minimax.md`
- **Parsing:** MiniMax M3 puede envolver JSON en `` — `stripLlmThinking()` en `aiPrompts.ts`

### 8.4 Higgsfield

- **SDK:** `@higgsfield/client/v2`
- **Credenciales:** `KEY_ID:KEY_SECRET` desde cloud.higgsfield.ai
- **Texto→imagen:** Flux Pro Kontext (Max / estándar)
- **Imagen→vídeo:** DoP Turbo / Standard
- **Servicio:** `server/higgsfieldService.ts`

### 8.5 Whisper local

- **Paquete:** `whisper-cpp-node`
- **Sin API key** — descarga modelo a `~/AIEditor/models/`
- **Servicio:** `server/transcribeService.ts`
- **Requiere:** ffmpeg en PATH
- **Salida:** texto, segmentos, silencios, recorte sugerido, `serverVideoUrl`

### 8.6 ffmpeg

- Thumbnails de vídeo (frame 0)
- Waveforms de audio
- Extracción de frame para visión en referencias de vídeo
- Probe de duración (`ffmpegUtils.ts`)

### 8.7 Remotion render

- Bundle pre-compilado al arrancar servidor (`getBundle()` en background)
- Primer render ~30s; siguientes inmediatos
- `POST /api/render` síncrono o `/api/render-stream` SSE con `{ pct }` y `{ done, downloadUrl }`
- Output: `~/AIEditor/renders/` o `{proyecto}/renders/`

---

## 9. Sistema de IA

### 9.1 Tareas y routing

Cada capacidad usa un **proveedor y modelo** resueltos por `resolveTaskModel(task)` en `server/aiModels.ts`:

| Tarea (`AiTaskId`) | UI | Endpoint(s) | Servicio |
|--------------------|-----|-------------|----------|
| `montaje` | IA → Montar proyecto | `POST /api/montar-proyecto` | `montarProyectoService.ts` |
| `graficos` | IA → Añadir a la escena | `POST /api/generar-bloques` | `aiGenerateService.generateTimelineBlocks` |
| `elementos` | IA → Elementos | `POST /api/generar-elemento`, `POST /api/refinar-elemento` | `aiGenerateService` |
| `textos` | Inspector vídeo | `POST /api/generar` | `index.ts` + `generateText` |
| `vision` | Referencias en todos los tabs | (interno) | `visionService.ts` |

**Override por tarea:** `preferences.aiModels.taskProviders[task]` y `taskModels[task]`. Si vacío → `textProvider` + modelo default del proveedor.

**Catálogo UI:** `GET /api/ai/models` → `{ catalog, active, tasks, labels }`

### 9.2 Componentes frontend IA

```
src/editor/components/ia/
├── iaCapabilities.ts      # Mapa de capacidades (usuario)
├── iaTasks.ts             # IA_TEXT_TASKS, IA_MEDIA_MODES
├── IaCapabilityOverview.tsx
├── IaProviderPicker.tsx / IaStyledSelect.tsx / IaTaskModelRow.tsx
├── IaTaskBanner.tsx       # Aviso si falta key para la tarea
├── useIaTextStatus.ts     # Hook estado keys por tarea
├── formatAiError.ts       # Errores amigables en UI
├── ReferenciasUpload.tsx  # Subida referencias visuales compartida
├── uploadAsset.ts         # Helper → POST /api/assets/upload
├── readSse.ts             # Parser SSE para media generativa
├── ChatAgentPanel.tsx     # Chat — agente que edita el timeline
├── MontajePanel.tsx       # Montar proyecto
├── AnadirBloquePanel.tsx  # Añadir a la escena
├── ElementRefineWithIa.tsx  # Refinar elemento con IA
├── GenerarMediaPanel.tsx  # MiniMax + Higgsfield
└── AvatarPanel.tsx        # Avatar que habla (HeyGen)
```

### 9.3 Prompts y parsing

- **Archivo central:** `src/registry/aiPrompts.ts`
- Funciones: `buildGenerarBloquesPrompt`, `buildGenerarElementoPrompt`, `buildRefinarElementoPrompt`, `buildMontarProyectoPrompt`, etc.
- **Parser:** `parseLlmJson()` — tolera markdown fences, thinking tags, JSON parcial
- **Retry:** `generateAndParseJson()` en `aiGenerateService.ts` reintenta una vez si el JSON falla

### 9.4 Referencias visuales

Flujo (`visionService.ts`):

1. Cliente sube imagen/vídeo → `/api/assets/upload`
2. Envía URL en `referencias[]` con `prompt` descriptivo
3. Servidor extrae frame (si vídeo), llama `analyzeImageWithVision` con tarea `vision`
4. Resultado → `estiloVisual` inyectado en prompt del LLM de texto

**Roles en montaje:** `role: "timeline"` (entra al vídeo) vs `role: "referencia"` (solo estilo).

### 9.5 Refinar elemento (`POST /api/refinar-elemento`)

Iterar sobre un Element Pack existente sin regenerar desde cero.

**Request:**
```json
{
  "brief": "Texto más grande, color de acento, estilo neón",
  "elemento": {
    "clipType": "badge",
    "name": "Mi badge",
    "props": { "texto": "HOLA" },
    "durationSec": 3
  },
  "referencias": []
}
```

**Response:** `{ "elemento": ElementPack }`

**UI:** `ElementRefineWithIa.tsx` en `ElementosPanel` (post-generación) y `ElementEditorModal` (biblioteca).

### 9.6 Mock para tests

`AI_MOCK=1` → `server/aiMock.ts` devuelve JSON fijo según keywords del prompt. No llama APIs externas.

---

## 10. API del servidor (referencia completa)

Base: `http://localhost:3002`. El editor proxea `/api/*` desde `:3000`.

### Estado y config

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/status` | firstRun, keys configuradas, whisper, ffmpeg, bundle, storage, aiMock |
| GET | `/api/config` | Config con máscaras de keys |
| POST | `/api/config` | Actualizar keys, brand, preferences |
| GET | `/api/ai/models` | Catálogo + modelos activos + tasks |
| GET | `/api/version` | Versión del editor |
| GET | `/api/update-check` | Comprueba actualizaciones GitHub |

### Proyectos

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/projects` | Lista proyectos |
| GET | `/api/projects/recovery` | Autosave recuperable |
| GET | `/api/projects/:id` | Proyecto por id |
| POST | `/api/projects` | Guardar proyecto |
| POST | `/api/projects/create` | Crear carpeta de proyecto |
| POST | `/api/projects/open-folder` | Abrir proyecto existente |
| POST | `/api/projects/autosave` | Autosave silencioso |
| DELETE | `/api/projects/:id` | Eliminar |

### Plantillas

| Método | Ruta |
|--------|------|
| GET/POST | `/api/templates` |
| PUT/DELETE | `/api/templates/:id` |

### Assets

| Método | Ruta |
|--------|------|
| POST | `/api/assets/upload?type=video\|image\|audio` |
| GET | `/api/assets?type=...` |
| DELETE | `/api/assets/:type/:filename` |
| GET | `/api/assets/waveform/:filename` |
| GET | `/api/assets/thumbnail/video/:filename` |
| GET | `/api/assets/thumbnail/image/:filename` |

### Element Packs

| Método | Ruta |
|--------|------|
| GET | `/api/elements/schema` |
| GET | `/api/elements` → `{ system, user }` |
| POST | `/api/elements` |
| POST | `/api/elements/import` |
| DELETE | `/api/elements/:id` |

### IA — texto

| Método | Ruta | Tarea |
|--------|------|-------|
| POST | `/api/transcribe` | whisper (multipart video) |
| POST | `/api/generar` | textos |
| POST | `/api/generar-bloques` | graficos |
| POST | `/api/generar-elemento` | elementos |
| POST | `/api/refinar-elemento` | elementos |
| POST | `/api/generar-proyecto` | montaje (desde transcripción) |
| POST | `/api/montar-proyecto` | montaje (multi-asset) |

### IA — media (SSE)

| Método | Ruta |
|--------|------|
| POST | `/api/minimax/text2video` |
| POST | `/api/minimax/img2video` |
| POST | `/api/higgsfield/text2image` |
| POST | `/api/higgsfield/img2video` |
| GET | `/api/heygen/avatars` · `/api/heygen/voices` · `/api/heygen/account` |
| POST | `/api/heygen/avatar` · `/api/heygen/resume` (SSE) |

Eventos SSE típicos: `{ status, pct }` → `{ done, assetUrl }` o `{ error }`.

### Render

| Método | Ruta |
|--------|------|
| POST | `/api/render` |
| POST | `/api/render-stream` |
| POST | `/api/render/clear-bundle-cache` |
| GET | `/api/renders` |

### Estáticos

| Ruta | Origen |
|------|--------|
| `/renders/*` | renders activos (workspace o proyecto) |
| `/user-assets/{videos,images,audio}/*` | assets globales |
| `/project-assets/:projectId/:type/:file` | assets del proyecto abierto |
| `/uploads/*` | temp transcripción |

Detalle request/response: `docs/servidor-ia.md`.

---

## 11. Modelo de datos

### Clip

```typescript
type Clip = {
  id: string;
  type: ClipType;
  track: number;              // 0=vídeo, 1=marca, 2+=gráficos
  startFrame: number;
  durationFrames: number;
  props: Record<string, unknown>;
  locked?: boolean;
  zIndex?: number;
  transform?: ClipTransform;  // solo si definido explícitamente
};

type ClipTransform = {
  x: number;   // % centro horizontal 0–100
  y: number;   // % centro vertical
  w: number;   // % ancho canvas
  h: number;   // % alto canvas
  rotation: number;
  opacity: number;  // 0–1
  lockAspect: boolean;
};
```

**Coordenadas:** center-based — `left: x%`, `top: y%`, `transform: translate(-50%,-50%) rotate(r deg)`.

### ClipType (completo)

```
video, intro, outro, text, lowerthird, overlay, watermark, countup, typewriter,
transition, audio, imageoverlay, colorbg, custom, textbox, shape, sticker,
statbar, cta, countdown, quote, bulletlist, steps, badge, compare, pricing,
iconrow, profile, barchart, alert, milestones, modulecard, freeblock
```

Metadata por tipo: `src/registry/clipMeta.ts` (`CLIP_META`).

**TRANSFORM_TYPES** (posición libre): text, lowerthird, overlay, imageoverlay, colorbg, watermark, countup, typewriter, + la mayoría de motion blocks con transform en registry.

### ElementPack

```typescript
type ElementPack = {
  version: 1;
  id: string;
  name: string;
  icon: string;
  clipType: ClipType;
  props: Record<string, unknown>;
  transform?: ClipTransform;
  durationSec: number;
  source: "system" | "user";
  tags?: string[];
  description?: string;
  hiddenFields?: string[];
  fieldOverrides?: FieldDef[];
  css?: string;           // freeblock → props.css
  createdAt?: number;
};
```

### Mutación de clips en el editor

- **`applyClips(newClips, pushHistory)`** — único punto de entrada con undo/redo
- **`commitDrag()`** — finaliza drag al historial
- **`updateTransform(id, patch)`** — actualiza solo transform

**No mezclar** localStorage y servidor: servidor es fuente de verdad; localStorage solo caché de arranque.

---

## 12. Composición Remotion y render

**Archivo:** `src/compositions/DynamicSequence.tsx`

- Recibe `{ clips, totalFrames }`
- Ordena por track + zIndex
- Clips **sin** `transform` → full canvas
- Clips **con** `transform` explícito → `TransformLayer` (absolute positioning)
- URLs directas (blob://, http://) — no `staticFile()`
- Vídeo export: `props.serverSrc` (no blob)

**Player:** siempre `acknowledgeRemotionLicense`.

**Render request:**
```json
{
  "compositionId": "DynamicSequence",
  "inputProps": { "clips": [...], "totalFrames": 900 },
  "width": 1920,
  "height": 1080
}
```

---

## 13. Editor frontend

### EditorApp.tsx — responsabilidades

- Estado global: `clips`, selección, historial undo/redo, proyecto activo
- Timeline: drag, resize, split, zoom (Ctrl+scroll), multi-select
- Player + `CanvasOverlay` (handles resize/rotación)
- Paneles: LeftPanel (assets, plantillas, IA, elementos), Inspector, export
- Auto-save cada 30s → `POST /api/projects/autosave`
- Integración transcripción → generar textos

### Panel IA (IAPanel) — 4 tabs

| Tab | Componente | Endpoint principal |
|-----|------------|-------------------|
| 💬 Chat | ChatAgentPanel | `/api/agent-plan` · `/api/agent-step` |
| 🎬 Montar proyecto | MontajePanel | `/api/montar-proyecto` |
| ✨ Añadir a la escena | AnadirBloquePanel | `/api/generar-bloques` |
| 🌊 Media IA | GenerarMediaPanel | minimax/higgsfield SSE |

### Modales clave

| Modal | Archivo | Uso |
|-------|---------|-----|
| Ajustes | SettingsPanel.tsx | Keys, modelos IA, brand |
| Editor elemento | ElementEditorModal.tsx | Editar Element Pack + refine IA |
| Diseño clip | ClipDesignModal.tsx | FreeBlock / custom design |
| First run | FirstRunWizard.tsx | Workspace + keys iniciales |

---

## 14. Registry y Element Packs

```
src/registry/
├── clipMeta.ts       # CLIP_META — label, icon, defaultProps, fields, defaultDuration
├── styleFields.ts    # Campos de estilo compartidos
├── transforms.ts     # TRANSFORM_TYPES, DEFAULT_TRANSFORMS
├── chipOptions.ts    # Opciones enum para inspector
├── aiPrompts.ts      # Prompts LLM + parseLlmJson + stripLlmThinking
├── elementPack.ts    # Tipos ElementPack, normalizeElementPack
└── index.ts          # API pública del registry
```

- **Packs sistema:** `src/elements/systemCatalog.ts`
- **Guía para LLM externo:** `docs/llm-elements.md`, `schema/clip-types.json`
- **AI_BLOCK_TYPES:** tipos que la IA puede proponer en timeline (`registry/index.ts`)

---

## 15. Sistema de previews

**Problema histórico:** Player en frame 0 mostraba opacidad 0; canvas 300×170 rompía `freeblock` (cqw).

**Solución actual** (`src/editor/ClipPreview.tsx` + `iaPreviewClip.ts`):

1. **Thumbnail** de Remotion en `getPreviewFrame()` (~35% duración) — carga estática rápida
2. Botón **▶ Animar** → `Player` en loop
3. Resolución interna **960×540** con fondo `colorbg` teal `#17363C`
4. Transforms centrados por tipo (`TYPE_PREVIEW_TRANSFORMS`)
5. `freeblock` recibe `scopeId = clip.id`

**Variantes:**
- `default` — preview simple un clip
- `ia-panel` — panel IA (Elementos, Gráficos)
- `editor` — modales ElementEditorModal, ClipDesignModal

---

## 16. Flujos de usuario principales

### A. Vídeo con ponente (flujo clásico)

```
Subir vídeo → Transcribir (Whisper) → Generar textos (Claude/MiniMax)
→ Ajustar clips en timeline → Exportar MP4
```

### B. Gráficos sobre vídeo existente

```
IA → Añadir a la escena → brief + referencias opcionales → generar-bloques
→ preview → Aplicar al timeline (track ≥ 2)
```

### C. Elemento reutilizable

```
IA → Elementos → tipo + texto + estilo + notas → generar-elemento
→ preview → Guardar biblioteca | + Timeline
→ Editar (✎) → Refinar con IA → Guardar
```

### D. Montaje desde cero

```
IA → Montar proyecto → brief + assets (timeline + referencias) → montar-proyecto
→ revisar propuesta → Aplicar (reemplazar o fusionar timeline)
```

### E. Media generativa

```
IA → Media IA → elegir proveedor/modo → SSE hasta assetUrl
→ + Añadir a timeline en playhead
```

---

## 17. Tests y calidad

| Script | Qué prueba |
|--------|-----------|
| `npm run test:e2e` | API con servidor + `AI_MOCK=1` |
| `npm run test:e2e:minimax` | Routing MiniMax M3 (mock) |
| `npm run test:e2e:minimax:live` | API real (`E2E_LIVE_MINIMAX=1`) |
| `npm run test:e2e:ui` | Playwright — editor básico |
| `npm run lint` | ESLint + `tsc` |

**Archivos:** `scripts/e2e-api.test.ts`, `scripts/e2e-minimax-m3.test.ts`, `e2e/editor.spec.ts`

**Probe manual MiniMax:** `npm run minimax:probe`

---

## 18. Convenciones críticas para contribuir

1. **ESM puro** en server — `import`, nunca `require()`
2. **Imports server** con extensión `.js`
3. **FPS = 30**, duración mínima clip = 30 frames
4. **`applyClips`** para mutar timeline
5. **`TransformLayer`** solo si `clip.transform` está definido explícitamente
6. **No commitear** `~/AIEditor/`, `.env`, `dist-editor/` builds locales
7. **Keys:** `.env` > `config.json` > error amigable en UI
8. **MiniMax M3:** limpiar thinking tags antes de parsear JSON
9. **Previews embebidos:** usar `ClipLivePreview` con variant correcto, no Player crudo a 300px

---

## 19. Mapa de archivos por responsabilidad

| Si cambias… | Archivos principales |
|-------------|---------------------|
| Nuevo tipo de clip | `DynamicSequence.tsx`, `clipMeta.ts`, componente en `motion/`, `aiPrompts.ts` |
| Inspector campo | `clipMeta.ts` fields, `Inspector.tsx` |
| Endpoint API | `server/index.ts` + servicio dedicado |
| Modelo IA por tarea | `aiModels.ts`, `SettingsPanel.tsx`, `iaTasks.ts` |
| Panel IA UX | `src/editor/components/ia/*` |
| Preview | `ClipPreview.tsx`, `iaPreviewClip.ts` |
| Prompt LLM | `aiPrompts.ts` |
| Persistencia usuario | `workspaceService.ts`, `userDataService.ts` |
| Render | `server/index.ts` render handlers, `DynamicSequence.tsx` |

---

## 20. Problemas conocidos y troubleshooting

| Síntoma | Causa probable | Solución |
|---------|---------------|----------|
| 401 invalid x-api-key | Key Anthropic inválida o caducada | Usar MiniMax en Ajustes → IA o renovar key |
| MiniMax vídeo 0/0 cuota | Subscription Key sin vídeo | API Key pay-as-you-go (`docs/minimax.md`) |
| Preview negro/vacía | Frame 0 con opacity 0 | Ya mitigado con Thumbnail; verificar `ClipPreview` variant |
| Primer render lento | Bundle Remotion compilando | Esperar ~30s; siguiente render rápido |
| Thumbnails vacíos | Sin ffmpeg | `ffmpeg -version` |
| JSON inválido de IA | Modelo verboso (M3 thinking) | `stripLlmThinking` + retry en `generateAndParseJson` |
| Puerto ocupado | Proceso previo | `predev` en npm run dev o kill manual |
| Datos perdidos tras pull | No debería pasar | Data está en `~/AIEditor`, no en repo |

---

## 21. Documentación relacionada

| Documento | Contenido |
|-----------|-----------|
| **`AGENTS.md`** | Guía rápida código — leer antes de editar |
| **`docs/setup.md`** | Instalación y primer arranque |
| **`docs/ia.md`** | Guía de uso del panel IA (usuario) |
| **`docs/servidor-ia.md`** | API reference detallada |
| **`docs/minimax.md`** | Configuración MiniMax y tipos de key |
| **`docs/editor.md`** | Atajos y UX del editor |
| **`docs/inspector.md`** | Inspector y campos |
| **`docs/bloques.md`** | Tipos de clip |
| **`docs/elementos.md`** | Edición unificada (Contenido / HTML+CSS / JSON) |
| **`docs/llm-elements.md`** | Element Packs para agentes externos |
| **`docs/actualizacion.md`** | update.sh, carpetas de proyecto, backup |
| **`docs/brand.md`** | Marca configurable |
| **`docs/exportacion.md`** | Render y presets |
| **`docs/plantillas.md`** | Proyectos y plantillas |
| **`docs/actualizacion.md`** | update.sh / update.bat |

---

*Última revisión: 2026-10-05 — panel IA 4 tabs, proyectos por carpeta, 30+ tipos de clip.*
