# Vídeo real: subtítulos por palabra, zoom, silencios y sonido

Lo que convierte una toma de alguien hablando en un reel montado. Todo funciona **sin IA ni tokens** desde el editor, y los agentes disponen de las mismas operaciones por MCP.

## Subtítulos palabra a palabra

- **Editor**: Subtítulos → transcribir → estilo **Palabra a palabra** → generar.
- **Agentes**: `aieditor_add_captions` (transcribe en local y escribe los clips).

Se crea un clip `wordcaptions` **por cada clip de vídeo**, con las palabras del tramo de archivo que ese clip muestra. Por eso siguen bien colocados tras cortar silencios o partir el vídeo. Conviene subtitular *después* de cortar.

| Prop | Qué hace |
|------|----------|
| `words` | `[{ text, start, end, emphasis? }]`, tiempos en segundos del archivo de origen |
| `maxPalabras`, `maxCaracteres` | Tamaño de cada grupo (2–4 palabras se lee mejor). Los grupos se cortan en pausas y puntuación, no cada N palabras |
| `resalte` | Cómo se marca la palabra que se dice: `color`, `escala` o `ninguno` |
| `colorActivo`, `colorEnfasis`, `colorTexto` | Colores. El énfasis se marca solo en cifras y palabras en mayúsculas, una por grupo |
| `fondo`, `tamano`, `mayusculas`, `fontFamily` | Aspecto |

La caja por defecto queda en la franja central-baja, dentro de la zona segura de Reels/Shorts/TikTok.

**Tiempos**: Whisper local con alineación DTW. Sin ella los tiempos por palabra se desvían hasta un segundo cerca de las pausas; con ella el error medido es de ~0,2 s. La transcripción se guarda en `<proyecto>/.cache/transcripts/`, así que volver a subtitular es instantáneo.

Los subtítulos por palabra también se exportan a SRT/VTT (una entrada por grupo).

Código: `src/utils/wordTiming.ts` (palabras, grupos, énfasis), `src/components/motion/WordCaptions.tsx`, `generateWordCaptionClips` y `resyncCaptions` en `src/editor/utils/captions.ts`, `server/projectMediaOps.ts`.

## Zoom / punch-in

Tramos en los que la imagen se acerca a un punto: para subrayar una frase o cambiar de plano sin cortar.

- **Editor**: selecciona el vídeo → Inspector → **Zoom / punch-in** → *+ Zoom en el cursor*.
- **Agentes**: operación `setVideoZoom` (`atSec`, `durationSec`, `scale`, `x`, `y`, `style: "corte" | "suave"`).

Se guardan en `props.zooms` del clip de vídeo como `{ start, end, scale, x, y, ramp }` (frames locales; `ramp: 0` = por corte). Al partir el clip, recortarlo o quitar silencios, cada trozo conserva los zooms que caen en él. La revisión de oficio cuenta un zoom como novedad visual.

Código: `src/compositions/videoZoom.ts`, `ZoomEditor.tsx`.

## Transiciones entre planos

Lo normal es el corte seco. Cuando el cambio lo pide (nueva sección, cambio de tema), hay tres transiciones que **mezclan de verdad** los dos planos de vídeo, en lugar de tapar el corte con una cortinilla:

| Subtipo | Qué hace |
|---------|----------|
| `crossfade` | Disolvencia: un plano se funde en el otro |
| `slideover` | El plano nuevo entra deslizando por encima |
| `zoomthrough` | El plano que sale se acerca y se desvanece sobre el que entra |

- **Editor**: clic derecho en un clip → insertar transición, o Inspector de la transición → Tipo.
- **Agentes**: operación `addTransition` con ese `subtipo`.

Durante su ventana, la transición pinta ambos planos: el que sale sigue más allá de su corte y el que entra empieza antes (si no tiene metraje previo, se queda en su primer fotograma hasta el corte). El sonido corta en seco. Solo se aplican entre dos clips de vídeo; en cualquier otro caso se ven como un fundido clásico. La revisión de oficio avisa si más de un tercio de los cortes llevan transición.

Código: `src/components/transitions/RealTransition.tsx`.

## Quitar silencios

- **Editor**: Subtítulos → *Quitar silencios* (ya existía).
- **Agentes**: `aieditor_remove_silences` (`noiseDb`, `minSilenceSec`).

Parte el vídeo en los tramos con voz y desplaza el resto de clips para que sigan sincronizados.

## Sonido

**Efectos**: cinco efectos sintetizados por el propio editor con ffmpeg — sin descargas ni licencias de terceros — en `<workspace>/sfx/`: `whoosh`, `pop`, `click`, `impact`, `riser`.

- **Editor**: Audio → *Efectos de sonido* → se coloca con su golpe en el cursor.
- **Agentes**: operación `addSfx` (`kind`, `atSec` = instante del golpe visual).

El clip se adelanta lo necesario para que el **pico** del sonido caiga en el frame pedido. Llevan el rol de audio `efecto`, que no cuenta como voz (no hace bajar la música).

Son síntesis sencilla: sirven para acentuar. Para efectos grabados, sube los tuyos a Media → Audio y colócalos como cualquier pista.

**Ritmo de la música**:

- **Editor**: Audio → pista con rol *Música fondo* → *♪ Marcar golpes*. Pone un marcador en cada golpe; los clips se imantan a los marcadores al moverlos o recortarlos.
- **Agentes**: `aieditor_music_beats` devuelve `bpm`, `beats` (segundos del archivo) y `confidence`.

Es una estimación por autocorrelación (`server/beatService.ts`): en pistas de pulso claro el error medido es de 4–5 ms; con `confidence` baja, no te fíes.
