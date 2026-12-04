# AIEditor — Guía para Agentes IA

> **Actualización IA V3, 2026-09-08:** leer [docs/IA_V3_ESTADO.md](docs/IA_V3_ESTADO.md)
> para la entrega funcional y sus límites. El panel actual tiene Chat / Montar
> proyecto / Añadir a la escena / Media IA. No hay fallback automático de proveedor.
> Los contratos de clips, borradores y saneamiento viven en `clipSchema.ts`,
> `editProposal.ts` y `safeDesign.ts`; las fuentes se cargan desde `localFonts.ts`.

> **Orden de lectura recomendado**
> 1. **`docs/SISTEMA.md`** — arquitectura, API, integraciones, flujos (handoff completo)
> 2. **Este archivo** — convenciones de código y mapa rápido
> 3. **`docs/elementos.md`** — panel unificado de edición (Contenido / HTML+CSS / JSON)
>
> **Skills de agente:** `aieditor` (este proyecto, en `.agents/skills/`). Las demás (`remotion-best-practices`, `vercel-react-best-practices`, `playwright-best-practices`, `frontend-design`, `accessibility`, `vite`, `ffmpeg`) no van en el repo: se instalan desde `skills-lock.json`.

---

## Hechos que no debes confundir

| Tema | Realidad actual |
|------|-----------------|
| Panel IA | **4 tabs**: Chat · Montar proyecto · Añadir a la escena · Media IA (`IAPanel.tsx`) |
| Tab Añadir a la escena | `AnadirBloquePanel` — genera un gráfico y lo coloca en el tramo actual |
| `CLIP_META` | Vive en **`src/registry/clipMeta.ts`**, no en `EditorApp.tsx` |
| Inspector gráficos | **`UnifiedElementEditor`** — sin pestañas Contenido/Estilos/JSON separadas |
| Propuesta del chat | Se pinta en chat, timeline y lienzo **sin aplicarse**; se acepta cambio a cambio (`proposalView.ts`) |
| Proyectos | Carpetas en `{workspace}/projects/<nombre>/` con `project.json` + `assets/` |
| Datos usuario | Fuera del repo (`~/AIEditor/` por defecto) — `git pull` no los toca |
| FPS | **30** en todo el sistema · duración mínima clip = **30 frames** (1 s) |

---

## Stack

| Capa | Tecnología |
|------|-----------|
| Framework vídeo | Remotion 4.0.484 |
| Frontend editor | React 19 + Vite 5 + TypeScript 5.9 |
| Estilos | CSS puro con variables (sin framework UI) |
| Servidor | Express 5 + tsx (ESM puro — nunca `require()`) |
| Transcripción | Whisper local (`whisper-cpp-node`, modelo `small` por defecto) |
| Texto JSON / visión | Claude · OpenAI · MiniMax · **cualquier endpoint OpenAI-compatible** (Ollama, OpenRouter…) — modelo **por tarea** (`aiModels.ts`, `llmConfig.ts`) |
| Vídeo IA | MiniMax Hailuo 2.3 (`minimaxService.ts`) |
| Imagen / img2video IA | Higgsfield Flux / DoP (`higgsfieldService.ts`) |
| Avatares que hablan | HeyGen API v3 (`heygenService.ts`) |
| Render | `@remotion/renderer` + `@remotion/bundler` |
| Validación IA | Zod 4 + `parseLlmJson()` en `aiPrompts.ts` |

---

## Puertos y scripts

| Puerto | Servicio |
|--------|----------|
| 3000 | Editor UI (Vite) — proxy `/api` → 3002 |
| 3002 | Servidor IA + render (Express) |
| 3001 | Remotion Studio (opcional) |

```bash
npm run dev              # Editor + servidor (predev libera 3000/3002)
npm run ia               # Solo servidor
npm run studio           # Remotion Studio :3001
npm run build:editor     # Build producción del editor
npm run build            # Remotion bundle
npm run lint             # eslint src && tsc
npm run test:e2e         # API tests (AI_MOCK=1)
npm run test:e2e:minimax # Routing MiniMax M3 (mock)
npm run test:e2e:ui      # Playwright
npm run schema:export    # Regenera schema/clip-types.json
npm run minimax:probe    # Diagnóstico manual MiniMax
npx tsx scripts/avatar-resync.mts …   # Cámara → avatar con la pantalla reajustada (docs/heygen.md)
```

---

## Arquitectura local-first

