/**
 * MCP server AIEditor — expone el API local (3002) a Claude Code / Cursor / Claude Desktop.
 * Uso: npm run mcp  (requiere `npm run ia` o `npm run dev` en paralelo)
 *
 * Flujo de edición: project_state → ops_schema → apply_ops → lint_project →
 * render_stills → corregir. El editor abierto recarga solo tras cada apply_ops.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API_BASE = process.env.AIEDITOR_API_URL ?? "http://localhost:3002";

async function apiJson<T = unknown>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${res.status} ${path}: ${text.slice(0, 500)}`);
  }
  return text ? (JSON.parse(text) as T) : (null as T);
}

/** Consume un endpoint SSE del API y devuelve su evento final (`done`); lanza con el `error` si lo hay. */
async function apiSseResult(path: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${path}`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let last: Record<string, unknown> = {};
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const payload = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
      if (payload.error) throw new Error(String(payload.error) + (payload.videoId ? ` (videoId: ${String(payload.videoId)})` : ""));
      if (payload.done || payload.videoId) last = { ...last, ...payload };
    }
  }
  return last;
}

function textResult(data: unknown) {
  return {
    content: [{ type: "text" as const, text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }],
  };
}

const bookmarkSchema = z.object({
  frame: z.number(),
  label: z.string().optional(),
  color: z.string().optional(),
  note: z.string().optional(),
});

const server = new McpServer({
  name: "aieditor",
  version: "1.2.0",
});

server.registerTool(
  "aieditor_status",
  {
    description: "Estado del servidor AIEditor: API keys configuradas, userDataDir, Whisper, MiniMax.",
  },
  async () => textResult(await apiJson("/api/status")),
);

server.registerTool(
  "aieditor_elements_schema",
  {
    description: "Esquema de tipos de clip y Element Packs para generar bloques válidos en el timeline.",
  },
  async () => textResult(await apiJson("/api/elements/schema")),
);

server.registerTool(
  "aieditor_list_projects",
  {
    description: "Lista proyectos guardados en ~/AIEditor/projects/.",
  },
  async () => textResult(await apiJson("/api/projects")),
);

server.registerTool(
  "aieditor_list_templates",
  {
    description: "Lista plantillas de timeline guardadas por el usuario.",
  },
  async () => textResult(await apiJson("/api/templates")),
);

server.registerTool(
  "aieditor_get_template",
  {
    description: "Obtiene una plantilla por id (clips predefinidos).",
    inputSchema: {
      id: z.string().describe("ID de la plantilla"),
    },
  },
  async ({ id }) => textResult(await apiJson(`/api/templates/${encodeURIComponent(id)}`)),
);

server.registerTool(
  "aieditor_get_project",
  {
    description: "Obtiene un proyecto por id (clips, escenas, bookmarks, trackState).",
    inputSchema: {
      id: z.string().describe("ID del proyecto"),
    },
  },
  async ({ id }) => textResult(await apiJson(`/api/projects/${encodeURIComponent(id)}`)),
);

const projectId = z.string().describe("ID del proyecto (de aieditor_list_projects)");
const sceneId = z.string().optional().describe("ID de escena; por defecto la escena activa");

server.registerTool(
  "aieditor_project_state",
  {
    description: "Estado compacto de un proyecto para editarlo: formato (ancho×alto), revisión, escenas y los clips de una escena con id, tipo, pista, tiempos en SEGUNDOS, props, transform y keyframes. Punto de partida antes de aieditor_apply_ops.",
    inputSchema: { id: projectId, sceneId },
  },
  async ({ id, sceneId }) => textResult(await apiJson(
    `/api/projects/${encodeURIComponent(id)}/state${sceneId ? `?sceneId=${encodeURIComponent(sceneId)}` : ""}`,
  )),
);

server.registerTool(
  "aieditor_ops_schema",
  {
    description: "Catálogo de operaciones de edición (nombre, descripción y JSON Schema de sus args) que acepta aieditor_apply_ops. Las de lectura (getClip, findClips, getClipSchema, searchDesignCatalog) no modifican nada.",
  },
  async () => textResult(await apiJson("/api/ops/schema")),
);

server.registerTool(
  "aieditor_apply_ops",
  {
    description: "Aplica un lote de operaciones a una escena del proyecto y lo guarda; el editor abierto se actualiza solo. Todo o nada: si una operación falla no se escribe nada y el error indica cuál. Devuelve la nueva revisión, el resultado de cada operación (con el clipId creado), `issues` (estructura) y `craft` (avisos de oficio) de la escena. Tiempos en segundos.",
    inputSchema: {
      id: projectId,
      sceneId,
      ops: z.array(z.object({
        name: z.string().describe("Nombre de la operación (ver aieditor_ops_schema)"),
        args: z.record(z.string(), z.unknown()).optional(),
      })).min(1).max(100),
      baseRevision: z.string().optional().describe("Si se indica y el proyecto cambió desde esa revisión, se rechaza (409) en vez de escribir"),
      dryRun: z.boolean().optional().describe("Valida y devuelve resultados sin guardar"),
    },
  },
  async ({ id, ...body }) => textResult(await apiJson(`/api/projects/${encodeURIComponent(id)}/ops`, {
    method: "POST",
    body: JSON.stringify(body),
  })),
);

server.registerTool(
  "aieditor_lint_project",
  {
    description: "Comprobaciones deterministas del proyecto (sin IA). `issues`: estructura de clips, tiempos, archivos de media que faltan, elementos fuera del lienzo, tiempo de lectura y props fuera de contrato (los `error` impiden exportar). `craft`: rúbrica de oficio — ritmo de planos uniforme, entradas repetidas, salidas más largas que la entrada, capas sin salida o sin escalonado, movimiento lineal, rebote excesivo, textos que se pisan, subtítulos fuera de la zona segura, tramos sin novedad, música sobre la voz. Ejecútalo tras editar; corrige los errores y atiende los avisos de oficio salvo que sean intencionados.",
    inputSchema: { id: projectId, sceneId: z.string().optional().describe("Solo esta escena; por defecto todas") },
  },
  async ({ id, sceneId }) => textResult(await apiJson(
    `/api/projects/${encodeURIComponent(id)}/lint${sceneId ? `?sceneId=${encodeURIComponent(sceneId)}` : ""}`,
  )),
);

server.registerTool(
  "aieditor_render_stills",
  {
    description: "Renderiza fotogramas reales de una escena (como se exportaría) y los devuelve como imágenes, para VER el resultado de una edición. Indica `seconds` o `frames` concretos (p. ej. mitad de una entrada, estado de reposo, salida), o `clipIds` para muestrear esos clips; sin nada, reparte `count` fotogramas por la escena. Máximo 12. La primera llamada tarda ~30 s (bundle).",
    inputSchema: {
      id: projectId,
      sceneId,
      seconds: z.array(z.number().min(0)).max(12).optional(),
      frames: z.array(z.number().int().min(0)).max(12).optional().describe("Fotogramas a 30 fps"),
      clipIds: z.array(z.string()).optional(),
      count: z.number().int().min(1).max(12).optional(),
      maxDim: z.number().int().min(320).max(1280).optional().describe("Lado mayor de la imagen en px (960 por defecto)"),
    },
  },
  async ({ id, ...body }) => {
    const out = await apiJson<{
      revision: string; width: number; height: number; totalFrames: number;
      frames: { frame: number; sec: number; image: string }[];
    }>(`/api/projects/${encodeURIComponent(id)}/stills`, { method: "POST", body: JSON.stringify(body) });
    return {
      content: [
        { type: "text" as const, text: `Revisión ${out.revision} · ${out.width}×${out.height} · ${out.totalFrames} fotogramas (30 fps)` },
        ...out.frames.flatMap(f => [
          { type: "text" as const, text: `Fotograma ${f.frame} (${f.sec}s)` },
          { type: "image" as const, data: f.image.slice(f.image.indexOf(",") + 1), mimeType: "image/jpeg" },
        ]),
      ],
    };
  },
);

server.registerTool(
  "aieditor_add_captions",
  {
    description: "Subtitula palabra a palabra los vídeos de una escena: transcribe en local (Whisper, sin coste; la primera vez puede tardar) y crea un clip `wordcaptions` por cada clip de vídeo, con grupos de 2–4 palabras y la palabra activa resaltada. Sustituye los subtítulos por palabra que ya tuvieran. Hazlo DESPUÉS de cortar silencios o recortar. `style` acepta las props del tipo wordcaptions (maxPalabras, tamano, mayusculas, colorActivo, fondo, resalte…). Devuelve también el texto transcrito.",
    inputSchema: {
      id: projectId,
      sceneId,
      clipIds: z.array(z.string()).optional().describe("Solo estos clips de vídeo; por defecto todos los de la escena"),
      style: z.record(z.string(), z.unknown()).optional(),
      track: z.number().int().min(2).optional().describe("Pista de los subtítulos (3 por defecto)"),
    },
  },
  async ({ id, ...body }) => textResult(await apiJson(`/api/projects/${encodeURIComponent(id)}/captions`, { method: "POST", body: JSON.stringify(body) })),
);

server.registerTool(
  "aieditor_remove_silences",
  {
    description: "Quita los silencios de los vídeos de una escena (ffmpeg, sin IA): parte cada vídeo en los tramos con voz y desplaza el resto de clips para que sigan sincronizados. Devuelve cuántos cortes hizo y cuántos segundos quitó.",
    inputSchema: {
      id: projectId,
      sceneId,
      clipIds: z.array(z.string()).optional(),
      noiseDb: z.number().max(0).optional().describe("Umbral de silencio en dB (−30 por defecto; más negativo = más estricto)"),
      minSilenceSec: z.number().min(0.1).optional().describe("Duración mínima de un silencio para cortarlo (0,5 s por defecto)"),
    },
  },
  async ({ id, ...body }) => textResult(await apiJson(`/api/projects/${encodeURIComponent(id)}/remove-silences`, { method: "POST", body: JSON.stringify(body) })),
);

server.registerTool(
  "aieditor_music_beats",
  {
    description: "Tempo (BPM) y golpes de una pista de audio del proyecto (pasa la `url` del asset o el `src` del clip de audio). Sirve para colocar cortes, entradas y efectos al ritmo: suma el segundo de inicio del clip de música a cada golpe para obtener el tiempo en la timeline. `confidence` baja indica música sin pulso claro.",
    inputSchema: { url: z.string().describe("URL del audio (/project-assets/…, /user-assets/…)") },
  },
  async ({ url }) => textResult(await apiJson("/api/music/beats", { method: "POST", body: JSON.stringify({ url }) })),
);

server.registerTool(
  "aieditor_generar_bloques",
  {
    description: "Genera bloques de timeline con Claude a partir de transcripción o brief. Usa bookmarks como anclas temporales.",
    inputSchema: {
      transcripcion: z.string().optional().describe("Texto transcrito del vídeo"),
      brief: z.string().optional().describe("Brief creativo si no hay transcripción"),
      duracionSeg: z.number().optional().describe("Duración objetivo en segundos"),
      bookmarks: z.array(bookmarkSchema).optional().describe("Marcadores del proyecto (frame @ 30fps)"),
      sceneContext: z.object({
        sceneId: z.string().optional(),
        sceneName: z.string().optional(),
        sceneIndex: z.number().optional(),
        sceneCount: z.number().optional(),
      }).optional().describe("Contexto de escena activa"),
    },
  },
  async (body) => textResult(await apiJson("/api/generar-bloques", { method: "POST", body: JSON.stringify(body) })),
);

server.registerTool(
  "aieditor_render_batch",
  {
    description: "Exporta varios proyectos a MP4 en ~/AIEditor/renders/ (headless, secuencial). Respuesta JSON al finalizar.",
    inputSchema: {
      projectIds: z.array(z.string()).min(1).max(20).describe("IDs de proyectos a exportar"),
    },
  },
  async ({ projectIds }) => textResult(await apiJson("/api/render-batch", {
    method: "POST",
    body: JSON.stringify({ projectIds }),
  })),
);

server.registerTool(
  "aieditor_render_batch_stream",
  {
    description: "Igual que render_batch pero vía SSE interno — devuelve resumen con progreso por proyecto (para scripts largos).",
    inputSchema: {
      projectIds: z.array(z.string()).min(1).max(20).describe("IDs de proyectos a exportar"),
    },
  },
  async ({ projectIds }) => {
    const res = await fetch(`${API_BASE}/api/render-batch-stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectIds }),
    });
    if (!res.ok || !res.body) {
      throw new Error(`${res.status}: batch stream failed`);
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let lastDone: unknown = null;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = JSON.parse(line.slice(5).trim()) as Record<string, unknown>;
        if (payload.error) throw new Error(String(payload.error));
        if (payload.done) lastDone = payload;
      }
    }
    return textResult(lastDone ?? { ok: 0, results: [] });
  },
);

