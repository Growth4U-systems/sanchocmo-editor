# Actualización e instalación

## 1. Primera instalación

```bash
git clone https://github.com/Growth4U-systems/sanchocmo-editor.git ai-editor
cd ai-editor/editor
npm install
npm run dev
```

El editor arranca en `http://localhost:3000` y el servidor IA en `http://localhost:3002`.

### Carpeta de trabajo (primer arranque)

La primera vez, el editor pide **elegir una carpeta de trabajo**. Ahí vivirán todos tus proyectos, plantillas y configuración — **fuera del código**, para que `git pull` no toque nada tuyo.

Opciones en el modal:

- **Usar ubicación recomendada** — por defecto `~/AIEditor`
- **Elegir otra carpeta…** — abre el selector nativo del sistema (macOS / Windows)
- **Ruta manual** — escribe una ruta absoluta si prefieres

La ruta elegida se guarda en `~/.aieditor/launcher.json` (no va en el repo).

Si ya tenías datos en `~/AIEditor` de una versión anterior, el editor los detecta y adopta esa carpeta automáticamente.

## 2. Actualizar

macOS / Linux:
```bash
./update.sh
```

Windows:
```bat
update.bat
```

El script hace `git pull` + `npm install`. **Tu carpeta de trabajo no se toca** — vive fuera del repo y persiste entre actualizaciones.

### Aviso automático en el editor

Al abrir el editor, el servidor comprueba si hay commits nuevos en GitHub (`git fetch origin`). Si los hay, verás un banner con el botón **Actualizar ahora**.

- El botón ejecuta `git pull` + `npm install` si hace falta.
- Al terminar, **reinicia el editor** en la terminal: `Ctrl+C` → `npm run dev`.
- Tus proyectos en la carpeta de trabajo no se tocan.
- También disponible en ⚙ **Ajustes** → Versión del editor.

## 3. Cambiar la carpeta de trabajo

### Desde el editor (recomendado)

1. Pantalla de inicio o barra superior → **⚙ Ajustes**
2. Sección **Carpeta de trabajo** → **Cambiar carpeta…**

También puedes cambiarla en el modal de primer arranque si reinstalas desde cero.

### Desde `.env` (avanzado)

Para fijar la ruta por variable de entorno (tiene prioridad sobre la UI):

```
USER_DATA_DIR=/ruta/personalizada
```

Tras cambiar la variable, **reinicia el servidor** (`npm run ia` o `npm run dev`).

## 4. Estructura de datos

### Carpeta de trabajo (workspace)

```
~/AIEditor/                    ← ejemplo; puede ser cualquier ruta
├── config.json                     # API keys, brand, preferencias
├── .aieditor-projects.json           # índice de proyectos en carpetas externas
├── templates/                      # Plantillas personalizadas del usuario
├── projects/                       # Un subdirectorio por proyecto
│   ├── leccion-modulo-1/
│   │   ├── project.json            # Timeline (clips[]) + metadata
│   │   ├── assets/
│   │   │   ├── videos/
│   │   │   ├── images/
│   │   │   └── audio/
│   │   └── renders/                # MP4 exportados de este proyecto
│   └── pildora-ventas/
│       └── ...
├── assets/                         # Legacy: assets globales de versiones antiguas
│   ├── videos/
│   ├── images/
│   └── audio/
└── renders/                        # Legacy: exports globales antiguos
```

### Carpeta de un proyecto

Cada proyecto es **autocontenido**: timeline, media subida y exportaciones van juntos.

```
projects/mi-video/
├── project.json      # { id, name, clips[], updatedAt }
├── assets/
│   ├── videos/       # Vídeos del panel Assets + generados por IA
│   ├── images/
│   └── audio/
└── renders/          # MP4 al pulsar Exportar
```

Al crear un proyecto puedes:

- Dejar la ubicación por defecto (`{workspace}/projects/{nombre}/`)
- Pulsar **Elegir otra carpeta…** y crear el proyecto en cualquier ruta del disco

Para abrir un proyecto existente en otra ubicación: pantalla de inicio → **Abrir carpeta de proyecto…**

### Qué guarda cada parte

| Ruta | Contenido |
|------|-----------|
| `config.json` | API keys (OpenAI, Anthropic, MiniMax), colores de marca, auto-save |
| `templates/` | Plantillas guardadas desde el panel "Guardar como plantilla" |
| `projects/*/project.json` | Timeline completa (`clips[]`) del proyecto |
| `projects/*/assets/` | Vídeos, imágenes y audio **de ese proyecto** |
| `projects/*/renders/` | Vídeos exportados **de ese proyecto** |
| `assets/` (raíz) | Solo proyectos migrados de versiones antiguas; los nuevos no lo usan |

### Migración automática

Proyectos guardados en el formato antiguo (`projects/<id>.json` plano) se convierten solos a carpetas la primera vez que se abren o listan. No hace falta hacer nada manual.

### Auto-guardado (`.autosave.json`)

Cada proyecto tiene un borrador oculto en su carpeta:

```
projects/mi-video/.autosave.json
```

- Se actualiza cada 30 s mientras editas (si auto-guardado está activo en Ajustes).
- **No aparece** en la lista «Continuar».
- Si cerraste sin guardar y el borrador es más reciente que `project.json`, la pantalla de inicio ofrece **Recuperar**.

Al guardar con ⌘S (o «Guardar»), se escribe `project.json` y se borra el borrador.

### Contenido de `project.json` (v2)

Además de la timeline, se guardan por proyecto:

| Campo | Descripción |
|-------|-------------|
| `version` | `2` — schema actual |
| `clips` | Timeline completa |
| `customElements` | Biblioteca «Mis elementos» de ese proyecto |
| `trackNames` | Nombres personalizados de pistas |
| `renderPresetId` | Formato de exportación (1080p, 9:16, etc.) |

### Vídeos antes de guardar

Si hay clips de vídeo con URL temporal (`blob://`) sin subir al servidor, el guardado manual se bloquea con un aviso. Transcribe o sube el vídeo desde Assets primero.

## 5. Backup

### Backup completo

Copia toda la **carpeta de trabajo** a un disco externo o la nube:

```bash
cp -R ~/AIEditor ~/Backups/AIEditor-$(date +%Y%m%d)
```

Incluye también `~/.aieditor/launcher.json` si quieres conservar qué ruta usa el launcher.

### Backup de un solo proyecto

Copia la carpeta del proyecto (contiene timeline + assets + renders):

```bash
cp -R ~/AIEditor/projects/mi-video ~/Backups/
```

Para restaurar, devuelve la carpeta a `projects/` o ábrela con **Abrir carpeta de proyecto…**

## 6. Limpieza

### Empezar de cero (todos los datos)

```bash
rm -rf ~/AIEditor
rm -rf ~/.aieditor
```

La próxima vez que arranques el editor volverá a pedir la carpeta de trabajo y el wizard de API keys.

### Borrar un solo proyecto

Desde la pantalla de inicio → lista **Continuar** → ✕ en el proyecto.

O elimina manualmente su carpeta en `projects/<nombre>/`.

## 7. Resumen

| Acción | ¿Toca tus proyectos? |
|--------|----------------------|
| `git pull` / `./update.sh` | No |
| `npm install` | No |
| Cambiar código del repo | No |
| Cambiar carpeta de trabajo en Ajustes | Solo si mueves la ruta a propósito |
| Borrar carpeta de trabajo | Sí — pierdes todo |

**Regla práctica:** el repo es el editor; la carpeta de trabajo es tu contenido. Actualiza el código con confianza.