```
Remotion/ (git)                    ~/AIEditor/ (workspace usuario)
  src/                               config.json        ← keys, brand, aiModels
  server/                            templates/         ← plantillas .json
  docs/                              elements/          ← Element Packs usuario
  AGENTS.md                          projects/
  docs/                           <nombre>/
                                         project.json   ← clips, customElements, trackNames
                                         assets/{videos,images,audio}/
                                         renders/
                                       assets/          ← legacy (proyectos antiguos)
                                       renders/         ← legacy
                                       models/          ← Whisper descargado
```

Rutas centralizadas en `server/workspaceService.ts` y `server/userDataService.ts` (`USER_DATA_DIR`, `DIRS`, `CONFIG_FILE`).

**Launcher:** `~/.aieditor/launcher.json` guarda `workspaceDir` si el usuario elige otra carpeta.

---

## Estructura de archivos clave

```
src/
  compositions/
    DynamicSequence.tsx       ← ClipType, Clip, ClipTransform, TransformLayer, ClipRenderer
    motionLayers.ts           ← Capas animadas: tipos, resolución por frame, split de texto
  components/
    brand/                    ← BrandIntro, BrandOutro, Watermark
    motion/                   ← ~30 bloques (Badge, CTA, FreeBlock, BarChart…)
    transitions/              ← Fade, Glitch, Slide, Zoom, Wipe
  registry/
    clipMeta.ts               ← CLIP_META — label, icon, fields, defaultProps
    transforms.ts             ← TRANSFORM_TYPES, DEFAULT_TRANSFORMS
    styleFields.ts            ← Campos de estilo compartidos
    aiPrompts.ts              ← Prompts LLM + parseLlmJson + stripLlmThinking
    clipHtmlPreview.ts        ← HTML efectivo para preview/override
    clipComponents.ts         ← Mapa tipo → componente React
    freeblockDefaults.ts      ← Plantilla HTML/CSS freeblock
    elementPack.ts            ← Tipos ElementPack
  elements/
    systemCatalog.ts          ← Packs del sistema
  editor/
    EditorApp.tsx             ← Componente raíz (~2600+ líneas)
    ClipPreview.tsx           ← Thumbnail + Player (previews IA y editor)
    ClipDesignModal.tsx       ← Modal «Diseñar» ampliado
    DesignEditor.tsx          ← ClipLivePreview, PropsCodeEditor, TransformEditor
    FriendlyEditor.tsx        ← FreeBlockEditor (HTML embebido)
    useEditorLayout.ts        ← Anchos de paneles (el panel izquierdo tiene ancho propio en la pestaña IA)
    actions/
      agentLoop.ts            ← Bucle del agente del chat (tools sobre una copia del timeline)
      timelineTools.ts        ← Tools del agente y de los agentes externos
      editProposal.ts         ← Propuesta = diff por clip; aplicar con comprobación de conflictos
      proposalView.ts         ← Propuesta en lenguaje normal, filtro por cambio y capa para el timeline
  components/
    IAPanel.tsx               ← 4 tabs IA
    LeftPanel.tsx             ← Añadir · Audio · Subtítulos · Media · IA
    Inspector.tsx             ← Inspector contextual + UnifiedElementEditor
    UnifiedElementEditor.tsx  ← Panel unificado Contenido / HTML+CSS / JSON
    AudioMixerPanel.tsx       ← Volumen, mute, fades
    Timeline.tsx, Transport.tsx, CanvasOverlay.tsx   ← Timeline pinta la propuesta de la IA (marcas y fantasmas)
    ia/
      ChatAgentPanel.tsx      ← Chat: propuesta con cambios en lenguaje normal, casillas y chips de contexto
      MontajePanel.tsx        ← Montar proyecto
      AnadirBloquePanel.tsx   ← Añadir a la escena
      GenerarMediaPanel.tsx   ← MiniMax + Higgsfield SSE
      AvatarPanel.tsx         ← Avatar que habla (HeyGen)
      ElementRefineWithIa.tsx ← Refinar preset con IA
      IaTaskBanner.tsx, ReferenciasUpload.tsx
      formatAiError.ts, readSse.ts, uploadAsset.ts, iaTasks.ts
    modals/
      SettingsPanel.tsx, ElementEditorModal.tsx, FirstRunWizard.tsx
    utils/
      iaPreviewClip.ts        ← Normalización transforms para preview embebido
      proposedBlocks.ts       ← Bloques IA → clips timeline
      captions.ts             ← Subtítulos Whisper

server/
  index.ts                    ← Todos los endpoints Express
  workspaceService.ts         ← Workspace, proyectos por carpeta, assets activos
  projectOpsService.ts        ← Ops por escena sobre project.json (MCP), lint, estado
  mcp.ts                      ← Servidor MCP stdio (leer/editar proyecto, lint, fotogramas)
  userDataService.ts          ← Re-export workspace + readConfig/writeConfig
  aiModels.ts                 ← Catálogo modelos, resolveTaskModel, AiTaskId
  llmConfig.ts                ← PROVIDER_DEFS, getProviderCreds (config > env > default)
  aiProvider.ts               ← generateText, generateJson, analyzeImageWithVision, testProvider
  brandService.ts             ← marca del usuario para render y prompts
  aiGenerateService.ts        ← generar-bloques, elemento, refinar, proyecto
  aiErrors.ts / aiMock.ts     ← Errores amigables + mock E2E
  montarProyectoService.ts    ← Montaje multi-asset
  visionService.ts            ← Referencias visuales
  minimaxService.ts           ← text2video, img2video
  higgsfieldService.ts        ← text2image, img2video
  heygenService.ts            ← avatares que hablan: listar, generar, recuperar
  avatarResync.ts             ← reajuste de la pantalla al ritmo de un avatar (anclas por frase)
  transcribeService.ts        ← Whisper local
  elementPackService.ts       ← CRUD Element Packs
  mediaAssetService.ts        ← Upload y rutas de assets
  ffmpegUtils.ts              ← Thumbnails, duración, frames
  updateCheckService.ts       ← Comprueba updates GitHub
  config.ts                   ← ROOT, PORT, HOST, rutas derivadas de import (no del CWD)
```

