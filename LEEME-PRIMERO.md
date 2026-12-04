# AI Editor · Guía de instalación y uso

Este repositorio es un estudio para hacer **infografías, carruseles, presentaciones animadas, vídeos y animaciones** hablando con Claude. Tú le cuentas lo que quieres y él lo diseña, lo anima y te lo exporta en PNG, MP4, GIF o PDF. Además, aprende de cada corrección que le hagas, así que cada vez te entenderá mejor.

Lee esta guía una vez de arriba abajo. La instalación lleva unos 20–30 minutos y solo se hace una vez.

---

## 1. Qué hay en esta carpeta

| Carpeta o archivo | Para qué sirve |
|---|---|
| `LEEME-PRIMERO.md` | Esta guía. |
| `COMO-PEDIR.md` | Cómo hacer encargos para que salgan bien a la primera. |
| `CLAUDE.md` | Instrucciones que Claude lee solo al empezar. No hace falta tocarlo. |
| `.claude/skills/` | Las **skills**: el «saber hacer» de Claude (tu gusto, cómo aprender, cómo hacer cada formato). |
| `plantillas/` | Plantillas animadas de carrusel, presentación e infografía, y los programas que las exportan. |
| `editor/` | **AIEditor**, un editor de vídeo tipo CapCut con IA que se abre en el navegador. |
| `proyectos/` | Aquí se guarda todo lo que hagas, una carpeta por pieza. |
| `referencias/` | Aquí guardas los vídeos o imágenes que quieras que Claude copie. |
| `marca/` | Aquí van tu logo, tus fuentes y tu guía de marca. |

> En Mac, las carpetas que empiezan por punto (`.claude`) están ocultas. Para verlas en Finder pulsa `Cmd + Mayús + .`

---

## 2. Qué necesitas

- Un ordenador con **Windows 10/11** o **macOS** y unos 3 GB libres.
- Una cuenta de **Claude Pro o Max** (claude.ai). Claude Code va incluido en esos planes.
- Conexión a internet para instalar.

---

## 3. Instalación paso a paso

### Paso 1 · Coloca la carpeta

Clona el repositorio en tus Documentos: `git clone https://github.com/Growth4U-systems/sanchocmo-editor.git ai-editor` (o descárgalo como zip desde GitHub y descomprímelo). Quedará la carpeta `ai-editor`. Evita ponerla dentro de OneDrive o iCloud Drive: la sincronización ralentiza mucho la instalación.

### Paso 2 · Abre una terminal en esa carpeta

- **Windows:** abre la carpeta en el Explorador, haz clic derecho en un hueco vacío → **Abrir en Terminal**.
- **Mac:** en Finder, clic derecho sobre la carpeta → **Servicios** → **Nuevo Terminal en la carpeta**. (Si no aparece: Ajustes del Sistema → Teclado → Funciones rápidas → Servicios → activa «Nuevo Terminal en la carpeta».)

La terminal es una ventana donde se escriben órdenes. Copia cada orden de esta guía, pégala y pulsa Intro.

### Paso 3 · Instala las herramientas (una vez)

**En Windows** (pega estas líneas una a una; si te pide permiso, acepta):

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Git.Git
winget install Python.Python.3.12
```

Cierra la terminal y ábrela otra vez (Paso 2) para que las reconozca.

**En Mac:** primero instala Homebrew (el instalador de programas del Mac) pegando esto y siguiendo lo que diga:

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
```

Después:

```bash
brew install node ffmpeg git python
```

Comprueba que todo está (cada orden debe responder con un número de versión):

```bash
node -v
ffmpeg -version
```

`node -v` tiene que decir v20 o más.

| Herramienta | Para qué |
|---|---|
| Node.js | Hace funcionar el editor, las plantillas y Remotion (el motor de vídeo). |
| ffmpeg | Corta, une y convierte vídeo y audio. Imprescindible. |
| Git | Claude Code lo necesita en Windows. |
| Python | Opcional: Claude lo usa para análisis de audio y tareas sueltas. |

### Paso 4 · Instala Claude Code

**Windows** (en PowerShell, que es lo que abre «Abrir en Terminal»):

```powershell
irm https://claude.ai/install.ps1 | iex
```

**Mac:**

```bash
curl -fsSL https://claude.ai/install.sh | bash
```

