---
name: aieditor
description: >-
  AIEditor — convenciones del editor de vídeo local-first (Remotion + IA).
  Use when editing EditorApp, timeline, clips, inspector, IAPanel, Director IA,
  agent-plan, timelineTools, MCP mcp, server endpoints, workspace/projects,
  AI montaje/gráficos/media, ffmpegUtils, or adding ClipTypes.
  Complements remotion-best-practices with app-specific architecture, not generic Remotion.
---

# AIEditor

Editor de vídeo local-first: Remotion 4 + React 19 + Vite + Express 5 + Whisper + IA multi-proveedor.

## Lectura obligatoria (orden)

1. **`AGENTS.md`** — convenciones y mapa rápido
2. **`docs/SISTEMA.md`** — arquitectura, API, flujos completos
3. **`docs/elementos.md`** — `UnifiedElementEditor` (Contenido / HTML+CSS / JSON)

Para código Remotion puro (interpolate, Sequence, efectos), usar skill **`remotion-best-practices`**.

## Hechos que no confundir

| Tema | Realidad |
|------|----------|
| Panel IA | 4 tabs: Chat · Montar proyecto · Añadir a la escena · Media IA (`IAPanel.tsx`) |
| Añadir a la escena | `AnadirBloquePanel` — genera un gráfico y lo coloca en el tramo actual |
| `CLIP_META` | `src/registry/clipMeta.ts` — no en `EditorApp.tsx` |
| Inspector | `UnifiedElementEditor` — panel unificado |
| Proyectos | `{workspace}/projects/<nombre>/project.json` + `assets/` |
| Datos usuario | `~/AIEditor/` por defecto — fuera del git |
| FPS | **30** · duración mínima clip = **30 frames** (1 s) |

## Puertos y dev

| Puerto | Servicio |
|--------|----------|
| 3000 | Editor UI (Vite) — proxy `/api` → 3002 |
| 3002 | Servidor IA + render |
| 3001 | Remotion Studio (opcional) |

```bash
npm run dev          # editor + servidor
npm run test:e2e     # API (AI_MOCK=1)
npm run test:e2e:ui  # Playwright
npm run lint
```

