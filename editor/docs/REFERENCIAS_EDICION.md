# Referencias para el editor IA

Registro acumulativo de decisiones observables en vídeos de referencia. Su objetivo es convertir ejemplos en criterios que AIEditor pueda proponer, explicar y revisar. Una referencia no establece por sí sola una regla universal: cada hipótesis debe contrastarse con otros estilos, formatos y materiales.

**Profundidad de análisis:** la tabla editorial de esta página responde «cuándo y por qué». Las construcciones paso a paso, dependencias entre capas, controles y comprobaciones de render se documentan en [RECETAS_MOTION.md](RECETAS_MOTION.md). Una regla editorial sola no permite reconstruir la animación.

## Método de análisis

Para cada referencia, guardar: fuente y tipo de material; tiempos del **vídeo de referencia**; decisiones observadas; explicaciones del autor separadas de lo observado; regla candidata; excepciones; y capacidad necesaria en AIEditor. Al usar vídeos con tutorial y pieza editada dentro, no confundir los tiempos del tutorial con los de la pieza. No copiar música, efectos o metraje de la referencia al producto.

## 1. Peter McKinnon — *How I Edit B Roll & Sound Design*

- Fuente: <https://youtu.be/jgYg0LfFUI4>
- Archivo aportado por el usuario: `HOW I EDIT B ROLL & SOUND DESIGN - (480p).mp4`, 20:41, 854 × 428. El archivo permanece fuera del repositorio.
- Análisis: muestreo visual no lineal del MP4, lectura de la línea de tiempo y contraste con una [transcripción automática](https://www.photographytips.tv/how-i-edit-b-roll-sound-design/). Los detalles sonoros proceden de la explicación del autor; no se verificó cada sonido mediante escucha directa. Los intervalos siguientes son aproximados y corresponden al tutorial.
- Alcance: selección de planos, continuidad, música y diseño sonoro. Es una referencia limitada para motion graphics.

| Tiempo aprox. | Evidencia | Decisión editorial | Regla candidata para AIEditor |
|---|---|---|---|
| 1:30–4:30 | Se ven las carpetas de material y la línea de tiempo. El autor explica que convirtió B-roll de un vlog en una pieza autónoma porque el metraje tenía un tono oscuro que encajaba con una voz grabada antes. | Elegir material por función narrativa y atmósfera, no solo por belleza individual. | Puntuar cada toma por acción, tema, emoción y función dentro de la secuencia; justificar el descarte. |
| 4:00–7:30 | Se ven pistas de imagen, música, voz y numerosos efectos; el autor reproduce partes con la música desactivada. | El sonido sostiene la acción y la atmósfera incluso sin la canción. | Separar ambientes continuos, efectos sincronizados, voz y música. Revisar la secuencia también sin música. |
| 5:30–12:30 | El autor explica que transformó un sonido de avión con filtro paso bajo para una patada bajo el agua; ralentiza y filtra agua/natación, y sincroniza burbujas y salpicaduras con la imagen. | Buscar un sonido por su *función perceptiva*; adaptar textura, duración y tono. Conservar la relación causal con lo visible. | Detectar eventos visibles, proponer candidatos de una biblioteca autorizada y permitir velocidad, EQ/filtro, capas y microajuste temporal. No asumir que la etiqueta del archivo describe su único uso posible. |
| 13:00–14:00 | Se ve una mezcla de audio consolidada; el autor explica que recibió una mezcla final externa y desactivó las pistas originales antes de colocarla. | Distinguir mezcla de trabajo de mezcla final y evitar que suenen duplicadas. | Soportar exportación/retorno de stems o mezcla consolidada con control de versiones y exclusión de pistas fuente. |
| 14:00–15:30 | Enseña corrección de color, máscaras y un cambio entre dos tomas que siguen bajando. Explica que la máscara cubre el corte durante unos cuatro fotogramas. | La dirección del movimiento permite unir planos que no se grabaron juntos; una máscara breve puede ocultar el corte. | Medir dirección y punto de acción al final e inicio de tomas; proponer la unión solo cuando la continuidad espacial sea legible. La máscara requiere revisión fotograma a fotograma. |
| 16:00–19:00 | Explica que eligió música pronto y recortó una canción de ~3:11 para una pieza de ~2:30, haciendo coincidir frases/notas para conservar un final musical. | La música puede definir el ritmo y el cierre; no todo final necesita un fundido. | Analizar frases y cambios de energía, proponer puntos de corte musicales y revisar que la unión no se oiga ni rompa el pulso. |

### Hipótesis provisionales

1. **Intención antes de efectos.** Definir lo que debe comprender y sentir el espectador; seleccionar tomas, música y sonido en función de ello.
2. **Continuidad perceptiva.** Comparar dirección, movimiento, escala, encuadre y acción entre tomas; un corte simple puede superar a una transición visible.
3. **Sonido con causa o propósito.** Los efectos puntuales deben tener un evento visual o una función dramática identificable. El ambiente puede persistir entre planos para unir el espacio.
4. **Variación controlada.** La ausencia temporal de música permite que se aprecie el diseño sonoro y evita llenar todos los segundos con la misma intensidad.
5. **Final deliberado.** Alinear el cierre de imagen, voz y música; comprobar que cualquier edición musical sea limpia.

Estas son hipótesis extraídas de **una** referencia de estilo cinematográfico. No convierten en obligatorios los sonidos graves, las máscaras, los cortes al ritmo ni la elección temprana de música para todos los vídeos.

### Traducción a capacidades del repo

- `server/montarProyectoService.ts` ya planifica y monta desde assets y transcripciones, pero necesita indexación interna por toma/evento para seleccionar momentos concretos y explicar alternativas.
- `src/compositions/audioMix.ts` y `src/components/motion/DuckedAudioTrack.tsx` distinguen música y voz con ducking básico. Faltan decisiones por evento y herramientas de transformación y revisión de efectos.
- `server/qualityService.ts` revisa estructura y fotogramas de muestra. La continuidad de movimiento, las uniones musicales y la mezcla requieren revisión temporal y sonora.
- Los datos de referencia y sus hipótesis deben alimentar el criterio del planificador; no deben codificarse como una plantilla rígida ni como una skill que añada efectos siempre.

## Próximas referencias

Buscar piezas finales y, cuando existan, breakdowns de: selección de B-roll documental/comercial, cortes de acción, ritmo de voz, diseño de sonido, motion graphics con función narrativa y mezcla final. Registrar tanto los aciertos como los momentos en que un efecto **no** se usa. Contrastar cada nueva hipótesis con varios ejemplos antes de promoverla a regla de producto.

Después de Steve Savalle, Victor Silva serviría para estudiar rigs y expresiones, y Alex Deaton para transiciones de formas que mezclan 2D, 3D y animación manual.

## 2. Steve Savalle — *The Furrow's COVID-19 Project Breakdown, Part 3*

- Fuente y [transcripción del breakdown](https://schoolofmotion.com/blog/the-furrow-covid-19-collaboration), bajo «Part 3, with Steve Savalle».
- Archivos aportados por el usuario: `The Furrow's COVID-19 Project Breakdown - Part 3, with Steve Savalle.mp4` (640 × 360) y `The Furrow's COVID-19 Project Breakdown - Part 3, with Steve Savalle (1).mp4` (1920 × 1080). Ambos duran aproximadamente 27:50, están codificados a 30 fps y permanecen fuera del repositorio.
- Análisis: muestreo visual no lineal de los MP4, con inspección ampliada de las pantallas de After Effects en la copia a 1080p y contraste con las explicaciones del autor. Ahora se leen algunos nombres de capas, relaciones de parentesco y parámetros visibles. No tenemos el proyecto original ni valores completos de curvas y keyframes; tampoco se ha hecho análisis auditivo del soundtrack. El máster de After Effects se muestra a 24 fps, distinto de los 30 fps de la grabación.
- Alcance: narrativa mediante formas, timing, continuidad de movimiento, transición, rig y adaptación de formato. No es una referencia de selección de metraje real ni de diseño sonoro.

| Tiempo aprox. del breakdown | Evidencia observada y/o explicación del autor | Decisión editorial | Regla candidata para AIEditor |
|---|---|---|---|
| 2:45–3:47 | En `Composition Settings` se leen `Furrow-Master`, **1920 × 1920 px**, **24 fps** y duración **00:00:07:12**. Se ven `Furrow-16x9` y `Furrow-9x16` como composiciones de salida. Savalle explica que usa áreas seguras para ambos formatos. | Diseñar la escena para los dos recortes antes de animar. | Permitir un lienzo maestro con vistas de recorte y zonas seguras; comprobar que sujeto, texto y acción importante sobreviven en cada formato. |
| 4:12–5:00 | Muestra una escena con círculo protagonista y estructura de capas; explica que fija el mismo estado al inicio y al final del loop. | Construir el movimiento entre dos extremos compatibles para repetirlo. | Comprobar igualdad visual del primer y último estado; **como ampliación inferida**, revisar también continuidad de velocidad para evitar un salto al repetir. |
| 7:48–10:15 | Se ve el círculo moviéndose entre formas oscuras. Savalle describe que acelera al sentirse amenazado, rebota contra otra forma y añade a esta una pequeña rotación y cambio de color. | Dar intención a una forma simple; hacer que el entorno responda al impacto. | Proponer movimiento principal según emoción/acción y una reacción secundaria proporcionada. No añadir rebotes o destellos sin una causa clara. |
| 11:41–12:35 | Se ve la expansión de formas desde un centro. Savalle explica que salen deprisa, desaceleran al llegar a reposo, mientras un círculo central se contrae; añade una distorsión óptica breve. | Coordinar movimientos opuestos y un acento secundario para dirigir la mirada al impacto. | Modelar anticipación, impacto, desplazamiento y asentamiento; mantener un sujeto visual dominante y graduar los acentos. |
| 15:27–18:04 | En el proyecto se ven base, brillo, sombra y otros detalles separados. Savalle explica que los vincula a una forma principal para editar movimiento y duración una sola vez. | Animar la estructura y hacer que los detalles la sigan. | Introducir jerarquía padre/hijo o grupo de movimiento para elementos gráficos, con parámetros editables de timing. |
| 18:32–21:42 | En la composición `example` se ven `circle` y `square`; `square` está vinculado a `2.circle`. En el fotograma **16 a 24 fps**, la propiedad visible `X Position` de `circle` vale **862.8** y la gráfica presenta un pico de rapidez cercano al cambio. Savalle coloca ahí el reemplazo; luego señala el recurso en un impacto de la pieza. Los demás valores de la curva no están verificados. | Ocultar un cambio de identidad visual cuando la atención está ocupada por movimiento rápido e impacto. | Ofrecer una transición por sustitución **solo** si posición, dirección y velocidad coinciden alrededor del corte; proponer el pico de velocidad como candidato y revisar el render antes/después fotograma a fotograma. El pico por sí solo no garantiza continuidad. |
| 23:21–25:00 | Al desactivar blur/iluminación, se ven las formas y movimientos básicos; con las capas se obtiene el acabado final. | Separar la calidad del movimiento base del pulido visual. | Revisar la animación sin efectos decorativos y después comprobar que los efectos mejoran lectura e impacto. |

### Reglas provisionales que esta referencia fortalece

1. **Movimiento con intención.** Antes de elegir una curva, definir qué hace el objeto, qué provoca el cambio y dónde debe mirar el espectador.
2. **Continuidad al sustituir.** Un match cut gráfico puede ser una sustitución de formas con posición, dirección y velocidad coherentes. La rapidez ayuda a ocultarlo; no reemplaza la revisión visual.
3. **Impacto por fases.** Anticipar, acelerar, impactar, reaccionar y asentarse; usar rotación, color, deformación o blur como capas subordinadas, no como automatismos.
4. **Animar un sistema.** Los detalles que pertenecen al mismo objeto deben heredar el movimiento de una base, para poder retocar timing y escala sin rehacer cada capa.
5. **Diseñar para formatos.** La adaptación horizontal/vertical empieza en la composición de la escena, antes del recorte final.

**Relación con McKinnon:** ambas referencias favorecen continuidad de dirección y un cambio de plano/forma motivado por la acción. La regla «cortar en el pico de velocidad» procede de Savalle y se ha visto en una demostración gráfica; todavía falta comprobar su transferencia a metraje real y a otros estilos.

### Traducción a capacidades del repo

- Los keyframes y transformaciones actuales (`src/compositions/keyframeResolve.ts`, `src/compositions/DynamicSequence.tsx`) ofrecen una base, pero la decisión de *cuándo* y *por qué* usar una curva o transición necesita una representación explícita de acción, impacto, sujeto y continuidad.
- Los presets de entrada/salida (`src/registry/aiMotion.ts`) no bastan para sustituir formas en un punto de velocidad compartida o coordinar reacción secundaria. Conviene modelar eventos y grupos de movimiento antes de multiplicar presets.
- La revisión de calidad debe muestrear los fotogramas alrededor de cada corte, impacto y unión de loop, además de imágenes fijas de la escena.

## 3. Victor Silva — *The Furrow's COVID-19 Project Breakdown, Part 2*

- Fuente y [transcripción del breakdown](https://schoolofmotion.com/blog/the-furrow-covid-19-collaboration), bajo «Part 2, with Victor Silva».
- Archivos aportados por el usuario: `The Furrow's COVID-19 Project Breakdown - Part 2, with Victor Silva.mp4` (640 × 360) y `The Furrow's COVID-19 Project Breakdown - Part 2, with Victor Silva (1).mp4` (1920 × 1080). Ambos duran aproximadamente 33:51, están codificados a ~29,97 fps y permanecen fuera del repositorio.
- Análisis: muestreo visual no lineal de los MP4, con revisión de las pantallas de After Effects, Cinema 4D, primeros diseños y pieza final. La copia a 1080p permite leer expresiones, vínculos y algunos valores en fotogramas concretos; el proyecto mostrado está a **24 fps**. Se contrastó la lectura con las explicaciones del artista. No tenemos todos los keyframes/curvas ni se ha hecho análisis auditivo.
- Alcance: cómo una idea visual («paso del tiempo») se convierte en un sistema de movimiento, iluminación y composición controlado con pocos parámetros. No enseña selección de B-roll ni mezcla de sonido.

| Tiempo aprox. del breakdown | Evidencia observada y/o explicación del autor | Decisión editorial | Regla candidata para AIEditor |
|---|---|---|---|
| 1:30–4:43 | Se muestran varias versiones del diseño inicial y el objeto central. Silva explica que la idea era representar paso del tiempo y que la luz debía cambiar. | Definir qué fenómeno tiene que comunicar la escena antes de elegir sus efectos. | Guardar una intención visual explícita, por ejemplo «transcurre el tiempo», y evaluar si el espectador puede reconocerla. |
| 4:43–7:48 | En `Square_01`, la expresión del ángulo de `Square` suma `CTRL → Light source → Angle`, **+30°** y la rotación Z de `Square_01A`. Las sombras siguen la forma. Silva explica que el control central cambia la iluminación. | Vincular apariencia y movimiento al mismo estado de escena. | Usar controles compartidos tipados para luz/color/posición en vez de animar cada capa por separado. |
| 8:14–11:19 | Se ve un objeto 3D articulado en Cinema 4D y luego compuesto con el objeto principal en After Effects. Silva dice que su movimiento inicial era parcialmente aleatorio y ajustó después el timing y el giro para que pareciera interactuar con la forma central. | La variación puede generar material, pero el contacto y la reacción deben ajustarse editorialmente. | Separar movimiento procedural de eventos dirigidos: colisión, atención y reacción. Revisar que el contacto parezca causal. |
| 11:38–14:32 | En `Noise/Posterize/Exposure`, la expresión de exposición usa `posterizeTime(f)` y `wiggle(f,a)` con `f` y `a` tomados de controles de cadencia y amplitud. En el frame interno 24 se ven **24 fps**, amplitud **0.00**, exposición **0.00**; en el 55, **8 fps**, **0.30**, **0.16**. `CC Wide Time` usa 2 muestras anteriores y 2 posteriores en esa capa, mientras `Worm_comp_01` muestra 4 y 4. | Crear la sensación de tiempo acelerado mediante varias pistas visuales coordinadas, con progresión en vez de intensidad constante. | Ofrecer un sistema de «paso del tiempo» parametrizable: cadencia, exposición, estela y duración de entrada/salida, con límites de legibilidad. |
| 14:58–17:15 | Muestra pruebas iniciales y compara el resultado; comenta que priorizó primero una prueba de la estética y después refinó el movimiento. También indican que una distorsión de lente del proyecto quedó desactivada en el render final. | Probar temprano el aspecto que define la idea y verificar que el export conserve los efectos aprobados. | Revisar el archivo exportado contra un borrador aprobado en fotogramas y eventos clave; reportar diferencias de capas/efectos, no presumir que el preview garantiza la entrega. |
| 18:06–22:24 | La expresión visible de `CTRL → Light source → Angle` calcula `yRotation % 360`, mapea **0–180° → −29°…+29°** y **181–360° → +29°…−29°**. En el fotograma interno 3 el ángulo muestra **−28.9°**; es un valor puntual. | Coordinar varias propiedades sin obligarlas a usar la misma magnitud. | Admitir relaciones entre parámetros con escalado, límites y sentido de giro explícitos; exponer un «control maestro» fácil de ajustar. |
| 23:38–25:01 | Muestra capas delante y detrás del objeto y explica una duplicación para mantener las oclusiones al usar una capa de ajuste. En `Small_Sphere`, una expresión de opacidad comprueba la coordenada Z de `toWorld(anchorPoint)` para elegir entre `value` y `100`. | Conservar profundidad y orden visual cuando un efecto altera la composición. | Revisar oclusión y orden de capas durante toda la animación; preferir relaciones de visibilidad derivadas de la escena a keyframes manuales cuando sea posible. |
| 25:22–29:57 | Describe pruebas, iteraciones y revisión por compañeros; la dirección creativa vuelve al brief para simplificar y alinear la pieza. | Una propuesta vistosa necesita evaluación por intención y feedback temprano. | Presentar variantes y motivos de elección; conservar revisiones y comprobar que el resultado responde al brief antes de aplicar. |

### Reglas provisionales que esta referencia aporta

1. **El efecto debe comunicar una idea.** En este caso, salto temporal, exposición, estela, giro y luz colaboran para que se perciba el paso del tiempo. Un efecto aislado podría no bastar.
2. **Unos pocos controles dirigen el sistema.** Un controlador puede gobernar rotación, luz, partículas y profundidad mediante relaciones acotadas. Esto amplía la regla de jerarquía visual observada en Savalle.
3. **Procedural no significa aleatorio en el resultado.** La variación inicial se corrige en los contactos y momentos narrativos para mantener causalidad.
4. **La intensidad también se anima.** Entrar y salir de un efecto puede ser tan importante como el efecto en sí; mantenerlo al máximo toda la escena reduce contraste y legibilidad.
5. **El export es el producto.** Una capa clave puede faltar en la entrega aunque el proyecto la contenga; la revisión debe comparar preview y archivo final.

**Relación con Savalle:** ambos reducen una escena compleja a pocos movimientos o controladores principales. Savalle se centra en velocidad, impacto y corte oculto; Silva en rig de apariencia, tiempo percibido y coherencia espacial. Todavía falta estudiar referencias donde estos recursos se apliquen sobre metraje real y voz.

### Traducción a capacidades del repo

- `src/compositions/keyframeResolve.ts` resuelve canales por clip; el sistema aún no representa relaciones entre clips como «la luz sigue el giro del objeto» o «estas partículas pertenecen a este sujeto». Diseñar relaciones tipadas antes que permitir expresiones libres generadas por IA.
- `src/registry/aiMotion.ts` ofrece entradas/salidas y presets, pero una intención como «paso del tiempo» requiere coordinar varios canales y variar su intensidad por fases.
- `server/qualityService.ts` revisa estructura y fotogramas de muestra. Hace falta una revisión del MP4 final en momentos de efecto, contacto y oclusión, con comparación respecto al borrador aceptado.