server.registerTool(
  "aieditor_montar_proyecto",
  {
    description: "Monta un proyecto completo (vídeo + overlays) con IA a partir de transcripción.",
    inputSchema: {
      transcripcion: z.string().describe("Transcripción del vídeo principal"),
      duracionSeg: z.number().optional(),
      estilo: z.string().optional().describe("Estilo visual o tono"),
      bookmarks: z.array(bookmarkSchema).optional().describe("Marcadores temporales"),
      sceneContext: z.object({
        sceneId: z.string().optional(),
        sceneName: z.string().optional(),
      }).optional(),
    },
  },
  async (body) => textResult(await apiJson("/api/montar-proyecto", { method: "POST", body: JSON.stringify(body) })),
);

server.registerTool(
  "aieditor_list_elements",
  {
    description: "Lista Element Packs del sistema y del usuario.",
  },
  async () => textResult(await apiJson("/api/elements")),
);

server.registerTool(
  "aieditor_list_assets",
  {
    description: "Lista assets (vídeo, imagen o audio) con la `url` que hay que pasar a la operación addMediaClip. Indica `projectId` para los assets de ese proyecto.",
    inputSchema: {
      type: z.enum(["video", "image", "audio"]).describe("Tipo de asset"),
      projectId: z.string().optional().describe("ID del proyecto; sin él, los del proyecto abierto en el editor"),
    },
  },
  async ({ type, projectId }) => textResult(await apiJson(
    `/api/assets?type=${encodeURIComponent(type)}${projectId ? `&projectId=${encodeURIComponent(projectId)}` : ""}`,
  )),
);

