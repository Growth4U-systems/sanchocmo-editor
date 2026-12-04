---
name: "carruseles-animados"
description: "Hacer carruseles de Instagram/LinkedIn animados (1080x1350, HTML a PNG y MP4) para cualquier marca: estructura, identidad de marca, tipografías y animaciones. Úsala junto a mi-gusto y aprendizaje-continuo."
---

# Carruseles animados para cualquier marca

Skill general para cualquier marca. Cada slide es HTML a 1080×1350 que se anima sola: los títulos entran palabra a palabra, los iconos se dibujan, las interfaces se usan con un cursor y los números cuentan. Se entrega como vista previa navegable, como PNG (una imagen por slide) y como MP4 de 6 s por slide, porque Instagram admite vídeo dentro del carrusel.

## 1 · Antes de diseñar: el brief (pregunta solo lo que falte)
- **Marca**: logo (SVG o PNG, versión clara y oscura), 3–6 colores con su papel (fondo, tinta, principal, secundario, acento), tipografías, tono de voz y lo que nunca se hace. Si ya existe un kit guardado de la marca (en `marca/` o en la sección 0 de `mi-gusto`), úsalo sin preguntar.
- Si la marca aún no tiene kit, usa la plantilla neutra y guarda el kit en cuanto llegue (sección 0 de `mi-gusto` y un bloque `:root` propio en `marca/<marca>.css`).
- **Pieza**: tema, público, objetivo (guardar, comentar, clic, venta) y CTA exacto. Si hay palabra clave para comentar («Comenta AGENTE»), va tal cual.
- **Referencias**: si pasan carruseles que les gustan, saca el patrón (gancho, ritmo, recursos visuales) antes de escribir.

## 2 · Estructurar la información (lo más importante)
- **6 a 10 slides**. Una idea por slide. **Máximo 30 palabras** por slide; si algo se puede dibujar o enseñar en una interfaz, no se escribe.
- Slide 1 = **gancho**: problema concreto, cifra que duela, promesa o historia («Érase una vez…»). Nada de títulos genéricos ni nombres que el público no conoce (una mascota, un producto interno).
- Última slide = **CTA**: una sola acción, grande (comentar palabra clave, guardar, reservar). Si hay evento: fecha, hora y formato en una «entrada».
- Arcos que funcionan:
  - **Problema → por qué pasa → solución en pasos → resultado → CTA**.
  - **Tutorial con interfaz**: «Paso 1 · Abre X», «Paso 2 · Escribe…», con la app recreada y un cursor que hace clic.
  - **Antes / ahora**: lo viejo en gris y tachado; lo nuevo en una losa de color que barre la slide.
  - **Fábula por capítulos**: protagonista con un problema, cada «maestro» enseña una lección, estreno y moraleja.
  - **Metáfora sostenida**: un mundo entero (banda de rock: cantante = coordinador, setlist = tareas, backstage = memoria, productor = tú decides). Toda la pieza habla ese idioma.
- Cada slide tiene tres zonas fijas: arriba etiqueta mono y `02 / 08`; en medio la idea; abajo logo o «Desliza →». La barra de progreso de abajo avanza slide a slide.
- Español de España, tú a tú, frases cortas, cifras concretas. Si una cifra es de ejemplo (likes, ahorro), dilo al entregar.

## 3 · Identidad visual
- **Tokens primero**: todo color y fuente sale del bloque `:root` de la plantilla (sección MARCA). Cambiar de marca = cambiar ese bloque y el logo.
- **Tipografía en cuatro papeles** (con fuentes de Google Fonts o las de la marca en @font-face):
  - **Golpe** (`.G`): condensada en MAYÚSCULAS a 150–230 px, por ejemplo Anton, Bebas o la display de la marca. La palabra clave va en color de marca o en degradado (`.grad`).
  - **Titular** (`.T`): sans 900 a 56–76 px para la frase que entra antes del golpe («Tu funnel pierde»).
  - **Acento** (`.S`): serif cursiva, como mucho una vez por slide («de los leads», «a la vez»). Alternativa rockera: rotulador (Permanent Marker).
  - **Mono** (`.M`): etiquetas, numeración, datos técnicos.
  - Cuerpo a 34–40 px, nunca menos de 28 px en el móvil.
- **Tres modos de fondo** (se elige uno por pieza y se puede alternar en slides clave):
  - **Claro estilo Apple**: blanco con 2–3 `.mancha` difuminadas en los tonos suaves de la marca, que respiran.
  - **Noche / concierto** (`.noche`): casi negro, `.foco` de escenario que barren, `.grano` de fotocopia, texto en eco (`.eco`). Para piezas «más molonas».
  - **Sólido**: color de marca a sangre, solo para el CTA o los separadores.
