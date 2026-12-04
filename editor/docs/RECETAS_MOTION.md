# Recetas técnicas de motion a partir de referencias

Este documento responde **cómo está construido el movimiento**. Complementa [REFERENCIAS_EDICION.md](REFERENCIAS_EDICION.md), que registra intención y criterio de uso. Las recetas son reconstrucciones parciales: distinguen lo que se ve o explica en la referencia de una propuesta concreta para AIEditor. Disponemos de tutoriales MP4, incluidas segundas copias de Steve Savalle y Victor Silva a 1920 × 1080, y de la [transcripción de School of Motion](https://schoolofmotion.com/blog/the-furrow-covid-19-collaboration). No tenemos los proyectos After Effects: la mayor resolución permite leer algunos parámetros visibles, pero no recuperar los que el autor no muestra.

## Ficha mínima para las próximas referencias

Cada técnica debe tener:

1. **Objetivo perceptivo y activador:** qué debe comunicar y cuándo conviene usarla.
2. **Despiece:** capas, orden, controlador principal, vínculos, máscaras y efectos.
3. **Secuencia temporal:** preparación, aceleración, evento, reacción, asentamiento y salida; tiempo relativo dentro de la pieza, separado del tiempo del tutorial.
4. **Parámetros y relaciones:** qué anima cada parámetro y cuáles se derivan de otros. Anotar valores exactos solo si se pueden leer/verificar.
5. **Algoritmo de reconstrucción:** pasos reproducibles en Remotion, marcados como **propuesta** cuando no son una técnica literal del autor.
6. **Condiciones de fallo y QA:** comparación antes/después, fotogramas críticos, preview frente a MP4 exportado y criterio de aceptación.
7. **Proveniencia:** `observado`, `explicado por el autor`, `inferido` o `sin verificar` para cada dato relevante.

## Receta S1 — Reemplazar una forma en el pico de velocidad

**Referencia:** Steve Savalle, Part 3, 18:32–21:42 del tutorial. En pantalla se ve la composición de prueba con círculo, cuadrado y gráfica de velocidad. Savalle explica que usa cuatro keyframes de posición en el ejemplo, hace que el cuadrado siga el mismo movimiento del círculo y corta las capas en el pico de velocidad. La copia a 1080p permite verificar algunos valores de pantalla, no el conjunto completo de keyframes y curvas.

**Lectura de la copia a 1080p (tiempos del tutorial, no de la animación):**

| Tiempo | Dato visible en After Effects | Alcance de la lectura |
|---|---|---|
| 3:20 | En `Composition Settings`, `Furrow-Master`: **1920 × 1920 px**, píxel cuadrado, **24 fps**, duración **00:00:07:12**. El visor está en resolución `Half`. | Parámetros del máster mostrados en pantalla; no describen por sí solos la composición de ejemplo. |
| 19:50–20:00 | Composición `example`, tiempo **00:00:16** (fotograma 16 a **24 fps**). Dos capas: `square` y `circle`; en `Parent & Link`, `square` apunta a **`2.circle`**. La propiedad visible de `circle` es **`X Position = 862.8`** en ese fotograma. | Valor de posición del círculo en el instante mostrado, no coordenada de cada keyframe ni posición del cuadrado calculada en espacio global. |
| 19:50 | El gráfico muestra una curva de valor de posición y un pico estrecho de rapidez en torno al fotograma 16. El eje de rapidez marca **9885 px/sec** cerca de su extremo superior. | 9885 es una **marca de escala del eje**; no se puede atribuir como velocidad exacta del pico o de un keyframe. La curva y el corte coinciden aproximadamente; su posición exacta requiere el proyecto original. |
| 20:00 | La barra de `square` comienza en el entorno del fotograma 16, mientras `circle` sigue debajo, y se ven iconos de keyframe de `X Position` en la línea de tiempo. | El solapamiento de barras no equivale necesariamente a visibilidad simultánea; las capas pueden usar puntos de entrada/salida, máscaras o cobertura. La captura no da todos los valores temporales con precisión. |

El MP4 entregado está codificado a **30 fps**, pero la interfaz de After Effects muestra **24 fps** para estas composiciones. Para trasladar el evento a AIEditor (30 fps), primero hay que convertir tiempo real: 16/24 s ≈ 0,667 s, equivalente a **20 frames a 30 fps**. No se debe copiar el número 16 directamente como frame de nuestro timeline.

**Objetivo:** una forma se convierte en otra durante una acción rápida, sin que el espectador perciba un parón o un salto de posición. Adecuado cuando la sustitución tiene una función narrativa o conecta dos escenas. Si el objeto está quieto, el método no oculta nada.

**Despiece explicado:**

```text
Controlador de posición P(t) con curva de velocidad
├─ Círculo A: visible antes del corte
└─ Cuadrado B: sigue P(t), visible después del corte
```

**Secuencia:** situar A → acelerar → **sustituir A por B en el máximo local de rapidez** → seguir desplazándose → desacelerar y resolver. El cambio es un corte de capas, no un fundido. En la pieza completa el autor lo combina con explosión, flash/color y dispersión de formas; esos acentos son independientes del principio del reemplazo.

**Reconstrucción propuesta en Remotion:**

1. Definir una trayectoria y curva temporal compartidas por A y B. Calcular sus centros en coordenadas de la escena, no por separado.
2. Muestrear la trayectoria cada frame y estimar rapidez con `|P(f+1)-P(f-1)| / 2`. Elegir un máximo **dentro** del tramo de acción, no obligatoriamente el máximo global del clip.
3. Renderizar A para `f < corte` y B para `f >= corte`, con el mismo `P(f)` y una escala/orientación que mantengan una silueta legible. Mantener un solo controlador para cambios posteriores de timing.
4. Añadir reacción de entorno o acento luminoso únicamente si representa el impacto; un smear/blur breve puede ayudar cuando las siluetas difieren mucho, pero no compensa un salto de trayectoria.
5. Revisar `corte-2` a `corte+2` frame por frame y después a velocidad normal. Si hay tirón, desplazar el corte o ajustar geometría/curva; si sigue fallando, usar una transición visible u otro enlace.

**Parámetros editables propuestos:** trayectoria, duración, curva, frame de cambio, tamaños relativos, dirección, intensidad de reacción y acentos. **Criterio de aceptación:** centro y dirección continúan a ambos lados; la transformación se entiende; no aparece un frame vacío ni solapamiento involuntario. La imperceptibilidad es una valoración visual, no un resultado garantizado por la fórmula.

**Estado en AIEditor:** `keyframeResolve.ts` interpola x/y/escala/rotación/opacidad por clip, pero no define un controlador compartido entre clips ni una operación de reemplazo basada en velocidad. `aiMotion.ts` contiene presets de entrada/salida, no este vínculo. Harían falta un grupo/controlador de movimiento, una operación de swap validada y QA temporal.

## Receta S2 — Impacto con movimiento principal y reacción secundaria

**Referencia:** Steve Savalle, Part 3, 7:48–12:35 y 15:27–18:04. El autor explica que el círculo acelera al sentirse rodeado, golpea otra forma y esta responde con una pequeña rotación y cambio de color. En la expansión posterior las formas salen con rapidez y desaceleran hacia el reposo, mientras un círculo central se contrae. Base, sombra y brillo están vinculados al objeto principal.

**Despiece:** protagonista, obstáculo, controlador de movimiento, reacción del obstáculo, capas visuales dependientes y, opcionalmente, acento óptico. **Orden temporal propuesto:** amenaza → aceleración → contacto → rebote/expansión → reacción secundaria con leve retraso → asentamiento. El retraso y magnitud exactos no se pueden medir en este MP4; deben quedar como parámetros y ajustarse sobre render.

**Reconstrucción propuesta:** animar primero las formas base sin brillo ni blur; vincular detalles al protagonista; añadir reacción del obstáculo en el frame de contacto; aplicar easing rápido hacia fuera y lento al asentarse; sumar después color/luz/distorsión si mejora la lectura. Revisar el movimiento base con efectos desactivados. Si el impacto solo se entiende por el destello, falta claridad en la animación principal.

## Receta V1 — Mostrar el paso del tiempo con controles relacionados

**Referencia:** Victor Silva, Part 2, 4:43–7:48, 11:38–14:32 y 18:06–22:24. El artista explica que reconstruyó el look con gradientes/estilos de capa y expresiones; una rotación maestra dirige el mundo, la luz y partículas. Para el time-lapse describe tiempo a saltos, variación de exposición, estelas de fotogramas y controles que intensifican y retiran el efecto. La copia a 1080p permite leer algunas expresiones y parámetros concretos de After Effects.

**Lectura verificada en pantalla (tiempos del tutorial; los fotogramas internos son de `Main_SOCIAL` a 24 fps):**

| Tiempo | Dato visible | Qué demuestra y qué no |
|---|---|---|
| 4:00 y 5:00 | En la capa `Noise/Posterize/Exposure`: `Noise` **25.0 %**; `CC Wide Time`, **2** pasos anteriores y **2** posteriores; a fotograma interno **52**, `Posterize Time` **8.0 fps**, `Exposure Amp` **0.30** y `Exposure` **0.14**. | Son ajustes visibles en ese estado del proyecto, no una receta válida para cualquier escena ni valores permanentes: los controles cambian a lo largo del tiempo. |
| 6:00 | En la precomposición `Square_01`, capa `Square`, el ángulo de iluminación suma el control `CTRL → Light source → Angle`, un desfase fijo de **+30°** y la rotación Z de `Square_01A`. Dos capas `Square_shadow_01/02` siguen la forma. | Relación de dependencia concreta; la captura no revela todos los estilos/gradientes de la forma. |
| 11:00 | En `Worm_comp_01`, `CC Wide Time` tiene **4** pasos anteriores y **4** posteriores, con `Native Motion Blur` apagado. La precomp está vinculada a `CTRL` y muestra keyframes de posición/rotación. | Las estelas del gusano usan más muestras temporales que la capa global; no se puede generalizar el número 4 a toda la composición. |
| 13:00–14:00 | A fotograma interno **24**, `Posterize Time` **24.0 fps**, `Exposure Amp` **0.00**, `Exposure` **0.00**. A fotograma interno **55**, se ven **8.0 fps**, **0.30** y **0.16** respectivamente. | Confirma una envolvente temporal: el efecto entra y sale. Los fotogramas 24 y 55 son estados muestreados, no necesariamente sus keyframes exactos. |
| 18:20–21:00 | En `CTRL`, `Light source → Angle` muestra **−28.9°** y un `Slider Control` **359.79** en el fotograma interno **3**. Se abre la expresión del ángulo de luz, que mapea una vuelta de `Y Rotation` al rango de aproximadamente **−29° a +29°** y de vuelta a −29°. | El valor del control es de un fotograma; la función de mapeo sí queda visible. `Slider Control` y `Light source` son controles distintos. |
| 20:00 | En `Square_shadow_02`: `Fast Box Blur` **85.0** de radio y **3** iteraciones; `Set Matte` toma el alfa de `3.Square`. `Square_shadow_01` está vinculado a `3.Square` y `Square_shadow_02` a `2.Square_shadow_01`. | Da una cadena real de sombra/recorte; no basta para reproducir todo el sombreado o su composición final. |
| 25:00 | Una expresión de opacidad en `Small_Sphere` usa `toWorld(anchorPoint)` y la componente **Z** para elegir entre el valor de la capa y **100**. | Prueba que parte de la visibilidad se deriva de profundidad; no conocemos todas las reglas de oclusión de la escena. |

**Expresiones visibles, transcritas del vídeo:**

```jsx
// Square_01 > Square > Angle, hacia 6:00
l = comp("Main_SOCIAL").layer("CTRL").effect("Light source")("Angle")+30;
r = comp("Main_SOCIAL").layer("Square_01A").transform.zRotation;
l+r;

// Main_SOCIAL > Noise/Posterize/Exposure > Exposure, hacia 13:00
f = effect("Posterize Time")("Frame Rate");
a = effect("Exposure Amp")("Slider");
posterizeTime(f);
wiggle(f, a);

// CTRL > Light source > Angle, hacia 21:00
r = transform.yRotation%360;
if (r < 180){
  linear(r, 0, 180, -29, 29)
} else {
  linear(r, 181, 360, 29, -29)
}

// Small_Sphere > Opacity, hacia 25:00
L = thisLayer;
w = L.toWorld(L.anchorPoint);
w[2] > 0 ? value : 100;
```

Estas expresiones pertenecen al proyecto mostrado. La de luz tiene un límite de rama en **180/181°**: al reproducir la idea en AIEditor conviene probar el paso por esa frontera y cerrar el ciclo sin saltos, en vez de trasladar la fórmula sin revisión. La expresión de opacidad devuelve `value` o `100` según la Z; no demuestra por sí sola cómo están duplicadas y ordenadas las demás capas.

**Objetivo:** que se perciba una progresión temporal en una escena gráfica manteniendo profundidad e iluminación coherentes. No activarlo por defecto en cualquier vídeo acelerado: necesita tiempo como parte del significado.

**Despiece explicado:**

```text
Control maestro: giro del mundo θ(t)
├─ Objetos y elementos 3D que giran
├─ Orientación/intensidad de luz derivada y limitada
├─ Partículas vinculadas al movimiento global
└─ Tratamiento temporal T(t)
   ├─ Cadencia a saltos
   ├─ Variación de exposición
   └─ Ecos/estelas de fotogramas cercanos
```

Silva describe que mapea la rotación de 0–180° a un rango de luz aproximado de −29° a +29° y la hace volver en la segunda media vuelta. La expresión visible confirma esa estructura y sus números. La intensidad del tratamiento temporal entra y sale; no se mantiene siempre al máximo.

**Reconstrucción propuesta en Remotion:**

1. Definir `θ(frame)` y una envolvente `T(frame)` de 0 a 1 con entrada, meseta y salida. Derivar luz, partículas y giro de `θ`; escalar la cantidad de efecto por `T`.
2. Para simular cadencia irregular, muestrear el estado visual en frames discretos con una función determinista. La variación de exposición también debe ser determinista por frame para que preview y export coincidan.
3. Si se usan ecos, componer unas pocas copias de estados anteriores/posteriores con opacidad decreciente. Proteger texto y sujeto principal de pérdida de legibilidad.
4. Limitar el ángulo de luz al rango visualmente válido. Tratar el render 3D de Cinema 4D como un asset o pass externo si se busca reproducir ese objeto; esta receta no implica que Remotion genere de forma nativa el modelado y rig 3D originales.
5. Revisar varias fases de `T`: antes, subida, máximo, bajada y después. Comprobar oclusión delante/detrás y que la escena siga transmitiendo «paso del tiempo» sin depender de una explicación verbal.

**Parámetros editables propuestos:** duración del ciclo, dirección/velocidad del giro, cadencia, intensidad/frecuencia de exposición, cantidad y opacidad de ecos, rango de luz, envolvente, capas protegidas. Se conocen **algunos valores muestreados** de exposición, cadencia y ecos, pero no todas sus curvas ni la configuración de cada capa.

**Estado en AIEditor:** existen canales de transform y presets de entrada/salida; faltan dependencias tipadas entre elementos y un tratamiento temporal coordinado. Una implementación debería guardar un controlador con parámetros validados, no expresiones libres generadas por IA ni animación CSS que el saneamiento del render pueda retirar.

## Receta V2 — Comprobar que el export conserva el efecto aprobado

**Referencia:** Victor Silva, Part 2, 14:58–15:45. Seth Eckert comenta que una distorsión de lente vista en el proyecto terminó desactivada en el render final. Es un incidente **relatado por los autores**; el MP4 del tutorial no permite medir automáticamente la diferencia original entre ambas entregas.

**Reconstrucción propuesta del control de calidad:** guardar unos frames de referencia del preview aprobado y una lista de efectos/capas esperados; renderizar el MP4 final; extraer fotogramas en la entrada, máximo y salida del efecto; comparar presencia y apariencia con tolerancias, y mostrar diferencias para revisión humana. La comparación visual sola no prueba que el efecto sea correcto, pero sí puede detectar desapariciones o cambios grandes. Ejecutar esta comprobación sobre el **archivo exportado**.

## Lo que aún no podemos afirmar

- No tenemos los proyectos originales, por lo que no conocemos los valores exactos de todas las curvas, expresiones, capas y duraciones internas. Las marcas `4:00`, `13:00`, etc. ubican un momento del tutorial; los «fotogramas internos» citados corresponden al contador que muestra After Effects en ese momento. No deben confundirse con el frame del MP4 grabado ni con el de AIEditor.
- Estas dos referencias demuestran principios con formas abstractas. Antes de automatizarlos para metraje real, hay que contrastar continuidad, legibilidad y reacción de espectadores en ejemplos de vídeo con voz, B-roll y gráficos superpuestos.
- Las recetas propuestas describen una vía de implementación, no código existente ni una garantía de que reproduzcan el mismo aspecto sin iteración visual.
