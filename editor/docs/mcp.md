# MCP AIEditor — Claude Code / Cursor / Claude Desktop

Servidor [Model Context Protocol](https://modelcontextprotocol.io) que expone el API local de AIEditor a agentes de IA.

## Requisitos

1. Servidor IA en marcha (`npm run ia` o `npm run dev`) en **puerto 3002**
2. API keys en `~/AIEditor/config.json` o `.env` (según la herramienta)

## Arranque

```bash
npm run mcp
```

El proceso usa **stdio** — no abre puerto propio. Cursor lo lanza como subproceso.

## Configuración en Cursor

**Settings → MCP → Add server** (o editar `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "aieditor": {
      "command": "npm",
      "args": ["run", "mcp"],
      "cwd": "/ruta/absoluta/a/Remotion"
    },
    "remotion": {
      "command": "npx",
      "args": ["@remotion/mcp"]
    }
  }
}
```

- **`aieditor`**: leer y editar proyectos, lint, fotogramas, generar bloques, montar, assets
- **`remotion`**: documentación oficial de Remotion (complementario)

Variable opcional si el API no está en 3002:

```json
"env": { "AIEDITOR_API_URL": "http://localhost:3002" }
```

## Claude Code

El repo incluye `.mcp.json`: al abrir Claude Code en la carpeta del proyecto ofrece conectar el servidor `aieditor` sin configurar nada. Solo hace falta tener `npm run dev` en marcha.

## Herramientas expuestas

**Editar un proyecto** (el editor abierto se actualiza solo tras cada cambio):

| Tool | Descripción |
|------|-------------|
| `aieditor_project_state` | Formato, revisión, escenas y clips de una escena (tiempos en segundos) |
| `aieditor_ops_schema` | Catálogo de operaciones con el JSON Schema de sus argumentos |
| `aieditor_apply_ops` | Aplica un lote de operaciones a una escena y guarda. Todo o nada |
| `aieditor_lint_project` | Comprobaciones deterministas: estructura, media que falta, lienzo, lectura, contrato de props |
| `aieditor_render_stills` | Fotogramas reales del render, devueltos como imágenes (máx. 12) |
| `aieditor_list_assets` | Media disponible, con la `url` que pide `addMediaClip` |
| `aieditor_import_url` | Trae un vídeo, imagen o audio desde un enlace (archivo directo o página de YouTube, LinkedIn, Vimeo, X, Drive… con `yt-dlp`) y devuelve su `url` |
| `aieditor_remove_silences` | Quita los silencios de los vídeos de una escena (ffmpeg) |
| `aieditor_add_captions` | Subtítulos palabra a palabra con Whisper local; devuelve el texto transcrito |
| `aieditor_music_beats` | BPM y golpes de una pista, para cortar y colocar al ritmo |
| `aieditor_heygen_avatars` · `aieditor_heygen_voices` | Avatares y voces de la cuenta de HeyGen |
| `aieditor_heygen_avatar` | Genera un avatar diciendo un guion y lo guarda en los assets (**gasta saldo** por segundo, tarda minutos); devuelve `assetUrl`. Indica `engine: "avatar_iii"`: sin motor HeyGen usa uno varias veces más caro |
| `aieditor_heygen_resume` | Recupera un avatar ya encargado por su `videoId`, sin volver a generarlo |

**Consulta y generación:**

| Tool | Descripción |
|------|-------------|
| `aieditor_status` | Keys configuradas, userDataDir, servicios |
| `aieditor_elements_schema` | Tipos de clip + Element Packs |
| `aieditor_list_projects` | Proyectos guardados |
| `aieditor_get_project` | `project.json` completo por `id` (incluye el historial del chat; para editar usa `aieditor_project_state`) |
| `aieditor_generar_bloques` | Timeline desde transcripción/brief (+ `bookmarks` opcionales) |
| `aieditor_montar_proyecto` | Montaje completo con IA |
| `aieditor_render_batch` | Exporta hasta 20 proyectos a MP4 (respuesta JSON al final) |
| `aieditor_render_batch_stream` | Igual con progreso SSE (pct por proyecto) |
| `aieditor_list_elements` | Packs sistema + usuario |

## Flujo de edición con un agente

1. `aieditor_list_projects` → `aieditor_project_state` — id del proyecto, formato, dirección de arte y clips actuales
2. `aieditor_ops_schema` — operaciones disponibles (`getClipSchema` da las props de cada tipo)
3. `aieditor_apply_ops` — lote de cambios por id de clip; devuelve el `clipId` de lo creado
4. `aieditor_lint_project` — corregir los errores de `issues` y atender los avisos de oficio de `craft` (ver [`oficio.md`](oficio.md))
5. `aieditor_render_stills` — **mirar** el resultado en los momentos clave (entrada a medias, reposo, salida) y corregir

Para un reel con avatar: `aieditor_heygen_avatars` → `aieditor_heygen_avatar` (con el formato del proyecto) → `addMediaClip` con su `assetUrl`, y a partir de ahí como cualquier vídeo. Detalle en [`heygen.md`](heygen.md).

Para un reel con alguien hablando: `aieditor_remove_silences` → `aieditor_add_captions` → `setVideoZoom` en las frases clave → `addSfx` en los cambios de idea. Detalle en [`video-real.md`](video-real.md).

Para motion graphics a medida: `addClip` de tipo `freeblock` con `props.html` (elementos marcados con `data-layer`), `props.css` y `layers`, o `setLayerMotion` sobre un diseño que ya existe. Formato en [`capas.md`](capas.md).
6. Repetir 3–5 hasta que se vea bien. El usuario lo ve en el editor en cada paso y puede seguir a mano.

Las operaciones son las mismas tools que usa el chat del editor (`src/editor/actions/timelineTools.ts`): mismas validaciones, clips bloqueados respetados.

## Convivencia con el editor abierto

- Cada `aieditor_apply_ops` escribe `project.json`. El editor lo detecta y **recarga solo** si no hay cambios sin guardar; el cambio entra en su historial (⌘Z lo deshace).
- Si el usuario tiene cambios sin guardar, el editor muestra un aviso y elige: cargar la versión externa o mantener la suya.
- Un guardado del editor sobre una versión que ya cambió en disco se rechaza (409) hasta que el usuario lo confirma.
- `baseRevision` en `aieditor_apply_ops` hace lo mismo en sentido contrario: rechaza el lote si el proyecto cambió desde esa revisión.

## Notas

- `aieditor_render_stills` usa el bundle de Remotion del servidor: tras crear o cambiar un **componente** (no un proyecto), llama a `POST /api/render/clear-bundle-cache`.
- Mantén `npm run dev` abierto mientras uses las herramientas.
- `aieditor_import_url` solo acepta http/https a direcciones públicas: la IP se comprueba al validar, en cada redirección y al conectar. Las páginas de vídeo necesitan `yt-dlp` en el PATH, o su ruta en `YTDLP_BIN`. Para instalarlo: en Windows, `winget install yt-dlp.yt-dlp` (o `scoop install yt-dlp`); después cierra la terminal, ábrela otra vez y vuelve a arrancar el editor. En Mac, `brew install yt-dlp`, y en Linux, `pipx install yt-dlp`. El editor lo usa sin su extractor genérico: solo baja de sitios que conoce. Tope: el de subida (4 GB) y unos 4 min por descarga.
