---
name: mi-gusto
description: Gusto visual y forma de trabajar del equipo para cualquier pieza (vídeo, animación, infografía, carrusel, presentación). Aplícala SIEMPRE antes de diseñar y antes de entregar. Es editable y crece con cada corrección.
---

# Mi gusto (versión editable)

Esta skill dice cómo me gustan las cosas. Claude la aplica en cada pieza desde el primer boceto, y la skill `aprendizaje-continuo` la va ampliando con cada corrección, elogio y referencia.

> **Punto de partida.** Viene con un gusto de partida afinado durante meses de vídeos, reels y presentaciones. Cámbialo todo lo que quieras: borra lo que no compartas, reescribe lo que veas distinto y añade lo tuyo. Si una regla de aquí choca con lo que pides en un encargo, manda el encargo, y Claude te preguntará si quieres cambiar la regla para siempre.

## 0. Mi marca (rellénalo cuando lo tengas)

- Nombre de la marca:
- Colores (hex) y para qué es cada uno: fondo · tinta · principal · secundario · acento
- Tipografías: golpe (titulares grandes) · titular · acento (cursiva) · cuerpo · mono
- Logo (ruta del archivo en `marca/`): versión clara y versión oscura
- Tono de voz: (ej. cercano, tú a tú, español de España, frases cortas)
- Lo que la marca nunca hace:

Mientras esto esté vacío, Claude usa las plantillas neutras y te pregunta solo lo imprescindible.

## 1. Forma de trabajar

- Contestar siempre en español.
- No pedir permiso para pasos rutinarios dentro de lo pedido (descargar fuentes, instalar paquetes, renderizar, copiar archivos). Preguntar solo decisiones creativas de verdad o gastos de dinero, diciendo la opción por defecto y avanzando con ella.
- Piezas grandes: primero la estructura (bloques y qué se ve en cada uno), luego el guion técnico (plano, animación, texto, sonido y segundos de cada parte), y después montar por tramos cortos que reviso.
- Antes de un render largo, enseñar un boceto de 3 fotogramas: apertura, momento fuerte y cierre.
- Cuando digo «todo perfecto menos X», cambiar SOLO X. No tocar nada de lo que ya aprobé.
- Revisar uno mismo cada entrega (hoja de fotogramas y audio) antes de enseñármela, y decirme dónde está el archivo.
- Calidad máxima siempre: 1080 nítido como mínimo (4K si la pieza lo merece), bitrate alto. Nunca entregar solo una versión ligera.

## 2. Gusto visual

- **Luz.** Luminoso y limpio. Caras bien iluminadas. Nada de colores oscuros «de cine» si no lo pido.
- **Fondos.** Nada de fondos negros lisos. Blanco o claro con un degradado suave y 2–3 manchas de color difuminadas que respiran despacio, o un plano real desenfocado y luminoso. El modo noche se reserva para piezas concretas (eventos, algo «más molón»).
- **Nivel motion designer.** La cámara siempre se mueve un poco; las transiciones pasan a través de algo (entrar en la pantalla de un móvil, una tarjeta que se expande, un destello). Nunca cortes secos tipo diapositiva.
- **Una idea por pantalla.** Poco texto. Si algo se puede dibujar o enseñar, no se escribe.
- **Iconos que cuentan lo que se dice.** Iconos de línea (trazo 6–7 px, puntas redondas) con un relleno de color: primero se dibuja el trazo, luego aparece el relleno y al final los detalles con rebote. Mejor una pequeña transformación (algo tachado que pasa a verde, una cifra que sube) que una frase.
- **Interfaces falsas fieles.** Si sale una app (ChatGPT, WhatsApp, Instagram), que se parezca a la de verdad; si hay captura real, copiarla.
- **Dispositivos.** Móviles y navegadores con esquinas redondeadas, un poco inclinados en 3D, con la interfaz real. Lo que crece a pantalla completa crece ya redondeado.
- **Etiquetas flotantes.** Nunca se pisan entre sí ni tapan botones o texto. Comprobar el fotograma con todas ya quietas.
- **Caras.** En círculos, siempre la cara entera (nunca cortada). Si una cara lleva bocadillo, todas lo llevan.
- **Nada de relleno.** Cada plano sale una sola vez; nada de planos puente que repiten algo ya visto.