---

## Modelo de datos — `Clip`

```typescript
type Clip = {
  id: string;
  type: ClipType;
  track: number;           // 0=vídeo, 1=marca, 2+=gráficos
  startFrame: number;
  durationFrames: number;
  props: Record<string, unknown>;
  locked?: boolean;
  zIndex?: number;
  transform?: ClipTransform;  // posición libre — ver TRANSFORM_TYPES
};

type ClipTransform = {
  x: number;       // % centro horizontal (0–100)
  y: number;       // % centro vertical (0–100)
  w: number;       // % ancho canvas
  h: number;       // % alto canvas
  rotation: number;
  opacity: number;     // 0–1
  lockAspect: boolean;
};
```

Coordenadas center-based: `left: x%`, `top: y%`, `transform: translate(-50%,-50%) rotate(r deg)`.

**Mutación en editor:** solo `applyClips(newClips, pushHistory)` · `commitDrag()` al soltar drag · `updateTransform(id, patch)` para transform parcial.

---

## ClipType completo

```typescript
export type ClipType =
  // Estructura
  | "video" | "intro" | "outro" | "transition" | "audio"
  // Texto clásico
  | "text" | "lowerthird" | "overlay" | "wordcaptions" | "watermark"
  | "countup" | "typewriter"
  // Media / fondo
  | "imageoverlay" | "colorbg"
  // Bloques gráficos (motion/)
  | "custom" | "textbox" | "shape" | "sticker"
  | "statbar" | "cta" | "countdown" | "quote"
  | "bulletlist" | "steps" | "badge" | "compare"
  | "pricing" | "iconrow" | "profile" | "barchart"
  | "alert" | "milestones" | "modulecard"
  | "freeblock";   // HTML+CSS libre; override si props.html en cualquier tipo
```

**TRANSFORM_TYPES** (posición libre): todos los gráficos anteriores excepto `video`, `intro`, `outro`, `audio`, `transition`. Lista exacta en `src/registry/transforms.ts`.

**Render HTML override:** si `props.html` no está vacío, cualquier tipo usa `FreeBlock` en lugar del componente React.

Metadata por tipo: `CLIP_META` en `src/registry/clipMeta.ts`.

---

## DynamicSequence — TransformLayer

```tsx
// Sin transform explícito → full-canvas (o default visual del componente)
<ClipRenderer clip={clip} />

// Con clip.transform definido → posición/tamaño/rotación/opacidad
<TransformLayer clip={clip}>
  <ClipRenderer clip={clip} />
</TransformLayer>
```

`TransformLayer` solo activa cuando `clip.transform` está **definido explícitamente** (no el default de `DEFAULT_TRANSFORMS`).

CSS scoped: `ClipStyleWrapper` + `[data-clip-scope="<clipId>"]`. Tipografía relativa: `clipTypography.ts`, `typography.ts`.

**Capas animadas:** `props.layers` anima los elementos `data-layer` del HTML de un clip (curvas bezier, muelles, escalonado, texto por palabra/letra), resuelto por frame en `src/compositions/motionLayers.ts`. La IA las escribe con `setLayerMotion`; el usuario las edita en `LayersEditor`. Ver `docs/capas.md`.

