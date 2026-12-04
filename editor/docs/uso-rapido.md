# Guía de uso — primeros pasos

Esta guía es para usar el editor una vez está instalado y arrancado (`npm run dev`,
abre `http://localhost:3000`). No necesitas saber programar ni entender IA para
seguirla. Si buscas cómo instalar o configurar proveedores de IA, eso está en el
[README](../README.md); si buscas cómo funciona algo por dentro, en [`docs/`](.).

## 1. Importar tu material

**➕ Añadir** → sube tu vídeo principal (y cualquier otro clip, imagen o audio que
quieras usar). El vídeo aparece en la timeline de abajo. Puedes arrastrarlo,
recortarlo por los extremos y moverlo como en cualquier editor.

## 2. Definir el estilo del proyecto (opcional pero recomendable)

Abre el panel **✨** (IA) → **🧠 Contexto del proyecto**. Ahí puedes indicar:

- **Audiencia**: a quién va dirigido el vídeo (p. ej. "emprendedores B2B").
- **Tono**: elige un chip (Profesional, Cercano, Divertido, Inspirador).
- **Notas**: cualquier instrucción que quieras que la IA tenga siempre en cuenta
  (marca, frases que evitar, estilo visual…).

Esto se guarda con el proyecto y la IA lo usa en **todo** lo que generes después
— no hace falta repetirlo en cada petición. Tu marca (nombre, logo, colores) se
configura aparte en **⚙ Ajustes → Marca**, una vez, y se aplica a todo lo que la
IA genera y a la intro/outro.

## 3. Pedir cambios con el Chat

Pestaña **💬 Chat**. Escribe lo que quieras en lenguaje normal:

> "Recorta la intro a 3 segundos y añade un título con el nombre del producto"
>
> "Pon subtítulos y quita los silencios largos"
>
> "Añade una lista con los 3 beneficios que menciono en el minuto 1"

El agente propone los cambios — **no los aplica solo**. Verás cada cambio descrito en
el chat con una casilla, marcado en el timeline (ámbar = cambia, rojo = se quita, discontinuo
= nuevo) y podrás alternar en el lienzo entre **Ahora** y **Con la propuesta**. Desmarca lo
que no quieras y pulsa **Aplicar**.

Para pedir algo sobre un clip concreto, haz clic derecho sobre él → **✨ Pedir a la IA…**. Los
chips sobre el campo de texto muestran qué está viendo la IA (el clip seleccionado y la
posición del cursor).

También puedes pulsar **🔎 Director IA** para que la IA revise el proyecto entero
y te proponga mejoras por su cuenta, sin que tengas que pedir nada.

Si ya tienes tu vídeo grabado y quieres montarlo todo de una vez con IA, usa la
pestaña **🎬 Montar proyecto** (o el botón **🆓 Corte rápido sin IA de texto** si
solo quieres ordenar los archivos y poner subtítulos, sin gastar nada en IA).

## 4. Revisar antes de aplicar

Cada propuesta del Chat tiene un botón **Comprobar calidad**: renderiza muestras
reales del resultado (no solo una previsualización aproximada) y avisa si algo se
desborda, un texto queda ilegible o hay un problema estructural. Revísalo antes de
aplicar, sobre todo si el cambio toca algo importante del vídeo.

## 5. Editar a mano

Todo lo que genera la IA sigue siendo un elemento normal del editor — puedes
seleccionarlo y ajustarlo como cualquier otro clip:

- **Timeline** (abajo): mover, recortar, partir (tecla S), duplicar, bloquear 🔒.
- **Inspector** (panel derecho): cambiar textos, colores, tamaños, posición.
- **🔒 Bloquear** un clip evita que se mueva o se recorte por accidente — ni
  siquiera un automatismo (como "Quitar silencios") lo tocará.

Si prefieres no escribir HTML/CSS a mano, la mayoría de campos de datos (listas,
gráficos) tienen un editor de filas — añade/quita/reordena sin tocar código.

## 6. Exportar

Botón **Exportar MP4** (arriba a la derecha) → tu vídeo se genera como MP4 y
queda guardado en la carpeta del proyecto (`renders/`). Un proyecto largo puede
tardar varios minutos.

---

**Resumen del flujo:** importar → (opcional) definir estilo → pedir el montaje o
los cambios por Chat → revisar la propuesta → ajustar a mano si hace falta →
exportar. No hay un orden obligatorio — puedes ir y volver entre estos pasos las
veces que quieras.
