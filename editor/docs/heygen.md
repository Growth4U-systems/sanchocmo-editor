# HeyGen — Avatares que hablan

HeyGen genera un **vídeo de un avatar diciendo tu guion**. En AIEditor se usa en:

- Panel **✨ IA → 🖼️ Media IA → 🧑‍💼 Avatar que habla**
- Agentes externos por MCP (`aieditor_heygen_*`, ver [`mcp.md`](mcp.md))

El vídeo resultante es un clip de vídeo normal del proyecto: se puede recortar, transcribir,
subtitular por palabra y montar con IA como cualquier otro.

API: v3 de HeyGen (`https://api.heygen.com/v3`) · Servicio: `server/heygenService.ts`

---

## 1. Obtener la API key

1. Entra en [app.heygen.com → API](https://app.heygen.com/developers/api).
2. Genera una API key.

La API de HeyGen se factura aparte del uso de la web: es un **monedero de saldo en USD** que se
descuenta **por segundo de vídeo generado**. Si no hay saldo, la generación falla con un aviso de
saldo insuficiente. **Probar conexión** muestra el saldo restante.

### Cuánto cuesta

El precio depende del motor, y la diferencia es grande:

| Motor | Para qué | Coste |
|---|---|---|
| **Avatar III** | Gemelos digitales grabados en vídeo. El panel lo elige por defecto si el avatar lo admite | ≈ 0,010 USD/s (≈ 0,60 USD/min), medido en octubre de 2026 |
| Avatar IV | Más expresivo; avatares de foto | Varias veces más caro (tarifa en el panel de HeyGen) |
| Avatar V | Máxima fidelidad, solo gemelos digitales | Varias veces más caro |

- Si no se indica motor, HeyGen usa **Avatar IV**. Por eso el panel preselecciona Avatar III.
- En Avatar III, 720p y 1080p cuestan lo mismo.
- La tarifa oficial está en [app.heygen.com → API → Pricing](https://app.heygen.com/developers/api?modal=pricing).
  Para conocer el precio real de tu cuenta, genera una frase de 5 segundos y compara el saldo
  antes y después.

---

## 2. Configurar en AIEditor

### Opción A — Ajustes (recomendado)

1. **⚙ Ajustes → IA → Imagen y vídeo → HeyGen**
2. Pega la key → **Guardar ajustes**
3. **Probar conexión** comprueba la key guardada y muestra el saldo si la cuenta lo expone

Se guarda en `config.json` de tu carpeta de trabajo (permisos 600).

### Opción B — `.env`

```env
HEYGEN_API_KEY=tu_api_key
```

Reinicia el servidor. Lo guardado en Ajustes tiene prioridad sobre `.env`.

---

## 3. Generar un avatar

1. **Avatar** — «Mis avatares» lista los de tu cuenta (gemelos digitales, avatares de foto);
   «Públicos», los de HeyGen.
2. **Voz** — un avatar propio suele traer su voz: se selecciona sola al elegirlo. Puedes cambiarla
   por otra de «Mis voces» (clonadas) o de las públicas, filtradas por idioma. «Escuchar muestra»
   reproduce un ejemplo.
3. **Formato** — sale ya en el formato del proyecto (16:9, 9:16 o 1:1).
4. **Guion** — el texto exacto que dirá. El contador estima la duración (~15 caracteres por segundo).
5. **Generar avatar** — tarda entre 2 y 10 minutos según la duración.
6. **+ Añadir al timeline** — lo inserta en el playhead. El archivo ya está en
   `{proyecto}/assets/videos/heygen_*.mp4`.

Opciones avanzadas: resolución, motor, velocidad de la voz (0,5×–1,5×) y fondo de color liso.

- **Resolución**: en «Automática» el vídeo sale a **1280×720**. Si el avatar va a ocupar toda la
  pantalla en un proyecto 1080p, elige 1080p. Para un recuadro pequeño, 720p basta.
- **Motor**: ver «Cuánto cuesta».
- **Tiempos reales de generación** (Avatar III): una frase de 5 s tarda alrededor de 1 minuto;
  un clip de 96 s, unos 2,5 minutos.

### Consejos de guion

- Escribe los nombres como se escriben: la voz en español pronuncia bien «Claude» y «ChatGPT».
- Frases cortas con puntos: el avatar hace la pausa. Evita comillas y símbolos.
- El avatar habla más rápido que una grabación espontánea: cuenta con un 20–25 % menos de duración.
- **Volumen**: el audio del avatar sale unos 7 dB más alto que una grabación de cámara normal. Si
  convive en el timeline con voz real, baja el volumen del clip (≈ 45 %).

El último avatar y la última voz usados se recuerdan en ese navegador.

### Si la espera se corta

HeyGen sigue generando aunque cierres el panel, recargues el editor o se agote la espera
(20 minutos). El panel muestra entonces **«Hay un avatar encargado a HeyGen sin descargar»** con
el botón **Recuperar**, que descarga ese mismo vídeo **sin volver a gastar créditos**.

---

## 4. Sustituir tu cámara por un avatar

Caso: un vídeo ya grabado (tú a cámara + grabación de pantalla) que quieres rehacer con un avatar
diciendo el mismo guion.

El problema es la sincronía: el avatar no habla a tu ritmo, así que lo que se ve en pantalla deja
de cuadrar con lo que se oye («le damos aquí…»). La solución es reajustar la **pantalla**, que no
lleva voz: cada frase del guion es un punto de sincronía, y el tramo de pantalla entre dos frases
se acelera o frena para durar lo que tarda el avatar en decirla.

### Pasos

1. **Guion por frases.** Transcribe tu grabación (pestaña Subtítulos), límpiala y guárdala en un
   `.txt` con **una frase por línea**. Mantén el orden y las palabras clave de cada frase: se usan
   para localizarla en las dos grabaciones.
2. **Genera el avatar** con ese guion (todas las líneas seguidas) en IA → Media IA → Avatar que
   habla. Un clip por cada grabación de pantalla.
3. **Reajusta y monta** (no gasta saldo; necesita el servidor en marcha):

   ```bash
   npx tsx scripts/avatar-resync.mts \
     --screen pantalla.mov --original camara.mov --avatar avatar.mp4 \
     --script guion.txt --out parte1.mp4 --pip br --crop-top 48
   ```

   | Opción | Qué es |
   |---|---|
   | `--screen` | Grabación de pantalla original |
   | `--original` | Grabación con tu voz (cámara o audio); solo sirve para localizar cada frase |
   | `--avatar` | Vídeo generado por HeyGen |
   | `--script` | El guion, una frase por línea |
   | `--pip br\|bl\|none` | Esquina del recuadro del avatar (448×252, esquinas redondeadas) o sin recuadro |
   | `--crop-top` | Píxeles a recortar por arriba tras escalar la pantalla a 1920 (la barra de menús de macOS son 48) |
   | `--dry` | Solo muestra el plan de sincronía, sin montar |

4. **Sustituye en el timeline** el clip original por el resultado (`+ Añadir` o Media).

La herramienta imprime el plan: qué tramo de pantalla va con qué tramo del avatar y a qué
velocidad. Marca los tramos por encima de ×1,8: suelen ser frases donde recortaste mucho texto;
si se ven atropellados, devuelve algo de texto a esa línea o baja la velocidad de la voz al 90 %.

Si menos del 80 % del guion se reconoce en el avatar, se detiene: el `--script` no es el que dijo.

Para una parte en la que solo sales tú a cámara (sin pantalla), no hace falta reajuste: sustituye
el clip por el del avatar y desplaza el resto.

Lógica en `server/avatarResync.ts` (anclas por frase, plan de tramos y grafo de ffmpeg).

---

## 5. Endpoints

| Método | Ruta | Qué hace |
|---|---|---|
| GET | `/api/heygen/avatars?ownership=private\|public&token=` | Avatares (`items`, `nextToken`) |
| GET | `/api/heygen/voices?type=public\|private&language=&gender=&token=` | Voces |
| GET | `/api/heygen/account` | Comprueba la key; devuelve `billingType` y `remainingBalance` |
| POST | `/api/heygen/avatar` (SSE) | Genera y guarda el vídeo |
| POST | `/api/heygen/resume` (SSE) | Recupera un vídeo ya encargado por su `videoId` |

Cuerpo de `POST /api/heygen/avatar`:

```json
{
  "script": "Hola, soy Marta…",
  "avatarId": "lk_…",
  "voiceId": "…",
  "aspectRatio": "9:16",
  "resolution": "1080p",
  "speed": 1,
  "engine": "avatar_iii",
  "backgroundColor": "#00b140",
  "projectId": "mi-proyecto"
}
```

Solo `script`, `avatarId` y `voiceId` son obligatorios. Sin `engine`, HeyGen usa Avatar IV (más caro);
sin `resolution`, 720p. Eventos SSE:

```
data: {"status":"queued","pct":5}
data: {"videoId":"v_…"}
data: {"status":"generating","pct":41}
data: {"done":true,"assetUrl":"/project-assets/mi-proyecto/videos/heygen_….mp4","type":"video","videoId":"v_…"}
```

Si se agota la espera: `{"error":"…","pending":true,"videoId":"v_…"}` — ese `videoId` sirve para
`/api/heygen/resume`.

---

## 6. Variables de entorno

| Variable | Uso |
|---|---|
| `HEYGEN_API_KEY` | API key (alternativa a Ajustes) |
| `HEYGEN_TIMEOUT_MS` | Espera máxima de una generación (por defecto 1200000 = 20 min) |
| `HEYGEN_API_BASE` | Base de la API (por defecto `https://api.heygen.com`) |
| `HEYGEN_MOCK=1` | Simula HeyGen sin red ni créditos (`AI_MOCK=1` también lo activa) |

---

## 7. Problemas frecuentes

| Mensaje | Causa |
|---|---|
| «HeyGen rechazó la API key» | Key mal copiada, revocada o de otra cuenta |
| «Sin saldo suficiente en HeyGen» | La cuenta no tiene saldo o plan de API |
| «Ese avatar no se puede usar por API» | El avatar aún se está entrenando o tu plan no lo incluye |
| «HeyGen está limitando las peticiones» | Demasiadas llamadas seguidas; espera un momento |
| La lista «Mis avatares» sale vacía | La cuenta no tiene avatares propios; usa «Públicos» |

## 8. Límites actuales

- Un avatar por clip, con guion escrito. No se envía audio propio para sincronizar labios.
- El panel no muestra el coste antes de generar: solo la duración estimada.
- Sustituir la cámara por un avatar se hace con el script de la sección 4, no desde el panel.
- El fondo transparente no está disponible: el clip de vídeo del editor no se puede colocar libremente
  encima de otro. Para recortarlo después, usa un fondo de color liso.