---

## Sistema de IA

### Tareas (`AiTaskId`)

| Tarea | UI | Endpoint principal |
|-------|-----|-------------------|
| `montaje` | IA → Montar proyecto | `POST /api/montar-proyecto` |
| `graficos` | IA → Añadir a la escena | `POST /api/generar-bloques` |
| `elementos` | Biblioteca de elementos · refinar | `POST /api/generar-elemento`, `/api/refinar-elemento` |
| `textos` | Subtítulos / inspector vídeo | `POST /api/generar` |
| `vision` | Referencias visuales (interno) | `visionService.ts` |

Routing: `resolveTaskModel(task)` en `server/aiModels.ts`. Override: `preferences.aiModels.taskProviders` + `taskModels`.

### Referencias visuales

- Subir → `/api/assets/upload` · enviar en `referencias[]` con `prompt`
- `role: "referencia"` en montar-proyecto → **no entra al timeline**, solo guía estilo
- Requiere proveedor de visión configurado (Claude/OpenAI/MiniMax según tarea `vision`)

### Mock E2E

`AI_MOCK=1` → `server/aiMock.ts` devuelve JSON fijo sin llamar APIs.

---

## Endpoints del servidor (resumen)

### Config y estado
```
GET  /api/status          → keys, whisper, ffmpeg, bundle, aiMock
GET  /api/config          → config con máscaras de keys
POST /api/config          → actualizar keys, brand, preferences
GET  /api/ai/models       → catálogo + modelos activos por tarea
GET  /api/version         → versión editor
GET  /api/update-check    → updates GitHub
```

### Proyectos (carpetas)
```
GET    /api/projects
GET    /api/projects/recovery
GET    /api/projects/:id
POST   /api/projects              → guardar
POST   /api/projects/create       → nueva carpeta
POST   /api/projects/open-folder  → abrir existente
POST   /api/projects/autosave
DELETE /api/projects/:id
```

### Agentes externos (MCP / terminal) — `server/projectOpsService.ts`
```
GET  /api/ops/schema               → tools de timelineTools.ts con JSON Schema
GET  /api/projects/:id/state       → formato, revisión, escenas, clips (segundos)
POST /api/projects/:id/ops         → lote { ops:[{name,args}], sceneId?, baseRevision?, dryRun? } · todo o nada
GET  /api/projects/:id/lint        → inspectTimeline + media en disco + contrato de props
POST /api/projects/:id/stills      → fotogramas JPEG { seconds? | frames? | clipIds? | count? }
GET  /api/projects/:id/events      → SSE { revision } cuando project.json cambia en disco
```
`GET /api/projects/:id` y `POST /api/projects` llevan `revision`; guardar con un `baseRevision` obsoleto devuelve **409** (`force: true` sobrescribe). El editor recarga solo ante un cambio externo, o avisa si hay cambios sin guardar. Flujo de agente: `docs/mcp.md`.

### Plantillas · Assets · Elements
```
GET/POST/PUT/DELETE  /api/templates
POST   /api/assets/upload?type=video|image|audio
POST   /api/assets/import-url   { url, type?, projectId? } · directo o yt-dlp, solo direcciones públicas
GET    /api/assets?type=...
GET    /api/assets/waveform/:filename
GET    /api/assets/thumbnail/{video,image}/:filename
GET    /api/elements/schema | /api/elements
POST   /api/elements | /api/elements/import
DELETE /api/elements/:id
```

### IA texto · media · render
```
POST /api/transcribe
POST /api/generar | /api/generar-bloques | /api/generar-elemento
POST /api/refinar-elemento | /api/generar-proyecto | /api/montar-proyecto
POST /api/minimax/text2video | /api/minimax/img2video      (SSE)
POST /api/higgsfield/text2image | /api/higgsfield/img2video (SSE)
GET  /api/heygen/avatars | /api/heygen/voices | /api/heygen/account
POST /api/heygen/avatar | /api/heygen/resume                (SSE)
POST /api/render | /api/render-stream                       (SSE)
GET  /api/renders
```

### Estáticos
```
/renders/*
/user-assets/{videos,images,audio}/*
/project-assets/:projectId/:type/:file
/uploads/*   (temp transcripción)
```

Detalle request/response: `docs/servidor-ia.md`.

---

## Convenciones críticas

