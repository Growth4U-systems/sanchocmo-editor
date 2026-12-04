# AIEditor

Editor de vídeo **local-first con IA**, construido sobre [Remotion](https://remotion.dev). Estilo CapCut, sin nube: tus vídeos, proyectos y API keys se quedan en tu ordenador.

Trae tu propio LLM: **Claude, OpenAI, o cualquier endpoint OpenAI-compatible** (Ollama, LM Studio, OpenRouter, Groq, DeepSeek, Mistral, Gemini…).

- ✂️ Timeline multipista con 30+ bloques gráficos animados (títulos, listas, CTAs, gráficas, badges, HTML libre…)
- 🤖 IA integrada: montaje automático desde tus vídeos, gráficos sincronizados con la transcripción, elementos reutilizables, chat-agente que edita la timeline, sugerencias del "director"
- 🎙 Subtítulos con **Whisper local** (sin API key)
- 🧑‍💼 Avatares que hablan con tu cuenta de **HeyGen** (opcional)
- 🎨 Marca configurable (nombre, logo, colores) aplicada a intro/outro/marca de agua y a lo que genera la IA
- 🎬 Export MP4 con render server-side de Remotion
- 🔌 Servidor MCP opcional para editar proyectos desde Claude Code / Cursor / Claude Desktop

---

## Requisitos

| Herramienta | Versión | Notas |
|---|---|---|
| Node.js | **20+** | https://nodejs.org |
| npm | 9+ | viene con Node |
| ffmpeg | cualquiera reciente | miniaturas, ondas de audio, subtítulos, silencios |
| git | opcional | para clonar y actualizar |

Instalar ffmpeg:

```bash
# macOS
brew install ffmpeg
# Windows
winget install Gyan.FFmpeg      # o: choco install ffmpeg
# Debian / Ubuntu
sudo apt install ffmpeg
```

> **Transcripción local (Whisper):** el binario nativo está disponible en **macOS Apple Silicon y Windows**. En Linux e Intel Mac el editor funciona igual, pero los subtítulos automáticos no estarán disponibles.

---

## Instalación

```bash
git clone https://github.com/Growth4U-systems/sanchocmo-editor.git ai-editor
cd ai-editor/editor
npm install       # instala y comprueba el entorno (Node, ffmpeg)
npm run dev       # UI en http://localhost:3000 · API en :3002
```

No hay que editar ningún archivo: las API keys, la carpeta de trabajo y la marca se configuran desde la propia interfaz. (`.env` existe solo como alternativa opcional para quien prefiera variables de entorno.)

La primera vez el editor te pide:

1. **Carpeta de trabajo** (por defecto `~/AIEditor`): ahí van proyectos, vídeos, renders y `config.json`. Nunca dentro del repo.
2. **Proveedor de IA**: elige uno, pega la key (o la URL de tu servidor local) y pulsa **Probar conexión**.

Puedes cambiarlo todo después en **⚙ Ajustes → IA** y **⚙ Ajustes → Marca**.

### Modo "un solo puerto" (sin Vite)

```bash
npm start        # construye la UI si hace falta y sirve todo en http://localhost:3002
```

---

## Configurar tu LLM

Todo se configura desde **⚙ Ajustes → IA** (o en `.env`; lo guardado en la UI tiene prioridad).

| Proveedor | Qué necesitas | Notas |
|---|---|---|
| **Claude** (Anthropic) | `ANTHROPIC_API_KEY` | Recomendado para montaje y JSON (tool-use nativo) |
| **Claude Code** (local) | CLI `claude` instalado y logueado | Usa tu suscripción Pro/Max, sin API key. Experimental, solo local; sin visión |
| **Codex** (local) | CLI `codex` instalado y logueado | Usa tu sesión de ChatGPT, sin API key. Experimental, solo local; ver [`docs/codex.md`](docs/codex.md) |
| **OpenAI** | `OPENAI_API_KEY` | Texto y visión con GPT |
| **MiniMax** | `MINIMAX_API_KEY` | Una key para texto, visión y vídeo (Hailuo) |
| **Personalizado** (OpenAI-compatible) | URL base + modelo (key opcional) | Ollama, LM Studio, OpenRouter, Groq, DeepSeek, Mistral, Together, xAI, Gemini… |

Los gráficos generados llevan **motion real** (presets, entrada/salida y keyframes editables) y se componen para la resolución del proyecto. El editor nunca cambia de proveedor de texto por su cuenta: si el asignado a una función no está conectado, te avisa para que lo configures.

Ejemplos del proveedor personalizado:

| Servicio | URL base | Modelo de ejemplo | Key |
|---|---|---|---|
| Ollama | `http://localhost:11434/v1` | `llama3.3`, `qwen2.5:14b`, `llava` (visión) | no |
| LM Studio | `http://localhost:1234/v1` | el que tengas cargado | no |
| OpenRouter | `https://openrouter.ai/api/v1` | `anthropic/claude-sonnet-4.5` | sí |
| Groq | `https://api.groq.com/openai/v1` | `llama-3.3-70b-versatile` | sí |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` | sí |
| Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` | sí |

Puedes asignar **proveedor y modelo distintos por función** (montaje, gráficos, elementos, textos, visión). Los modelos locales pequeños funcionan bien para textos y gráficos; para el montaje completo conviene un modelo grande.

Variables `.env` equivalentes: ver [`.env.example`](.env.example).

### Generación de imagen / vídeo (opcional)

- **MiniMax** (texto→vídeo, imagen→vídeo): `MINIMAX_API_KEY`
- **Higgsfield** (texto→imagen, imagen→vídeo): `HIGGSFIELD_CREDENTIALS=KEY_ID:KEY_SECRET`
- **HeyGen** (avatar que dice tu guion, o que sustituye a tu cámara en un vídeo ya grabado): `HEYGEN_API_KEY` — ver [`docs/heygen.md`](docs/heygen.md)

---

## Uso rápido

1. **Nuevo proyecto** → sube un vídeo (o varios) en ➕ Añadir.
2. **Subtítulos** → Transcribir (Whisper local) → generar subtítulos.
3. **IA → Montar proyecto** → *Autopilot* monta el vídeo completo desde un brief. **IA → Añadir a la escena** genera un gráfico y lo coloca en el tramo actual.
4. **IA → Chat** → "recorta la intro a 3 s y añade un CTA al final" → la propuesta se ve en el timeline y el lienzo; marca los cambios que quieras y aplica.
5. **Exportar** → MP4 en `{proyecto}/renders/`.

Guía paso a paso más completa (sin necesitar saber programar): [`docs/uso-rapido.md`](docs/uso-rapido.md).

Documentación técnica detallada en [`docs/`](docs/) (editor, timeline, bloques, IA, servidor, MCP, marca…).

---

## Estructura

```
src/
  compositions/DynamicSequence.tsx   ← composición Remotion que renderiza la timeline
  components/motion/                 ← bloques gráficos (React + Remotion)
  components/brand/                  ← intro / outro / marca de agua (usan tu marca)
  registry/                          ← metadatos de clips, prompts IA, packs de elementos
  editor/                            ← app React del editor (Vite)
server/
  index.ts                           ← API Express (IA, render, proyectos, assets)
  aiProvider.ts · llmConfig.ts       ← capa de proveedores LLM
  transcribeService.ts               ← Whisper local
  mcp.ts                             ← servidor MCP (opcional)
scripts/                             ← install / update / start / tests
docs/                                ← documentación
```

Datos del usuario (fuera del repo):

```
~/AIEditor/
  config.json        ← keys, marca, preferencias (permisos 600)
  projects/<nombre>/ ← project.json + assets/ + renders/
  templates/ elements/ brand/ models/
```

---

## Scripts

```bash
npm run dev            # editor (Vite :3000) + servidor (:3002)
npm start              # un solo proceso sirviendo la UI compilada en :3002
npm run build:editor   # compila la UI a dist-editor/
npm run lint           # eslint + tsc (src, server, scripts)
npm test               # tests unitarios + e2e de API (sin keys reales)
npm run test:e2e:ui    # Playwright (arranca el editor automáticamente)
npm run mcp            # servidor MCP por stdio (requiere npm run dev en paralelo)
npm run update:app     # git pull + npm install si hace falta
```

---

## Seguridad y privacidad

- El servidor escucha solo en `127.0.0.1` (configurable con `HOST`).
- Las keys se guardan en `config.json` de tu carpeta de trabajo con permisos `600`; nunca se envían a ningún sitio salvo al proveedor que configures.
- `.env` está en `.gitignore`.

---

## Contribuir

PRs bienvenidos. Antes de abrir uno: `npm run lint && npm test`.

## Licencia

[MIT](LICENSE)
