# Plantillas y Proyectos

> Estructura de carpetas y migración: **`docs/actualizacion.md`**

## Plantillas del sistema

Las plantillas del sistema son conjuntos de clips predefinidos para tres formatos habituales de vídeo formativo (lección, píldora, testimonio). Cargar una plantilla reemplaza todos los clips actuales.

### Lección de Curso (`leccion`)

Para vídeos didácticos de módulos del curso.

```
[0f ─────── 90f] Intro de marca (3s)
[90f ──── 390f ] Vídeo bruto (10s por defecto)
[390f ─── 510f ] Outro de marca (4s)
  └─ Track 1: Watermark (sobre el vídeo)
  └─ Track 2: Título Animado (primeros 4s del vídeo)
```

### Píldora Formativa (`pildora`)

Para clips cortos de redes sociales o micro-contenido.

```
[0f ──── 300f] Vídeo bruto (10s)
  └─ Track 1: Watermark
  └─ Track 2: Título (primeros 3s)
  └─ Track 2: Overlay de concepto (a partir del 40%)
```

### Testimonio (`testimonio`)

Para entrevistas y testimonios de alumnos.

```
[0f ──── 300f] Vídeo bruto (10s)
  └─ Track 1: Watermark
  └─ Track 2: Lower Third (primeros 4s)
  └─ Track 2: Overlay con cita (a partir del 35%)
```

## Plantillas personalizadas

Los usuarios pueden guardar sus propias plantillas desde el editor. Se persisten en `{workspace}/templates/*.json` vía API.

### API
```
GET    /api/templates              → lista de plantillas
POST   /api/templates              → { name, clips }
PUT    /api/templates/:id          → { name?, clips? }
DELETE /api/templates/:id
```

## Export / Import de plantillas (.aieditor)

Desde el topbar:

- **⬇ .aieditor**: exporta la composición actual como archivo JSON
- **⬆ Importar**: importa un `.aieditor` como nueva plantilla

Formato: `{ name: string, clips: Clip[] }` en JSON.

## Proyectos

Cada proyecto es una **carpeta autocontenida** con timeline, assets y renders.

```
projects/mi-video/
├── project.json      # clips, customElements, trackNames, renderPresetId
├── .autosave.json    # borrador (recuperación)
├── assets/
│   ├── videos/
│   ├── images/
│   └── audio/
└── renders/
```

```typescript
// project.json (version 2)
type SavedProject = {
  id: string;
  name: string;
  version?: 2;
  clips: Clip[];
  customElements?: ElementPack[];  // biblioteca «Mis elementos» del proyecto
  trackNames?: Record<number, string>;
  renderPresetId?: string;
  updatedAt: number;
};
```

### Operaciones

| Acción | Efecto |
|--------|--------|
| Guardar (⌘S) | Escribe `project.json`, borra `.autosave.json` |
| Auto-save (30s) | `POST /api/projects/autosave` → `.autosave.json` |
| Abrir | Carga clips + customElements desde carpeta del proyecto |
| Crear | `POST /api/projects/create` — nueva carpeta en `projects/` o ruta elegida |
| Abrir carpeta externa | Pantalla inicio → **Abrir carpeta de proyecto…** |

Pantalla de inicio → lista **Continuar** con proyectos recientes.

### Persistencia

- **Servidor** (fuente de verdad): carpeta del proyecto en `{workspace}/projects/`
- **localStorage** (caché de arranque): evita parpadeo al cargar

Al arrancar: carga localStorage → fetch `/api/projects` para sincronizar.

### Migración automática

Proyectos en formato antiguo (`projects/<id>.json` plano) se convierten a carpetas al abrirse. Ver `docs/actualizacion.md`.

## Auto-save y recuperación

- Timer 30s si `clipsDirtyRef = true` y auto-save activo en Ajustes
- Si `.autosave.json` es más reciente que `project.json`, la pantalla de inicio ofrece **Recuperar**
- Guardar manual bloquea si hay vídeos con `blob://` sin subir al servidor

## Integración con IA

Al analizar el vídeo con IA, los clips de texto se actualizan automáticamente:

| Tipo de clip | Campo actualizado |
|---|---|
| `text` | `props.titulo`, `props.subtitulo` |
| `lowerthird` | `props.nombre` |
| `overlay` | `props.texto` |
| `video` | `props.serverSrc` (URL accesible para render) |

## Element Packs

- **Globales del usuario:** `{workspace}/elements/*.json` — API `/api/elements`
- **Por proyecto:** `customElements[]` en `project.json`
- **Sistema:** `src/elements/systemCatalog.ts`

Guía LLM: `docs/llm-elements.md` · Edición: `docs/elementos.md`
