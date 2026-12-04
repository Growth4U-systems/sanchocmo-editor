---
name: aprendizaje-continuo
description: Úsala en CUALQUIER tarea creativa (vídeo, animación, infografía, carrusel, presentación, guion, música, referencias). Captura sola cada corrección, elogio y referencia del usuario y la guarda en la skill que toque, para que nunca tenga que repetir nada.
---

# Aprendizaje continuo (en cada tarea, sin que haga falta pedirlo)

El usuario no quiere repetir nunca una corrección ni volver a explicar algo que ya salió bien. Esta skill se aplica SIEMPRE, junto a `mi-gusto` y a la skill de formato de la tarea:

- Vídeos con motion graphics, reels, promos → `video-motion`
- Carruseles e infografías animadas → `carruseles-animados` e `infografias-animadas`
- Presentaciones animadas → `presentaciones-animadas`
- Gusto general y forma de trabajar → `mi-gusto`

## 1. Qué hay que capturar (en el momento, en el mismo turno)

1. **Correcciones y errores.** Qué estaba mal, por qué le molestó y qué lo arregló de verdad. Cuando ella confirme el arreglo, se marca como «confirmado».
2. **Elogios.** «Me encanta», «perfecto», «esto sí»: se apunta QUÉ exactamente gustó (técnica, timing, valores) para repetirlo y para no tocarlo en la siguiente versión.
3. **Referencias.** Cada vídeo, imagen, fuente o enlace que pase, analizado al detalle (sección 2).
4. **Datos de su marca y preferencias** (colores, fuentes, logo, tono, qué se puede decir y qué no, clientes).

No preguntes «¿lo guardo?». Se guarda siempre. Al final de la respuesta basta una línea: «Apuntado en la skill X: …».

## 2. Cómo analizar una referencia (nunca «la idea general»)

El error típico es quedarse con el estilo «a lo bruto». Hay que sacar medidas:

1. **Fotogramas.** Hoja de contacto cada 0,5 s (cada 0,25 s en los tramos rápidos) con el tiempo impreso en cada miniatura, por ejemplo:
   `ffmpeg -i ref.mp4 -vf "fps=2,scale=480:-1,drawtext=text='%{pts\:hms}':x=8:y=8:fontcolor=white:box=1:boxcolor=black,tile=6x5" -frames:v 1 hoja.jpg`
   Mirar también cada corte fotograma a fotograma.
2. **Ficha de la referencia**, una fila por plano o golpe:
   - tiempo de entrada y salida (s) y duración
   - qué entra y cómo (sube, baja, escala, máscara, letra a letra, palabra a palabra, desde qué lado), easing aparente y cuántos fotogramas dura
   - qué sale y cómo
   - tipografía exacta o la más parecida (familia, peso, mayúsculas, tracking), tamaño relativo a la altura del cuadro, color en hex, halo o sombra
   - fondo (color, degradado, plano real, desenfoque)
   - movimiento de cámara
   - transición al siguiente plano (a través de qué objeto)
   - sincronía con la música (en qué golpe cae, bpm) y efectos de sonido
3. **Reglas medibles.** De la ficha salen reglas con números: «cada palabra entra en 6 fotogramas subiendo 40 px con cubic-bezier(.16,1,.3,1)», no «textos dinámicos».
4. **Guardar** la ficha en `referencias/ANALISIS-<nombre>.md` y las reglas que valgan para siempre en `mi-gusto` o en la skill de formato.
5. **Comprobar contra la referencia antes de entregar.** Poner lado a lado fotogramas de la referencia y del resultado en los mismos momentos y repasar la ficha punto por punto. Si algo no coincide, arreglarlo o decir en la entrega qué no se pudo copiar y por qué.

Si no puedes ver la referencia (Instagram y TikTok suelen bloquear la descarga), pídele en una frase que la guarde en la carpeta `referencias/`. No inventes cómo es.

## 3. Dónde y cómo se archiva cada aprendizaje

**Formato de cada entrada** (en el «Registro de correcciones» de la skill que toque, y la regla también en su sección temática):

```
- AAAA-MM-DD · [corrección | elogio | referencia] · Qué pasó (pieza y segundo) → Por qué → Regla concreta para la próxima vez (con números si se puede).
```

Ejemplo: `- 2026-11-10 · corrección · Carrusel de precios, slide 3: el título se salía por la derecha → palabra larga en Anton a 200 px → en Anton, palabras de más de 9 letras a 150–170 px y white-space:nowrap.`

**Pasos, en el mismo turno en que se aprende:**

1. Abrir el `SKILL.md` afectado dentro de `.claude/skills/<skill>/` de esta carpeta.
2. Añadir la entrada al registro y, si cambia una regla, reescribir la regla en su sección (sin dejar reglas contradictorias: la nueva sustituye a la vieja).
3. Si el aprendizaje es de gusto general (vale para todo), va en `mi-gusto`. Si es de un formato concreto, en la skill de ese formato.
4. Si en un turno hay varias correcciones, agruparlas en una sola edición por skill. Nunca dejar el apunte «para el final».
5. Si el usuario trabaja en la app de Claude (no en Claude Code), darle el SKILL.md completo actualizado para que lo vuelva a subir en Ajustes → Capacidades → Skills.

## 4. Antes de entregar cualquier pieza (lista rápida)

1. ¿Repasé `mi-gusto` y el registro de la skill de formato? ¿Se cumple cada regla?
2. Si había referencia: ¿comparé fotogramas lado a lado y la ficha punto por punto?
3. ¿Lo que ella elogió en la versión anterior sigue igual?
4. ¿Revisé el resultado entero (hoja de fotogramas y audio)? ¿Le digo dónde está el archivo?
5. ¿Apunté en las skills todo lo aprendido en esta tarea?

## 5. Registro de aprendizajes generales (añadir siempre)

- (vacío: se rellena con el uso)