- Tarjetas (`.card`) solo para agrupar; iconos de línea de 6–7 px con un relleno de color de marca.
- Recrear interfaces (`.ventana` con barra de navegador) cuando se explica una herramienta: es lo que más retiene. Hazlas fieles pero simplificadas y avisa de que son aproximadas; si hay captura real, cópiala.
- Mascota o personaje: opcional. Si la hay, cada aparición tiene su accesorio, su entrada y su bucle (nunca dos iguales en la misma pieza) y no se nombra en el gancho.

## 4 · Animación: cómo y cuándo
- **Coreografía de cada slide** (todo lo importante entra en unos 3 s; luego solo bucles suaves):
  1. Fondo y losas (0–0,3 s).
  2. Título pieza a pieza con `.w`/`.wi`, separadas 0,15–0,25 s.
  3. Ilustración: primero el trazo (`.draw` con `pathLength="1"`), luego el relleno (`.fill`) y al final los detalles con rebote (`.pop`).
  4. Tarjetas escalonadas (`.entra`, 0,2–0,3 s entre ellas).
  5. Bucles: `.flota`, `.gira`, `.late`, ecualizador `.eq` y focos.
- **Los iconos cuentan el texto**: si dice «pierde leads», el embudo se dibuja y gotea. Una transformación (lo tachado que pasa a verde, el dato que se anonimiza) vale más que una frase.
- **Micro-historias de interfaz**:
  - Texto que se teclea (`.teclea` con `--n` letras y `--w` ancho).
  - Cursor en dos tramos (`.cursor` con `--x0/--y0 → --x1/--y1 → --x2/--y2`, `--ta`, `--tb`) y onda de clic (`.clic`).
  - Cambio de pantalla (`.sale` en la vieja, `.fill` en la nueva).
  - Contadores que suben (`.cuenta` con `--fin`) y barras que se llenan (`.llena` con `--a`).
- Variables de cada motor: `--t` (retardo) y `--d` (duración). Respeta `prefers-reduced-motion`.
- Las animaciones se reinician al entrar en cada slide (`display:none → block`), así que la vista previa se ve como el vídeo.

## 5 · Producción
1. Copia `plantillas/carrusel/carrusel.html` a `proyectos/<pieza>/carrusel.html` (si no existe la carpeta `plantillas/`, usa la copia que va dentro de esta skill, en `plantilla/`). Logos en `proyectos/<pieza>/img/`.
2. Rellena el bloque MARCA (`:root`), escribe las slides copiando los patrones de la plantilla (portada con gráfico, demo de interfaz, CTA con eco y estampa) y borra lo que no uses.
3. `node plantillas/exportar.js proyectos/<pieza>/carrusel.html` saca un PNG por slide en `png/` (fotograma en t = 5,6 s; cámbialo con la variable `T_PNG`). Junta los PNG en una hoja de contactos y revísala entera:
   - Ningún título se sale del lienzo: usa `white-space:nowrap` y baja el tamaño (las palabras largas en Anton a 150–170 px).
   - Nada pisa el texto: estrellas, personajes, burbujas, cursores y avisos van a 40 px como mínimo.
   - Las tildes en MAYÚSCULAS no chocan: interlineado 0,95–1.
   - En modo noche el texto es claro (la clase `.noche` cambia los tokens y `.slide` los aplica).
   - El PNG final muestra el estado terminado de cada demo.
4. `node plantillas/exportar.js proyectos/<pieza>/carrusel.html --video 6 30` saca un MP4 por slide en `mp4/` (tarda 1–2 min por slide). Con `--video 6 30 3` solo exporta la slide 3. Con `--pdf` saca además un PDF con todas (útil para LinkedIn, que admite carruseles en PDF).
5. Para enseñarlo: abrir `carrusel.html` en el navegador (flechas o clic para pasar slides).
6. Entrega: carpeta `png/`, carpeta `mp4/` y, si se pidió, el PDF. Avisa de qué datos son de ejemplo.

## 6 · Errores que ya se cometieron (no repetir)
- Gancho con el nombre de una mascota o un término que el público no conoce.
- Títulos de dos palabras que saltan a dos líneas sin querer o se salen por la derecha.
- Personaje encima del título; estrellas encima del subtítulo; aviso («✓ creado») tapando un formulario.
- Texto oscuro sobre fondo negro por heredar el color del `body`.
- CTA genérico («Guarda este post») cuando la marca tenía un CTA concreto.
- Demasiado texto en la ventana de interfaz: con 2 mensajes y un resultado basta.
- Título que se sale del lienzo o se parte en dos líneas sin querer.

## 7 · Registro de correcciones (añadir siempre)
- (vacío)
