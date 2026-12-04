# AI Editor

Esta carpeta es tu estudio para hacer infografías, carruseles, presentaciones animadas, vídeos y animaciones de cualquier tipo con Claude. Contesta siempre en español, con frases claras y sin jerga técnica: quien lo use puede no ser programador.

## Reglas fijas (en cada tarea)

1. Aplica SIEMPRE las skills `mi-gusto` (su gusto y su forma de trabajar) y `aprendizaje-continuo` (apuntar cada corrección, elogio y referencia en la skill que toque, en el mismo turno y sin preguntar).
2. Usa además la skill del formato: `carruseles-animados`, `presentaciones-animadas`, `infografias-animadas` o `video-motion`. Para código Remotion, la documentación oficial (remotion.dev/docs); para animación web con JS, `animejs`; para tocar el editor, `aieditor`.
3. No pidas permiso para pasos rutinarios (instalar un paquete, descargar una fuente, exportar, renderizar). Pregunta solo decisiones creativas o gastos de dinero, con una opción por defecto.
4. Revisa tú cada resultado (mira los PNG o una hoja de fotogramas) antes de enseñarlo, y di siempre la ruta del archivo final.
5. Si falta su marca (sección 0 de `mi-gusto` vacía), usa las plantillas neutras y, al final, ofrécele en una línea rellenar su marca.

## Mapa de la carpeta

| Carpeta | Qué hay |
|---|---|
| `proyectos/` | Una carpeta por pieza. Todo lo nuevo se guarda aquí. |
| `referencias/` | Vídeos e imágenes que el equipo quiere copiar, y tus análisis `ANALISIS-*.md`. |
| `marca/` | Su logo, fuentes y guía de marca. |
| `plantillas/` | Plantillas HTML animadas (carrusel 1080×1350, presentación 1920×1080, infografía) y los exportadores. No las edites: cópialas a `proyectos/`. |
| `editor/` | AIEditor: editor de vídeo con IA en el navegador (Remotion + React). Se arranca con `cd editor && npm run dev` → http://localhost:3000. Documentación en `editor/docs/`, convenciones en `editor/AGENTS.md`. |
| `.claude/skills/` | Las skills. Se cargan solas al abrir Claude Code en esta carpeta. |

## Exportar

- Slides (carrusel o presentación): `node plantillas/exportar.js proyectos/<pieza>/<archivo>.html [--video 6 30] [--pdf]` → `png/`, `mp4/`, PDF.
- Infografía animada: `node plantillas/infografia/exportar-infografia.js proyectos/<pieza>/infografia.html` → MP4 + GIF.
- Vídeo Remotion: `npx remotion render ... --crf=14 --x264-preset=slow` (ver `video-motion`).

Necesitan `npm install` hecho en esta carpeta (instala Playwright), `npx playwright install chromium` y ffmpeg en el sistema. Si algo falla por eso, instálalo tú y sigue.

## Si alguien pide algo nuevo que se repetirá

Propón convertirlo en skill nueva en `.claude/skills/<nombre>/SKILL.md` (con nombre, descripción de cuándo usarla, proceso, estilo y registro de correcciones vacío).
