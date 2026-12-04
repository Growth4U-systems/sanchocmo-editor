# AI Editor

> **English:** AI Editor is an open-source studio to create videos, motion graphics, infographics, carousels and animated presentations by talking to Claude Code. It includes **AIEditor**, a local-first AI video editor that runs in the browser (Remotion + React), HTML animation templates with PNG/MP4/GIF/PDF exporters, and reusable Claude skills. Docs are in Spanish. License: MIT for the whole repository (`LICENSE`); third-party parts keep their own licenses. See the Remotion licensing note below before using it in a company.

Estudio para hacer **vídeos, animaciones, infografías, carruseles y presentaciones animadas** hablando con Claude Code.

- `editor/` — AIEditor: editor de vídeo con IA en el navegador (Remotion + React). Licencia MIT (`editor/LICENSE`).
- `plantillas/` — plantillas HTML animadas (carrusel 1080×1350, presentación 1920×1080, infografía) y sus exportadores a PNG/MP4/GIF/PDF.
- `.claude/skills/` — skills genéricas (gusto editable, aprendizaje continuo, formatos, Anime.js, editor). Versiones en zip para la app de Claude en `skills-para-la-app-de-claude/`.
- `marca/`, `referencias/`, `proyectos/` — vacías: cada equipo pone aquí su marca, sus referencias y sus piezas (los proyectos y referencias no se suben al repo).

Instalación y uso: **[LEEME-PRIMERO.md](LEEME-PRIMERO.md)**.

## Parte de Sancho

Este editor es la parte de código abierto de **Sancho**: cualquiera puede descargarlo, probarlo y adaptarlo a su marca.

## Antes de usarlo

- **Licencia de Remotion.** El motor de vídeo (Remotion) tiene su propia licencia: es gratis para personas, organizaciones sin ánimo de lucro y empresas de hasta 3 personas. Una empresa más grande que lo use necesita su propia licencia de empresa de Remotion (ver [remotion.dev/license](https://www.remotion.dev/license)). La licencia MIT de este repo cubre nuestro código, no la de Remotion.
- **Vídeos descargados de internet.** El editor puede importar vídeos desde una URL. Usa solo material del que tengas derechos o permiso: algunas plataformas prohíben descargar su contenido en sus condiciones de uso, y la responsabilidad es de quien lo descarga.
- **Música, fotos y fuentes** que añadas tú deben tener licencia para el uso que les des. La fuente Hanken Grotesk incluida va con licencia SIL OFL 1.1 (`editor/public/fonts/HankenGrotesk/OFL.txt`).

## Licencia

Todo el repositorio (editor, plantillas, skills y documentación) se publica con licencia **MIT** ([LICENSE](LICENSE)): puedes usarlo, copiarlo, modificarlo y redistribuirlo, manteniendo el aviso de copyright. Las piezas de terceros conservan su propia licencia: la skill de Anime.js (MIT, BowTiedSwan/animejs-skills), los iconos de la infografía de ejemplo (lobe-icons y simple-icons, MIT/CC0), la fuente Hanken Grotesk (SIL OFL 1.1) y Remotion (licencia propia, ver arriba).

## Seguridad

Para avisar de un fallo de seguridad, lee [SECURITY.md](SECURITY.md).

Este repositorio no contiene material de clientes: ni vídeos, ni transcripciones, ni fotos, ni logos o guías de marca de terceros, ni claves.