- **ESM puro** en server — `import`, nunca `require()`
- **Imports server** con extensión `.js` (`import { X } from "./userDataService.js"`)
- **`acknowledgeRemotionLicense`** en todos los `<Player>`
- **URLs directas** en DynamicSequence (blob:// o http://) — no `staticFile()`
- **Servidor = fuente de verdad** para proyectos; localStorage solo caché de arranque
- **MiniMax M3:** limpiar thinking tags antes de parsear JSON (`stripLlmThinking`)
- **Previews embebidos:** usar `ClipLivePreview` / `ClipPreview` con variant correcto (`default` | `ia-panel` | `editor`), resolución interna 960×540
- **No commitear** `~/AIEditor/`, `.env`, `dist-editor/`
- **Rutas del servidor** siempre desde `ROOT` (`server/config.ts`), nunca relativas al CWD
- **Archivos de usuario** en endpoints: `safeJoin()` (anti path-traversal)

---

## Flujo de vídeo principal

1. Usuario sube vídeo → blob URL para preview local
2. `POST /api/transcribe` → Whisper + `serverVideoUrl` en `uploads/`
3. `POST /api/generar` → textos IA → clips de texto/subtítulos
4. Export: clips `video` usan `props.serverSrc` → `renderMedia` → MP4 en `{proyecto}/renders/` o `~/AIEditor/renders/`

---

## Variables de entorno

```env
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
MINIMAX_API_KEY=...
LLM_BASE_URL=http://localhost:11434/v1   # proveedor personalizado (OpenAI-compatible)
LLM_MODEL=llama3.3
HIGGSFIELD_CREDENTIALS=KEY_ID:KEY_SECRET
HEYGEN_API_KEY=...
USER_DATA_DIR=                  # vacío → ~/AIEditor
AI_TEXT_PROVIDER=claude|openai|minimax|custom
AI_MEDIA_PROVIDER=minimax|higgsfield
AI_MOCK=1                       # tests E2E sin API real
WHISPER_MODEL=small             # tiny|base|small|medium
PORT=3002 · HOST=127.0.0.1
```

Prioridad: **`config.json` (Ajustes) > `.env` > default** (`server/llmConfig.ts`). Plantilla completa: `.env.example`.

---

## Añadir un tipo de clip nuevo

1. Componente en `src/components/motion/NuevoBloque.tsx`
2. Entrada en `CLIP_META` (`clipMeta.ts`) — fields, defaultProps, defaultDuration. Si tiene muchos parámetros, agrúpalos por piezas con `inSection("Nombre", [...])` (`registry/types.ts`): el inspector los muestra en plegables
3. Case en `ClipRenderer` (`DynamicSequence.tsx`)
4. Si transform: añadir a `TRANSFORM_TYPES` + `DEFAULT_TRANSFORMS` (`transforms.ts`)
5. Si IA puede proponerlo: `AI_BLOCK_TYPES` en `registry/index.ts` + prompt en `aiPrompts.ts`
6. `npm run schema:export` → actualiza `schema/clip-types.json`

---

## Documentación por área

| Área | Archivo |
|------|---------|
| **Sistema completo (handoff LLM)** | **`docs/SISTEMA.md`** |
| **Elementos — edición unificada** | **`docs/elementos.md`** |
| **Capas animadas (motion dentro de un diseño HTML)** | **`docs/capas.md`** |
| Editar proyectos desde el terminal (MCP) | `docs/mcp.md` |
| Revisión de oficio (rúbrica sin IA) y dirección de arte | `docs/oficio.md` |
| Subtítulos por palabra, zoom de vídeo, silencios, efectos de sonido y ritmo | `docs/video-real.md` |
| Setup y arranque | `docs/setup.md` |
| Actualización e instalación | `docs/actualizacion.md` |
| Editor y atajos | `docs/editor.md` |
| Inspector | `docs/inspector.md` |
| Plantillas y proyectos | `docs/plantillas.md` |
| Tipos de clip | `docs/bloques.md` |
| Timeline | `docs/linea-del-tiempo.md` |
| Exportación | `docs/exportacion.md` |
| Panel IA (guía de uso) | `docs/ia.md` |
| MiniMax (configuración) | `docs/minimax.md` |
| Higgsfield (configuración) | `docs/higgsfield.md` |
| HeyGen — avatares que hablan, costes y sustituir la cámara por un avatar | `docs/heygen.md` |
| Servidor IA (endpoints) | `docs/servidor-ia.md` |
| Marca y colores | `docs/brand.md` |
| Element Packs / LLM | `docs/llm-elements.md`, `schema/clip-types.json` |

---

*Última revisión: 2026-08-29 — renombrado a AIEditor, marca neutra configurable, proveedores LLM genéricos (OpenAI-compatible), portabilidad Windows/Linux.*
