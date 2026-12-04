# Setup — Instalación y primer arranque

> Documentación completa del sistema: **`docs/SISTEMA.md`**  
> Carpetas de proyecto y actualización: **`docs/actualizacion.md`**

## Requisitos

| Herramienta | Versión mínima |
|---|---|
| Node.js | 20.x LTS o superior (ver `.nvmrc`) |
| npm | 9+ |
| ffmpeg | Instalado en PATH (thumbnails, waveforms, frames para visión) |
| Sistema | macOS, Windows o Linux |

## Clonar e instalar

```bash
git clone https://github.com/Growth4U-systems/sanchocmo-editor.git ai-editor
cd ai-editor/editor
npm install
```

O con el script de instalación, que además comprueba Node y ffmpeg:

```bash
./install.sh      # macOS / Linux
install.bat       # Windows
```

## Variables de entorno (opcional)

Crear `.env` en la raíz (`cp .env.example .env`). Todas son opcionales — también desde ⚙ Ajustes:

```env
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...
MINIMAX_API_KEY=...
HIGGSFIELD_CREDENTIALS=KEY_ID:KEY_SECRET
HEYGEN_API_KEY=...            # Avatares que hablan (docs/heygen.md)
USER_DATA_DIR=                # Vacío = ~/AIEditor
AI_TEXT_PROVIDER=claude       # claude | claude-code | openai | minimax | custom
AI_MEDIA_PROVIDER=minimax     # minimax | higgsfield
AI_MOCK=1                     # Solo tests E2E
```

Whisper es **local** (~465 MB la primera vez, modelo `small`). No usa API key externa.

Prioridad de keys: **⚙ Ajustes (`config.json`) > `.env` > defaults**. Lo que cambies en la UI siempre gana sobre `.env`; los badges de Ajustes → IA indican de dónde sale cada valor.

## Arrancar en desarrollo

```bash
npm run dev
```

- **Editor** → `http://localhost:3000`
- **Servidor IA** → `http://localhost:3002`

El script `predev` libera puertos 3000/3002 si están ocupados.

## Primer arranque — Wizard

Si no existe `config.json` en el workspace, el editor muestra configuración inicial:

1. **Carpeta de trabajo** — por defecto `~/AIEditor` (persiste en `~/.aieditor/launcher.json`)
2. **Proveedor de IA** — elige entre Claude, OpenAI, MiniMax o un endpoint personalizado (Ollama, LM Studio, OpenRouter, Groq…), pega la API key y pulsa **Probar conexión** para validarla antes de continuar.

Puedes saltar y configurar después en ⚙ Ajustes → IA. Guía MiniMax: `docs/minimax.md`.

## Directorio de datos del usuario

```
~/AIEditor/                    (o USER_DATA_DIR / carpeta elegida en wizard)
  config.json         ← API keys, brand, preferences.aiModels
  templates/        ← plantillas personalizadas
  elements/           ← Element Packs guardados por el usuario
  projects/
    mi-proyecto/
      project.json    ← clips, customElements, trackNames
      assets/{videos,images,audio}/
      renders/
      .autosave.json  ← borrador (no aparece en lista)
  assets/             ← legacy (versiones antiguas)
  renders/            ← legacy
  models/             ← modelos Whisper descargados
```

`git pull` **nunca borra** proyectos ni configuración — viven fuera del repo.

Para otra carpeta: wizard de primer arranque, ⚙ Ajustes → Carpeta de trabajo, o `USER_DATA_DIR=/ruta npm run dev`.

## Verificar que todo funciona

1. `http://localhost:3000` → editor carga
2. `http://localhost:3002/api/status` → JSON con `firstRun`, keys, `ffmpeg`, `bundleListo`
3. Subir un vídeo → transcribir (pestaña Subtítulos) → sin error de ffmpeg

## Remotion Studio (opcional)

```bash
npm run studio   # → http://localhost:3001
```

## Scripts disponibles

| Script | Qué hace |
|---|---|
| `npm run dev` | Editor + servidor IA |
| `npm start` | Un solo proceso: UI compilada + servidor en :3002 |
| `npm run ia` | Solo servidor |
| `npm run studio` | Remotion Studio :3001 |
| `npm run build:editor` | Build producción del editor |
| `npm run build` | Remotion bundle |
| `npm run lint` | ESLint + TypeScript |
| `npm test` | Tests unitarios + tests de API |
| `npm run test:e2e` | Tests API (`AI_MOCK=1`) |
| `npm run test:e2e:minimax` | Routing MiniMax M3 (mock) |
| `npm run test:e2e:ui` | Playwright (requiere `test:e2e:install`) |
| `npm run schema:export` | Exporta `schema/clip-types.json` |
| `npm run minimax:probe` | Diagnóstico API MiniMax |

## Problemas frecuentes

**Puerto ocupado** — `npm run dev` ya libera 3000/3002 al arrancar. Si aun así hace falta, en macOS / Linux:
```bash
lsof -ti:3000 | xargs kill -9
lsof -ti:3002 | xargs kill -9
```

**Thumbnails vacíos / error ffmpeg**
```bash
ffmpeg -version
```

**Primer render ~30s** — bundle Remotion compilando en background; siguientes renders son rápidos.

**TypeScript errors**
```bash
npm run lint
```

**Datos perdidos tras `git pull`** — no debería pasar; datos en workspace, no en repo. Ver `docs/actualizacion.md`.
