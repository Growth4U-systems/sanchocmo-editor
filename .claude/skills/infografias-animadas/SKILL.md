---
name: infografias-animadas
description: Hacer infografías (estáticas o animadas) como una sola página HTML que se exporta a PNG, MP4 y GIF en bucle: esquemas, comparativas, mapas de herramientas, procesos, icebergs, líneas de tiempo. Úsala junto a mi-gusto y aprendizaje-continuo.
---

# Infografías animadas

Una infografía es una sola página HTML con un `#stage` de tamaño fijo (por ejemplo 1080×1350 para Instagram/LinkedIn, 1080×1920 para stories, 1920×1080 para presentaciones). Todo se anima con CSS y se exporta fotograma a fotograma, así que el vídeo sale idéntico a lo que se ve en el navegador.

## Archivos
- Ejemplo completo: `plantillas/infografia/ejemplo-mcp-rag-skills.html` (comparativa en tres columnas con cajas que entran, flechas que se dibujan e iconos de marcas; 13,6 s en bucle). Iconos en `icons.js` (lobe-icons y simple-icons, licencias MIT/CC0).
- Exportador: `plantillas/infografia/exportar-infografia.js` → `node plantillas/infografia/exportar-infografia.js proyectos/<pieza>/infografia.html [fps=30] [ancho=1080]` deja `<nombre>.mp4` y `<nombre>.gif` junto al HTML.
- Para una infografía estática basta con un PNG: `T_PNG` no aplica aquí; haz una captura del estado final (el último fotograma del MP4, o `ffmpeg -sseof -0.1 -i x.mp4 -frames:v 1 final.png`).
- Si no está la carpeta `plantillas/`, usa las copias de esta skill en `plantilla/`.

## Contrato de la página (para que el exportador funcione)
- Un elemento `#stage` con `width` y `height` en px.
- `window.TOTAL = <segundos>` con la duración total.
- `window.seek = t => document.getAnimations().forEach(a => { a.pause(); a.currentTime = t * 1000; })` (y, si hay contadores en JS, actualizarlos con `t`).
- Animaciones SOLO con CSS (`animation` con `--d` de retardo) o con timelines que se puedan posicionar en un tiempo exacto. Nada de `setTimeout` para coreografía: no se exportaría bien.
- Para un bucle limpio, al final todo hace un fundido de salida corto (en el ejemplo, `#stage` con `animation: out .45s ease-in 13.1s both`).

## Proceso
1. **Estructura primero.** ¿Qué compara o explica? Elige la forma que lo cuenta mejor: columnas comparativas, proceso en pasos con flechas, iceberg (lo visible y lo oculto), mapa o árbol, línea de tiempo, embudo, cifras grandes. Una sola idea principal y título que la diga.
2. **Boceto en texto** (título, bloques, qué icono va en cada uno, orden de aparición) y luego el HTML.
3. **Coreografía:** fondo → título palabra a palabra → bloques en el orden de lectura (0,15–0,3 s entre ellos) → flechas o conectores que se dibujan → iconos con rebote → dato final destacado. Que el ojo siga el orden de lectura.
4. **Revisa** el último fotograma y un fotograma a mitad: nada se pisa, textos legibles en el móvil (cuerpo ≥ 22 px a 1080 de ancho), iconos alineados, colores con contraste.
5. **Exporta** MP4 (redes, presentaciones) y GIF (web, email, Notion). Si el GIF pesa mucho, baja `ancho` a 720.

## Estilo
- Aplica `mi-gusto`: fondo claro, tinta oscura, un color por categoría, iconos de línea con relleno, títulos cinéticos.
- Logos de herramientas reales: usar los oficiales (simple-icons, lobe-icons) a tamaño discreto; nunca deformarlos ni cambiarles el color de marca salvo en monocromo.
- Fuentes de datos y cifras: si son de ejemplo, decirlo al entregar.

## Registro de correcciones (añadir siempre)
- (vacío)