server.registerTool(
  "aieditor_import_url",
  {
    description: "Trae un vídeo, imagen o audio desde un enlace y lo guarda en los assets del proyecto. Acepta archivos directos (.mp4, .mov, .jpg, .mp3…) y páginas de vídeo (YouTube, LinkedIn, Vimeo, X, Drive…) si yt-dlp está instalado. Devuelve la `url` que hay que pasar a addMediaClip. Solo enlaces http/https a direcciones públicas; máximo ~4 min de descarga.",
    inputSchema: {
      url: z.string().url().describe("Enlace al archivo o a la página del vídeo"),
      type: z.enum(["video", "image", "audio"]).optional().describe("Tipo de asset; vídeo por defecto"),
      projectId: z.string().optional().describe("ID del proyecto; sin él, el proyecto abierto en el editor"),
    },
  },
  async (body) => textResult(await apiJson("/api/assets/import-url", {
    method: "POST",
    body: JSON.stringify(body),
  })),
);

server.registerTool(
  "aieditor_heygen_avatars",
  {
    description: "Lista los avatares de HeyGen disponibles (id, nombre, voz propia). El `id` es el `avatarId` de aieditor_heygen_avatar. Requiere la API key de HeyGen en Ajustes.",
    inputSchema: {
      ownership: z.enum(["private", "public"]).optional().describe("private = los de la cuenta (por defecto); public = los de HeyGen"),
      token: z.string().optional().describe("Cursor `nextToken` de la página anterior"),
    },
  },
  async ({ ownership, token }) => textResult(await apiJson(
    `/api/heygen/avatars?ownership=${ownership ?? "private"}${token ? `&token=${encodeURIComponent(token)}` : ""}`,
  )),
);