Cierra y vuelve a abrir la terminal en la carpeta. Si en algún momento estas órdenes cambian, la guía oficial está en https://code.claude.com/docs (apartado de instalación).

> Alternativa sin terminal: la **app de escritorio de Claude** (claude.ai/download) tiene una pestaña **Code** donde puedes elegir esta carpeta y trabajar igual. Las órdenes de los pasos 5 y 6 se las puedes pedir a Claude allí mismo: «Instala lo que haga falta en esta carpeta».

### Paso 5 · Instala las dependencias del estudio

Con la terminal en la carpeta `ai-editor`:

```bash
npm install
npx playwright install chromium
cd editor
npm install
cd ..
```

Tarda unos minutos. Los avisos amarillos (`warn`) son normales; solo importan los errores rojos (`ERR!`).

### Paso 6 · Arranca Claude

```bash
claude
```

La primera vez te pedirá iniciar sesión con tu cuenta de Claude en el navegador. Después te preguntará si confías en esta carpeta: di que sí. Si te pregunta por el servidor MCP «aieditor», acéptalo (sirve para que Claude maneje el editor de vídeo).

Para comprobar que todo funciona, escríbele:

> ¿Qué skills tienes cargadas? Después hazme un carrusel de prueba de 3 slides sobre «3 trucos para usar ChatGPT» y expórtalo en PNG.

Debería nombrar `mi-gusto`, `aprendizaje-continuo`, `carruseles-animados`, etc., y dejarte las imágenes en `proyectos/`.

---

## 4. El editor de vídeo (AIEditor)

Para vídeos grabados (una persona hablando, un tutorial, un reel) usa el editor:

```bash
cd editor
npm run dev
```

Se abre en el navegador en **http://localhost:3000**. Deja esa terminal abierta mientras lo uses (para cerrarlo: `Ctrl + C`).

La primera vez te pide:

1. **Carpeta de trabajo** (por defecto `AIEditor` en tu carpeta de usuario): ahí guarda proyectos, vídeos y renders.
2. **Proveedor de IA**: elige **Claude Code (local)**, que usa tu suscripción sin API key. También puedes poner una API key de Anthropic u OpenAI si la tienes.

Lo básico: **➕ Añadir** para subir vídeos → **Subtítulos → Transcribir** (Whisper local, sin coste) → **✨ IA → Chat** para pedir cambios en lenguaje normal («quita los silencios largos y pon un título al principio») → **Exportar**. Guía completa en `editor/docs/uso-rapido.md`.

También puedes pedírselo todo a Claude desde la terminal («Monta este vídeo en el editor, ponle subtítulos y quita los silencios»): con el editor arrancado, Claude lo maneja por ti.

> La transcripción automática funciona en Windows y en Mac con chip Apple (M1 o posterior).

---

## 5. Las skills

Las skills son fichas de instrucciones que Claude lee solo cuando hacen falta. Están en `.claude/skills/` y se cargan al abrir Claude en esta carpeta.

| Skill | Qué hace |
|---|---|
| `mi-gusto` | **Tu gusto**: estilo visual, tipografías, colores, ritmo, música, cómo te gusta trabajar. Viene con un gusto de partida ya probado: **cámbialo a tu medida**. Arriba del todo hay un hueco para tu marca. |
| `aprendizaje-continuo` | Hace que Claude apunte solo cada corrección («el título se lee mal»), cada elogio («me encanta cómo entra») y cada referencia, en la skill que toque. Así no repites nada dos veces. |
| `carruseles-animados` | Carruseles de Instagram y LinkedIn (1080×1350) con animación, en PNG, MP4 y PDF. |
| `presentaciones-animadas` | Presentaciones 16:9 en HTML (se presentan desde el navegador) exportables a PDF y vídeo. |
| `infografias-animadas` | Infografías estáticas o animadas, en PNG, MP4 y GIF. |
| `video-motion` | Vídeos con motion graphics, reels, promos y vídeos de alguien hablando. |
| `remotion-best-practices` | Manual oficial de Remotion (el motor de vídeo). No viene en el repo: se instala con `npx skills add remotion-dev/skills`. |
| `animejs` | Manual de Anime.js para animaciones web. Claude lo usa por dentro. |
| `aieditor` | Cómo está hecho el editor, por si hay que tocarlo. |