## 3. Tipografía y texto

- **Títulos cinéticos.** Entran palabra a palabra formando la frase, mezclando tamaños y tipografías: una palabra grande en MAYÚSCULAS condensada (Anton), la siguiente más pequeña en una sans muy gruesa (Outfit 900, Inter 900) y, como mucho una vez, una palabra en serif cursiva (Instrument Serif). Nunca una frase entera en minúscula de golpe.
- **Muy grueso.** Texto principal en blanco (sobre oscuro o foto) o en tinta oscura (sobre claro), lo más grueso posible.
- **Tiempo de lectura.** Cada texto se queda en pantalla lo suficiente para leerlo con calma: 2,5–3 s una frase corta, más si es larga.
- **Fuentes vetadas:** Poppins (se ve antigua). Funcionan: Anton, Unbounded, Outfit, Inter, Figtree, Instrument Serif, DM Serif Display, JetBrains Mono.
- **Tildes en mayúsculas.** Interlineado 0,95–1 para que no choquen. Nada de guiones de corte en títulos: mejor bajar el tamaño.

## 4. Color

- Una palabra clave o la cifra grande en el color principal; el resto en tinta o blanco. No pintar todo del mismo color: variar.
- Colores de acento con poco o ningún halo: el texto siempre nítido.
- Verde neón o lima: solo como acento pequeño; como texto sobre fondos cargados no se lee.
- (Edítalo: colores que me encantan / colores que odio)

## 5. Movimiento y ritmo

- Todo lo importante entra en unos 3 s, escalonado (fondo → título palabra a palabra → ilustración → tarjetas cada 0,2–0,3 s → detalles), y después solo bucles suaves.
- Easing de entrada suave `cubic-bezier(.16,1,.3,1)`; acelerar y frenar tipo promo premium `cubic-bezier(.76,0,.24,1)`; rebote `cubic-bezier(.34,1.56,.64,1)`.
- Zooms suaves en las frases clave (máximo ×1,12, nunca saltos bruscos).
- Momentos cumbre (un grito, confeti, un dato enorme): entrar cerca de la acción y dejar respirar el remate ~2 s antes de cortar.
- Personajes o mascotas: si salen varios, nunca iguales (cada uno con su accesorio, su entrada y su bucle).

## 6. Música y sonido

- Una sola canción por pieza; no empalmar dos pistas. Montar sobre su ritmo: cortes en los golpes, el cierre cae en el golpe final.
- Música con licencia limpia (Pixabay, YouTube Audio Library, Artlist, música generada). Nada de pistas de cuentas canceladas.
- Con voces o testimonios: música MUY baja debajo y las voces subidas.
- Efectos de sonido en cada movimiento: whoosh, impacto, pop, clic.
- Stories de Instagram: sin música, solo efectos (edítalo si no lo compartes).

## 7. Subtítulos y personas hablando

- Todo vídeo en el que habla alguien lleva subtítulos aunque no lo pida: blanco muy grueso, palabra clave en el color principal, 2–3 palabras por bloque, nunca tapando la boca ni la barbilla.
- Cortar silencios largos sin cortar nunca el final de una palabra; sin micro saltos que rompan la boca. Sincronía labial perfecta.

## 8. Lo que me encanta (elogios: repetirlo y no tocarlo)

- (Se rellena solo con la skill `aprendizaje-continuo`. Ejemplo heredado: dispositivos redondeados e inclinados con la interfaz real alrededor.)

## 9. Registro de correcciones (lo añade Claude, con fecha)

Formato: `- AAAA-MM-DD · [corrección | elogio | referencia] · Qué pasó (pieza y segundo) → Por qué → Regla concreta para la próxima vez.`

- (vacío)