server.registerTool(
  "aieditor_heygen_voices",
  {
    description: "Lista voces de HeyGen (id, nombre, idioma, género) para aieditor_heygen_avatar.",
    inputSchema: {
      type: z.enum(["private", "public"]).optional().describe("private = voces clonadas de la cuenta; public por defecto"),
      language: z.string().optional().describe("Idioma en inglés, p. ej. Spanish, English (solo voces públicas)"),
      token: z.string().optional().describe("Cursor `nextToken` de la página anterior"),
    },
  },
  async ({ type, language, token }) => textResult(await apiJson(
    `/api/heygen/voices?type=${type ?? "public"}${language ? `&language=${encodeURIComponent(language)}` : ""}${token ? `&token=${encodeURIComponent(token)}` : ""}`,
  )),
);

server.registerTool(
  "aieditor_heygen_avatar",
  {
    description: "Genera con HeyGen un vídeo de un avatar diciendo `script` y lo guarda en los assets del proyecto. GASTA SALDO de HeyGen (se cobra por segundo generado; confirma con el usuario antes) y tarda de uno a varios minutos. Devuelve `assetUrl` para la operación addMediaClip. Si la llamada se corta, el vídeo sigue generándose: recupéralo con aieditor_heygen_resume y el `videoId` (no lo generes otra vez).",
    inputSchema: {
      script: z.string().min(1).describe("Texto exacto que dirá el avatar"),
      avatarId: z.string().describe("id de aieditor_heygen_avatars"),
      voiceId: z.string().describe("id de aieditor_heygen_voices, o el defaultVoiceId del avatar"),
      aspectRatio: z.enum(["16:9", "9:16", "1:1", "4:5", "5:4"]).optional().describe("Usa el formato del proyecto"),
      resolution: z.enum(["720p", "1080p", "4k"]).optional(),
      speed: z.number().min(0.5).max(1.5).optional().describe("Velocidad de la voz (1 por defecto)"),
      engine: z.enum(["avatar_iii", "avatar_iv", "avatar_v"]).optional().describe("Motor. Indica siempre avatar_iii salvo que el usuario pida otro: sin motor HeyGen usa avatar_iv, varias veces más caro"),
      backgroundColor: z.string().optional().describe("Fondo liso en hex (#RRGGBB); sin él, el fondo del avatar"),
      projectId: z.string().optional().describe("Proyecto donde guardar el vídeo; sin él, el abierto en el editor"),
    },
  },
  async (body) => textResult(await apiSseResult("/api/heygen/avatar", body)),
);

server.registerTool(
  "aieditor_heygen_resume",
  {
    description: "Recupera un avatar de HeyGen ya encargado (por su `videoId`) y lo guarda en los assets del proyecto, sin volver a gastar créditos.",
    inputSchema: {
      videoId: z.string(),
      projectId: z.string().optional(),
    },
  },
  async (body) => textResult(await apiSseResult("/api/heygen/resume", body)),
);

const transport = new StdioServerTransport();

async function main() {
  await server.connect(transport);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
