---
name: presentaciones-animadas
description: Hacer presentaciones animadas 16:9 (masterclasses, clases, webinars, propuestas, charlas) como un HTML navegable con iconos que se dibujan y títulos cinéticos, exportable a PDF, PNG y MP4. Úsala junto a mi-gusto y aprendizaje-continuo.
---

# Presentaciones animadas 16:9

Una presentación es un único HTML a 1920×1080 que se escala a la ventana. Se pasa de slide con las flechas, el clic o el espacio, y cada slide reinicia sus animaciones al entrar, así que en directo se ve igual que en vídeo. Estilo de partida: fondo blanco luminoso con manchas de color difuminadas, iconos de línea que se dibujan y títulos que entran palabra a palabra (aplica siempre `mi-gusto`).

## Archivos
- Plantilla: `plantillas/presentacion/presentacion.html` (3 slides de muestra: portada, idea con 3 tarjetas, cierre con CTA). Si no está la carpeta `plantillas/`, usa la copia de esta skill en `plantilla/`.
- Exportador: `plantillas/exportar.js` (PNG por slide, PDF con todas, MP4 por slide).
- Los motores de animación y los tokens de marca son los mismos que en `carruseles-animados` (`.w`, `.draw`, `.fill`, `.pop`, `.entra`, `.teclea`, `.cursor`, `.cuenta`, `.llena`…; variables `--t` retardo y `--d` duración).

## Proceso
1. Ordena la información en slides de una sola idea: portada, idea fuerza (antes/ahora), índice o resumen, una slide por bloque y un cierre con CTA. Empieza sin pedir permiso y di qué has supuesto (fechas, precios o cifras de ejemplo).
2. Copia la plantilla a `proyectos/<charla>/presentacion.html`, rellena el bloque MARCA (`:root`) con la marca de la sección 0 de `mi-gusto` y escribe las slides.
3. Revisa: `node plantillas/exportar.js proyectos/<charla>/presentacion.html` y mira los PNG (fotograma a los 5,6 s; también uno a mitad de la entrada con `T_PNG=1`). Busca solapes, tildes que se pisan, texto que toca las tarjetas y lados vacíos. Corrige antes de entregar.
4. Entrega: el HTML (se abre con doble clic y se presenta a pantalla completa con F11), el PDF (`--pdf`) para enviar, y MP4 por slide (`--video 6 30`) si la quieren en vídeo.

## Estilo
- **Fondo:** blanco con 2 o 3 manchas difuminadas (blur ~90 px, opacidad .55) que respiran. En la slide de un bloque, la mancha grande va en el color de ese bloque. El cierre puede ir en el color principal sólido.
- **Tipografía:** condensada en MAYÚSCULAS (Anton) para el golpe, sans 900 (Outfit o Inter) para la frase, como mucho una palabra en serif cursiva (Instrument Serif) en color, una sans legible para subtítulos y mono (JetBrains Mono) para etiquetas y numeración. Entrada palabra a palabra.
- **Poco texto:** el título del bloque y un lema de 4 a 6 palabras a la izquierda. A la derecha, 2 o 3 tarjetas con un icono, un título de 2–3 palabras y un subtítulo de 3–6. Si algo se puede dibujar, no se escribe.
- **Un color por bloque** (p. ej. violeta #7a3cff, azul #3c6dff, naranja #ff8a3d, verde #16b88a, amarillo #f2b300) en las pastillas, los rellenos, la mancha y la barra de progreso. El texto siempre en tinta.
- **Iconos que apoyan lo que se dice:** de línea en tinta con relleno de color. Primero el trazo (`.draw`), después el relleno (`.fill`) y al final los detalles con rebote (`.pop`). Mejor una micro-historia (una cuota que se tacha, un check que se dibuja, un contador que sube) que una frase.
- **Personajes o mascotas (opcional):** si salen varios, nunca iguales: cada uno con su accesorio y su movimiento (saltar, girar, gelatina, caminar de lado, asomar, caer y aplastarse).
- **Ritmo:** todo entra en unos 3 s, escalonado (título → ilustración → tarjetas cada 0,3 s → iconos), y luego solo bucles suaves.
- Márgenes seguros de 128 px a los lados.

## No repetir
- Anton con tilde e interlineado .88 se pisa: usa 0,98–1.
- Nada de guiones de corte en los títulos: reduce el cuerpo o parte la frase en dos líneas a propósito.
- Deja al menos 40 px entre el título y las tarjetas.
- No dejes lados vacíos: en el cierre, pon una tarjeta resumen con checks.
- Un título largo en Anton a 220 px no cabe junto a una tarjeta: pártelo en dos líneas a ~200 px.

## Registro de correcciones (añadir siempre)
- (vacío)