### Cómo personalizar tu gusto

Lo más fácil es pedírselo a Claude:

> Abre la skill mi-gusto. Quita lo de la música de stories, añade que me encantan los colores pastel y que odio el amarillo. Mi marca es «X»: colores #…, tipografías …, el logo está en la carpeta marca.

O ábrela tú con cualquier editor de texto (`.claude/skills/mi-gusto/SKILL.md`) y escribe en español normal. No hay formato especial que respetar, salvo las tres primeras líneas entre `---`, que no hay que borrar.

### Si usas la app de Claude (claude.ai o la de escritorio) en vez de la terminal

En la carpeta `skills-para-la-app-de-claude/` tienes cada skill en un `.zip`. Súbelas en **Ajustes → Capacidades → Skills → Subir skill**. Ahí no se actualizan solas: cuando Claude te dé una versión nueva de una skill, vuelve a subirla.

---

## 6. Cómo pedir trabajos

Lee `COMO-PEDIR.md`. Lo esencial:

- Di **qué es** (carrusel, presentación, infografía, vídeo), **para qué** y **dónde se publica**.
- Si tienes una referencia, guárdala en `referencias/` y di **qué copiar y en qué segundo**.
- Pide primero un **boceto de 3 fotogramas** en piezas largas.
- Al corregir, di **qué y dónde**: «en la slide 3 el título se sale», «en el segundo 12 el texto dura poco».

---

## 7. Recomendaciones

- **Una conversación por pieza.** Cuando acabes una, escribe `/clear` (o abre Claude de nuevo) para empezar la siguiente limpia. Lo aprendido no se pierde: está en las skills.
- **Rellena tu marca cuanto antes** (sección 0 de `mi-gusto`). Es lo que más mejora los resultados.
- **Guarda las referencias en la carpeta**, no mandes enlaces de Instagram o TikTok: Claude no puede abrirlos.
- **Revisa en el móvil** lo que vaya a redes: pasa el PNG o el MP4 a tu teléfono antes de publicar.
- **Deja que Claude se equivoque barato:** mejor 3 fotogramas de prueba que un vídeo entero de 10 minutos de render.
- **Haz copias de seguridad** de `.claude/skills/` y de `proyectos/` de vez en cuando (por ejemplo, comprimiéndolas en tu nube). Ahí está todo tu trabajo y todo lo que Claude ha aprendido de ti.
- **Música y fotos con licencia:** Pixabay y Pexels son gratis; Artlist o Epidemic Sound requieren cuenta de pago activa. Nunca uses canciones de una cuenta cancelada.
- **Remotion** (el motor de vídeo) es gratis para personas y empresas de hasta 3 personas. Si lo usas para una empresa más grande, necesita licencia (remotion.pro).
- **Vídeos 4K** tardan mucho en renderizar. Pide primero en 1080 y el 4K solo para la versión final.

---

## 8. Problemas frecuentes

| Qué pasa | Solución |
|---|---|
| `node` o `ffmpeg` «no se reconoce» | Cierra y vuelve a abrir la terminal. Si sigue, reinstala con el Paso 3. |
| El exportador dice que falta Chromium | `npx playwright install chromium` en la carpeta `ai-editor`. |
| `npm run dev` dice que el puerto está ocupado | Ya tienes el editor abierto en otra terminal: ciérrala o usa esa. |
| Claude no ve las skills | Asegúrate de abrir `claude` dentro de la carpeta `ai-editor` (no dentro de `editor/`). |
| El vídeo exportado se ve borroso | Pide a Claude «exporta en máxima calidad, crf 14». |
| Algo raro que no entiendes | Pégale el error a Claude tal cual: «Me sale esto, arréglalo». |

---

## 9. Créditos

- **AIEditor**: editor de código abierto (licencia MIT, ver `editor/LICENSE`).
- **Remotion** (remotion.dev), **Playwright**, **ffmpeg**, **Anime.js**.
- Skills de Remotion: remotion-dev/skills. Skill de Anime.js: BowTiedSwan/animejs-skills (MIT).
- Iconos de la infografía de ejemplo: lobe-icons y simple-icons (MIT/CC0).
- Gusto de partida: reglas de edición afinadas con Claude durante meses de producción de vídeo.
