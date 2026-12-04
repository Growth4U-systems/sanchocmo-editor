---
name: video-motion
description: Hacer vídeos con motion graphics (promos, reels, explicativos, anuncios, vídeos con persona hablando) en Remotion o con el AIEditor de esta carpeta, con proceso, recetas, audio y render de calidad. Úsala junto a mi-gusto y aprendizaje-continuo.
---

# Vídeos con motion graphics

Vale para promos horizontales 16:9, reels y stories 9:16, vídeos cuadrados o 4:5, y vídeos donde habla una persona. Aplica siempre `mi-gusto` (estilo) y `aprendizaje-continuo` (apuntar correcciones). Para el código Remotion puro, apóyate en la skill `remotion-best-practices`.

## 0. Con qué herramienta

- **AIEditor** (`editor/`): editor tipo CapCut en el navegador (http://localhost:3000). Ideal para montar vídeos grabados, subtítulos automáticos (Whisper local), cortar silencios, añadir gráficos y exportar. Se arranca con `npm run dev` dentro de `editor/`. Documentación en `editor/docs/` y convenciones en `editor/AGENTS.md`.
- **Proyecto Remotion propio** en `proyectos/<pieza>/` (`npx create-video@latest`): para piezas 100 % animadas y a medida (promos, explicativos). Más control que el editor.
- **HTML animado + exportador** (`plantillas/`): para piezas cortas y gráficas (slides animadas, infografías, carruseles en vídeo).

## 1. Proceso

1. **Brief.** Formato y duración, objetivo y llamada a la acción, quién sale, referencia (archivo en `referencias/` + qué copiar), obligatorio, prohibido, entrega. Si falta algo, elegir un valor por defecto razonable y decirlo.
2. **Estructura antes que nada.** Bloques (qué se ve y qué texto sale en cada uno) y guion técnico (plano, animación, texto, sonido, segundos). En piezas grandes, esperar sus materiales (grabaciones, fotos, testimonios) antes de montar.
3. **Referencias concretas.** Analizarlas fotograma a fotograma como dice `aprendizaje-continuo` y escribir reglas medibles. Copiar exactamente lo que pide, nunca «a lo bruto».
4. **Boceto de 3 fotogramas** (apertura, momento fuerte, cierre) con `npx remotion still` antes del render completo.
5. **Montar por tramos** de 10–20 s (Tramo1…TramoN) y enseñarlos.
6. **Revisar el render completo** antes de entregar: hoja de fotogramas a 1 fps, escuchar o medir el audio, comprobar cortes y textos.
7. **Entregar** el archivo de máxima calidad y decir dónde está. Si hay cambios, lista corta de qué cambió.

## 2. Recetas de animación (Remotion)

- **Easing:** acelerar y frenar `Easing.bezier(0.76,0,0.24,1)` (~18 fotogramas a 30 fps); entradas suaves `Easing.bezier(0.16,1,0.3,1)`; rebote con `spring()`.
- **Título cinético:** componente que recibe tokens `[palabra, estilo]` (A = Anton grande en mayúsculas, b = sans 900 mediana, s = serif cursiva, g = palabra clave en color) y los hace entrar uno a uno subiendo 40 px con opacidad, separados 4–6 fotogramas. Precargar las fuentes con `@remotion/fonts` o FontFace + `delayRender` para que el render no salga con fuentes por defecto. Las fuentes se pueden instalar con npm (`@fontsource/anton`, `@fontsource/outfit`…).
- **Fondo claro vivo:** blanco con 2–3 manchas de color muy difuminadas (blur 80–120 px) que se mueven despacio con `interpolate` y una rejilla de puntos sutil. Variante: plano real desenfocado y luminoso con un velo claro encima.
- **Dispositivo con interfaz:** móvil o navegador con esquinas redondeadas, inclinado en 3D (`perspective` + `rotateY` de 8–15°), con la captura o grabación real dentro. La cámara puede «entrar» en la pantalla (zoom ×4 + fundido a blanco) para pasar al siguiente bloque.
- **Tarjeta que se expande** al tamaño exacto de la siguiente ventana y continúa con la grabación real.
- **Chips flotantes** con icono, uno por golpe de música, colocados en los márgenes sin tapar nada.
- **Carrusel 3D de testimonios:** tarjetas en un anillo (radio ~1700 px, paso 36°); solo habla la del frente, gira entre testimonios con un whoosh y la frase clave sale debajo.
- **Cinta de ventanas de vídeo** que pasan en 3D de derecha a izquierda (rotateY según la posición, escala menor en los lados); la central se abre a pantalla completa.
- **Iconos que se dibujan:** SVG con `pathLength=1` y `strokeDashoffset` interpolado de 1 a 0; después el relleno y al final los detalles con `spring`.
- **Elementos pegados a un objeto que se mueve:** calcular su posición con la misma transformación que el objeto, nunca a ojo.

## 3. Vídeos con una persona hablando

- **Subtítulos siempre**: el AIEditor transcribe con Whisper local y genera subtítulos por palabra. Estilo de `mi-gusto` (blanco grueso, 2–3 palabras, palabra clave en color, nunca sobre la boca).
- **Cortes:** silencios de más de ~0,55 s se dejan en ~0,35 s; quitar tomas falsas («vuelvo a empezar»), muletillas sueltas y momentos sin valor. Nunca cortar el final de una palabra ni dejar cortes de menos de 0,2 s (parecen un destello).
- **Zooms** suaves de ×1,05–1,12 en frases clave, alternando acercar y alejar.
- **Sincronía labial:** comprobarla en varios puntos; si la voz va adelantada se nota mucho más que si va un poco retrasada.
- **Gestos raros o repetidos:** taparlos con un plano gráfico a pantalla completa mientras sigue la voz. Nunca repetir un gesto en bucle.
- Avatares de IA (HeyGen, etc.): mejor avatares hechos desde vídeo que desde foto; generar en el formato final o reencuadrar sin recortar la cabeza ni usar rellenos borrosos.

## 4. Música y audio

- Una sola canción. Medir bpm y compases (a 160 bpm y 30 fps, un compás = 45 fotogramas) y cortar en los golpes. El cierre cae en el golpe final.
- Si hay que alargar, repetir una frase musical entera de la misma canción cortando en tiempo fuerte con un fundido de ~12 ms; si hay que acortar, quitar compases enteros.
- Bajo voces: música a ~-26 dB respecto a la voz (volumen ≈0,07) y voces normalizadas. Testimonios de clips sin música de origen; cortar cada uno antes de que se oiga el siguiente y sin comerse la última palabra (mirar la energía del audio para ver dónde acaba).
- SFX en cada movimiento: whoosh, impacto, pop, riser, clics.
- Sonoridad final aproximada: −14 LUFS para redes, pico por debajo de −1 dBTP (`ffmpeg -af loudnorm=I=-14:TP=-1`).
- Claude no puede escuchar: si algo depende del oído (qué canción, si suena bien), preguntarle a quien hace el encargo.

## 5. Render y calidad

- Render Remotion de calidad: `npx remotion render src/index.ts <Composición> out/video.mp4 --crf=14 --x264-preset=slow --audio-bitrate=320k`. Para 4K desde una composición 1080: añadir `--scale=2` (tarda bastante más; en revisiones, primero 1080 y después 4K).
- Copia más ligera para enviar por WhatsApp o email: `ffmpeg -i video.mp4 -vf scale=1920:-2:flags=lanczos -c:v libx264 -crf 20 -preset slow -c:a aac -b:a 192k -movflags +faststart video-ligero.mp4`.
- Formatos habituales: 1920×1080 (YouTube, presentaciones), 1080×1920 (reels, stories, TikTok), 1080×1350 (feed de Instagram y LinkedIn), 1080×1080.
- En reels y stories, dejar libres los ~250 px de arriba y los ~350 px de abajo (ahí van los botones de la app).
- Hoja de control: `ffmpeg -i out.mp4 -vf "fps=1,scale=320:-1,tile=6x6" -frames:v 1 hoja.jpg`.

## 6. Material de terceros

- Música y stock con licencia clara (Pexels y Pixabay son gratis; Artlist y Epidemic de pago con cuenta activa). Guardar los créditos en `proyectos/<pieza>/CREDITOS.md`.
- No usar logos ni personajes de otras marcas como si fueran propios.
- Remotion es gratis para personas y empresas de hasta 3 personas; empresas más grandes necesitan licencia (remotion.pro).

## 7. Registro de correcciones (añadir siempre)

- (vacío)