## Modelo `Clip` — mutación en editor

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
  transform?: ClipTransform;
};
```

**Reglas de mutación (críticas):**

- Solo `applyClips(newClips, pushHistory)` para cambios de clips
- `commitDrag()` al soltar drag en canvas/timeline
- `updateTransform(id, patch)` para transform parcial
- `TransformLayer` solo si `clip.transform` está **definido explícitamente** (no el default de `DEFAULT_TRANSFORMS`)

Coordenadas center-based: `left: x%`, `top: y%`, `transform: translate(-50%,-50%) rotate(r deg)`.

## Render y previews

- **HTML override:** si `props.html` no está vacío, cualquier tipo usa `FreeBlock`
- **URLs:** blob:// o http:// en `DynamicSequence` — no `staticFile()` para assets de usuario
- **Player:** siempre `acknowledgeRemotionLicense`
- **Previews embebidos:** `ClipLivePreview` / `ClipPreview` con variant `default` | `ia-panel` | `editor`, resolución interna **960×540**
- **CSS scoped:** `ClipStyleWrapper` + `[data-clip-scope="<clipId>"]`

## Sistema IA

| Tarea (`AiTaskId`) | UI | Endpoint |
|--------------------|-----|----------|
| `montaje` | IA → Montar proyecto | `POST /api/montar-proyecto` |
| `graficos` | IA → Añadir a la escena | `POST /api/generar-bloques` |
| `elementos` | Biblioteca de elementos · refinar | `POST /api/generar-elemento`, `/api/refinar-elemento` |
| `textos` | Subtítulos / inspector vídeo | `POST /api/generar` |
| `vision` | Referencias (interno) | `visionService.ts` |

- Routing: `resolveTaskModel(task)` en `server/aiModels.ts`
- JSON LLM: `parseLlmJson()` + `stripLlmThinking` (MiniMax M3)
- Validación: Zod 4 en `aiPrompts.ts`
- Mock E2E: `AI_MOCK=1` → `server/aiMock.ts`
- Referencias visuales: `role: "referencia"` en montaje **no entra al timeline**

## Director IA y agente de timeline (Fase 4)

Análisis proactivo + edición conversacional sobre la timeline. **Las tools se ejecutan en el cliente** (`runTimelineTool`); el servidor solo planifica.

| Flujo | Cliente | Servidor | UI |
|-------|---------|----------|-----|
| **Director** (sugerencias) | `src/editor/actions/director.ts` | `POST /api/director` → `analyzeProjectForSuggestions` | `ChatAgentPanel.tsx` — botón «Analizar y sugerir mejoras» |
| **Agente** (instrucción NL) | `src/editor/actions/agentLoop.ts` | `POST /api/agent-plan` → `planAgentActions` | `ChatAgentPanel.tsx` — chat |
| **Bucle con tools** (SSE) | `src/editor/actions/agentLoop.ts` | `POST /api/agent-step` → `agentStep` | `ChatAgentPanel.tsx` — chat |

**Tools compartidas:** `src/editor/actions/timelineTools.ts` — `claudeToolDefinitions()`, `describeProject(clips)`, `runTimelineTool(name, clips, args)`.

**Director — request/response:**

```typescript
// POST /api/director
{ projectState, transcript?, tools: claudeToolDefinitions() }
// → { suggestions: DirectorSuggestion[] }
// Cada sugerencia: { id, title, reason, severity, tool: { name, args } }
```

Al aceptar una sugerencia, el cliente llama `runTimelineTool` y luego `applyClips`. Requiere **Claude** configurado (`hasClaudeKey` en UI).

**Agente — request/response:**

```typescript
// POST /api/agent-plan
{ instruction, projectState, transcript?, tools, conversation? }
// → { reply, actions: [{ name, args }] }
```

El cliente aplica `actions` en copia de trabajo y devuelve preview para aprobación. Provider-agnóstico (MiniMax o Claude según config).

**Servidor:** `server/directorService.ts` — prompts, parseo JSON, retry. Debug: `GET /api/ai/log`.

## Servidor — convenciones

- **ESM puro** — `import`, nunca `require()`
- **Imports** con extensión `.js` (`import { X } from "./userDataService.js"`)
- **Fuente de verdad:** servidor para proyectos; localStorage solo caché de arranque
- Rutas workspace: `server/workspaceService.ts`, `server/userDataService.ts`
- FFmpeg: `server/ffmpegUtils.ts` (thumbnails, duración, frames)
- Detalle API: `docs/servidor-ia.md`

## Añadir un ClipType nuevo

1. Componente en `src/components/motion/NuevoBloque.tsx`
2. Entrada en `CLIP_META` (`src/registry/clipMeta.ts`)
3. Case en `ClipRenderer` (`DynamicSequence.tsx`)
4. Si transform: `TRANSFORM_TYPES` + `DEFAULT_TRANSFORMS` (`transforms.ts`)
5. Si IA lo propone: `AI_BLOCK_TYPES` + prompt en `aiPrompts.ts`
6. `npm run schema:export` → `schema/clip-types.json`

## Editar un proyecto del usuario desde el terminal (MCP)

Para cambiar el **vídeo** de un usuario (no el código del editor) no edites `project.json` a mano: usa el servidor MCP `aieditor` (`.mcp.json` en la raíz; requiere `npm run dev`). Aplica las mismas tools que el chat del editor y el editor abierto se actualiza solo.

1. `aieditor_list_projects` → `aieditor_project_state` (formato, escenas, clips en segundos)
2. `aieditor_ops_schema` (operaciones; `getClipSchema` da las props exactas de un tipo)
3. `aieditor_apply_ops` — lote por id de clip, todo o nada; devuelve el `clipId` creado
4. `aieditor_lint_project` — sin errores en `issues`; atiende los avisos de oficio de `craft` (ritmo, entradas repetidas, salidas, curvas, solapes) salvo que sean intencionados
5. `aieditor_render_stills` — mira fotogramas reales (entrada a medias, reposo, salida) y corrige
6. Repite 3–5. No des el trabajo por terminado sin haber visto los fotogramas.

**Reel con alguien hablando:** `aieditor_remove_silences` → `aieditor_add_captions` (siempre después de cortar) → `setVideoZoom` en las frases clave (alterna tramos con y sin zoom) → `addSfx` solo en los cambios de idea → música con `addMediaClip` (`backgroundMusic: true`) y `aieditor_music_beats` para cuadrar cortes. Ver **`docs/video-real.md`**.

**Motion graphics a medida:** no crees un componente React por vídeo. Usa un `freeblock` con HTML+CSS (tamaños en `cqw`/`cqh`, `sinMargen: true` para pantalla completa), marca cada elemento con `data-layer` y dale movimiento con `layers` en `addClip` o con `setLayerMotion` (presets de entrada/salida, `split` por palabra/letra con `stagger`, curvas `snap`/`spring`, pistas con keyframes). El usuario lo sigue editando en Inspector → Capas animadas. Formato: **`docs/capas.md`**.

Servidor: `server/projectOpsService.ts` (ops por escena, lint, estado) y endpoints `/api/projects/:id/{state,ops,lint,stills,events}` + `/api/ops/schema`. Detalle: **`docs/mcp.md`**. Complementario: `@remotion/mcp` (documentación de Remotion).

## Archivos clave por área

| Área | Archivos |
|------|----------|
| Editor raíz | `src/editor/EditorApp.tsx` |
| Composición | `src/compositions/DynamicSequence.tsx` |
| Registry | `src/registry/clipMeta.ts`, `transforms.ts`, `aiPrompts.ts` |
| Panel IA | `src/editor/components/IAPanel.tsx`, `ia/ChatAgentPanel.tsx`, `ia/MontajePanel.tsx`, `ia/AnadirBloquePanel.tsx`, `ia/GenerarMediaPanel.tsx` |
| Director / agente | `ia/ChatAgentPanel.tsx`, `actions/director.ts`, `actions/agentLoop.ts`, `actions/timelineTools.ts` |
| Inspector | `src/editor/components/Inspector.tsx`, `UnifiedElementEditor.tsx` |
| Timeline | `src/editor/components/Timeline.tsx`, `Transport.tsx`, `CanvasOverlay.tsx` |
| Server | `server/index.ts`, `directorService.ts`, `aiGenerateService.ts`, `montarProyectoService.ts` |
| MCP / ops externas | `server/mcp.ts`, `server/projectOpsService.ts`, `docs/mcp.md` |

## Skills complementarias en este repo

| Skill | Cuándo |
|-------|--------|
| `remotion-best-practices` | Animaciones, composiciones, captions, efectos Remotion |
| `vercel-react-best-practices` | Rendimiento React en `EditorApp` y paneles |
| `playwright-best-practices` | Tests en `e2e/` |
| `frontend-design` | UI del editor (timeline, modales, paneles) |
| `accessibility` | Teclado, ARIA, contraste en el editor |
| `vite` | `vite.editor.config.ts` — proyecto en **Vite 5**; ignorar secciones de Vite 8/Rolldown |
| `ffmpeg` | Operaciones en `ffmpegUtils.ts` y pipeline de media |
| `frontend-design` | Landings/rediseños con identidad visual; el editor usa CSS puro + variables |

## No commitear

`~/AIEditor/`, `.env`, `dist-editor/`, renders de usuario.
