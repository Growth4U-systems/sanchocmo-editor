# Panel IA — Guía de uso

El panel **IA** del editor (panel izquierdo, icono ✨) tiene **4 pestañas**: 💬 Chat, 🎬 Montar proyecto, ✨ Añadir a la escena y 🖼️ Media IA. Cada una llama a endpoints distintos del servidor (`localhost:3002`).

Consulta [la entrega IA V3 y sus pendientes](IA_V3_ESTADO.md) para las mejoras de
borradores, comparación, revisión de render y campos editables. Las secciones
Montar proyecto / Añadir a la escena de esta guía describen los servicios también usados por otros paneles.

## Requisitos previos

Configura en **⚙ Ajustes** → **IA** (proveedores) y **Modelo por función**:

| Proveedor | Para qué |
|-----|----------|
| **Claude** / **Claude Code (local)** / **Codex (local)** / **OpenAI** / **MiniMax** / **Personalizado** (Ollama, OpenRouter…) | Chat del agente, texto JSON, gráficos, elementos, montaje |
| **MiniMax** | Texto→vídeo e imagen→vídeo (tab Media IA) |
| **Higgsfield** (`KEY_ID:KEY_SECRET`) | Texto→imagen e imagen→vídeo (tab Media IA) |
| **HeyGen** (API key) | Avatar que dice tu guion (tab Media IA → Avatar que habla) — ver `heygen.md` |

`GET /api/ai/models` devuelve catálogo + selección actual. El **selector de IA** (🤖) permite cambiar el proveedor de esa función; si no está conectado, se informa del problema sin sustituirlo automáticamente.

**Movimiento**: la IA genera gráficos con motion en tres vías — presets nombrados (`props.motion`: hero, lower-third, kpi, panel, cta, soft), entrada/salida por props, y keyframes (`animations`) editables luego en la timeline (◆) y en el inspector (sección Movimiento).

---

## 💬 Chat — Agente del editor

**Endpoints:** `POST /api/agent-step` (bucle con tool-use nativo, SSE) con fallback a `POST /api/agent-plan` (plan de un turno).

Pide cambios en lenguaje natural ("acorta la intro a 5s y añade un CTA al final") y el agente edita la timeline con herramientas tipadas (`addClip`, `trimClip`, `moveClip`, `setClipProps`, `getClip`, `findClips`…). El texto llega en streaming con proveedores Anthropic.

- Las herramientas se ejecutan sobre una **copia**: nada toca tu timeline hasta que pulsas **Aplicar**.
- **La propuesta se ve en todo el editor antes de aplicarla.** En el chat, cada cambio aparece en lenguaje normal («Cambia Título «Bienvenida» · dura 8 s → 5 s») con una casilla. En el timeline, lo que cambia va en ámbar, lo que se quita en rojo rayado y lo nuevo o lo que cambia de sitio como un bloque discontinuo. Encima del lienzo, un aviso permite alternar **Ahora / Con la propuesta**.
- **Aceptación cambio a cambio**: desmarca los que no quieras y pulsa **Aplicar N de M**. Pulsar un cambio lleva al clip. Si has editado a mano un clip que la propuesta toca, se avisa en vez de pisarlo.
- Los borradores se guardan con el proyecto y un refinamiento fallido conserva el anterior. Aplicar es un único paso de deshacer.
- **La IA ve lo que tú ves**: sobre el campo de texto hay chips con el clip seleccionado y la posición del cursor. Pulsa un chip para no enviarlo en ese mensaje.
- **Desde el clip**: clic derecho → **✨ Pedir a la IA…**, o el botón del inspector, abren el chat con ese clip como contexto.
- El agente ve el resultado de cada herramienta (incluidos errores) y puede corregirse o encadenar pasos (máx. 8 vueltas).
- **🔍 Analizar y sugerir mejoras** (Director IA, `POST /api/director`): sugerencias proactivas de una acción cada una, con Aplicar/Descartar.
- El historial del chat se guarda por proyecto; la **memoria del proyecto** (🧠 Contexto) se inyecta en todas las funciones (`POST /api/project-context` la deduce).
- Proveedores sin function calling (Claude Code CLI, servidores locales antiguos) usan automáticamente el plan clásico de un turno.

---

## 🎬 Crear — Montaje multi-asset

**Endpoint:** `POST /api/montar-proyecto`

Crea un vídeo completo a partir de varios archivos.

### Pasos

1. Escribe un **brief** global (duración, tono, objetivo).
2. Sube archivos:
   - **Timeline** — entran al vídeo (vídeos, logos, música).
   - **Referencia** — solo guían el estilo visual.
3. Describe cada archivo.
4. Elige subtítulos (no / lower third / centrados).
5. **Montar vídeo con IA** → revisa la propuesta → **Aplicar**.

---

## ✨ Añadir a la escena y biblioteca de elementos

Esto YA NO es un único tab con un toggle [Timeline]/[Biblioteca] (arquitectura antigua,
descrita en una versión previa de esta guía). Hoy son dos entradas distintas:

- El tab del panel IA **✨ Añadir a la escena** (`AnadirBloquePanel.tsx`) genera bloques
  sobre el vídeo actual.
- **✨ Crear con IA**, dentro del panel de **Biblioteca** (elementos personalizados, no
  el panel IA), genera un preset reutilizable (`ElementCreateWithIa.tsx`).

### Añadir a la escena — Bloques sobre el vídeo

**Endpoint:** `POST /api/generar-bloques`

Genera bloques gráficos (títulos, badges, listas, CTA…) que se colocan en pistas de gráficos (track ≥ 2).

**Flujo:**

1. Si ya transcribiste el vídeo, la IA lo usa automáticamente.
2. Escribe en el textarea qué gráficos quieres (brief).
3. Selecciona un **Estilo visual** (chip): Neón, Minimal oscuro, Premium dorado, Bold morado.
4. Opcional: sube hasta **3 referencias de estilo** (imagen o vídeo).
5. **Generar gráficos** → revisa el resultado → **Aplicar al timeline**.

**Generar para un tramo específico:** selecciona un clip de vídeo en el timeline antes de generar. Aparece un badge con el tramo (ej. `🎬 0:05 – 0:20`). La IA restringirá los bloques generados a ese intervalo.

**Ajustar resultado:** tras generar, aparece un campo "Ajustar…" → escribe correcciones → **→ Refinar** (re-llama al endpoint con el brief de corrección). Se mantiene la sesión.

### Biblioteca → ✨ Crear con IA — Presets reutilizables

**Endpoints:** `POST /api/generar-elemento` · `POST /api/refinar-elemento`

Genera un preset reutilizable que puedes guardar en tu biblioteca o insertar directamente en el timeline. Se abre desde el panel de **Biblioteca** (elementos personalizados), no desde el panel IA.

**Flujo:**

1. Selecciona el **Tipo de elemento** (chip): Badge, CTA, Precio, Lista, Stat, Cita.
2. Describe el elemento en el textarea.
3. Selecciona un **Estilo visual**.
4. Opcional: sube **una imagen de referencia** de estilo.
5. **Generar elemento** → revisa el preview.
6. Haz clic en **Guardar en biblioteca** (💾) o **+ Añadir al timeline** (🎬).

**Refinar elemento:** tras generar, aparece "Refinar…" → describe cambios → **→ Refinar**. No regenera desde cero.

También puedes refinar elementos ya guardados en biblioteca desde **✎ editar elemento** → **Refinar con IA**.

### Historial de sesión (ambos modos)

Las últimas **5 generaciones** de la sesión se guardan en memoria (no persiste al cerrar el editor). Aparece la sección **Historial** al hacer scroll. Haz clic en una entrada para recuperar ese resultado.

---

## 🌊 Media IA — Generar vídeo o imagen

**Endpoints:** MiniMax (`/api/minimax/*`) · Higgsfield (`/api/higgsfield/*`) · HeyGen (`/api/heygen/*`)

| Proveedor | Modo | Descripción |
|-----------|------|-------------|
| MiniMax | Texto → Vídeo | Escena desde prompt |
| MiniMax | Imagen → Vídeo | Sube imagen base + movimiento |
| Higgsfield | Texto → Imagen | Imagen desde prompt |
| Higgsfield | Imagen → Vídeo | Anima una imagen subida |
| HeyGen | Avatar que habla | Un avatar de tu cuenta dice el guion que escribas |

Tras generar, usa **+ Añadir a timeline** para insertar el asset en el playhead actual.

---

## Flujo recomendado

```
1. Subir vídeo principal → Transcribir (herramientas de vídeo)
2. Tab Montar proyecto → vídeo nuevo desde cero con varios assets
   Tab Añadir a la escena → mejorar vídeo existente con bloques sobre el timeline
   Biblioteca → ✨ Crear con IA → presets reutilizables (fuera del panel IA)
3. Media IA → B-roll o imágenes que falten
4. Exportar MP4
```

---

## Paso a paso para probar el sistema nuevo

### 1. Probar Añadir a la escena

```
1. Abre un proyecto con un vídeo en el timeline
2. Panel IA → tab "✨ Añadir a la escena"
3. Escribe: "3 puntos clave con badge y CTA al final"
4. Selecciona estilo "Neón"
5. Clic en "✨ Generar gráficos"
6. Revisa los bloques generados
7. Clic "Aplicar al timeline" → verifica que aparecen en el timeline
```

### 2. Probar Generar para tramo seleccionado

```
1. Haz clic en un clip de vídeo en el timeline
2. Con el clip seleccionado, ve al panel IA → Añadir a la escena
3. Observa el badge "🎬 0:XX – 0:XX" — indica el tramo del clip
4. Escribe un brief y genera → los bloques deben tener startSec/durationSec
   dentro del rango del clip
```

### 3. Probar Ajustar tras generar

```
1. Genera gráficos (pasos 1-5 de arriba)
2. En el campo "Ajustar…" escribe: "Hazlo más llamativo, añade un badge extra"
3. Pulsa "→ Refinar" o Enter
4. Verifica que el resultado cambia sin perder el contexto
```

### 4. Probar Biblioteca → Crear con IA

```
1. Panel Biblioteca (elementos personalizados) → botón "✨ Crear con IA"
2. Selecciona tipo "CTA"
3. Escribe: "CTA para suscribirse con botón con el color de acento"
4. Selecciona estilo "Premium dorado"
5. "✨ Generar elemento"
6. Clic en 💾 para guardar → ve a panel Proyecto → Biblioteca → verifica que aparece
7. O clic en 🎬 para añadir al timeline directamente
```

### 5. Probar historial de sesión

```
1. Genera un elemento en modo Biblioteca
2. Genera otro con un brief diferente
3. Genera un tercero
4. Haz scroll en el panel → verifica que aparece "Historial"
5. Haz clic en una entrada anterior → el resultado debe recuperarse
```

---

## Contexto de proyecto automático

El editor inyecta automáticamente en cada petición:
- **Duración total** del proyecto en segundos
- **Número de clips** de vídeo y gráficos
- **Si hay transcripción** disponible

No necesitas mencionar esto en el brief — la IA ya lo sabe.

---

## Dónde se guardan los archivos

| Tipo | Con proyecto abierto | Sin proyecto |
|------|---------------------|--------------|
| Assets subidos / generados | `{proyecto}/assets/` | `~/AIEditor/assets/` |
| Renders MP4 | `{proyecto}/renders/` | `~/AIEditor/renders/` |
| Config y keys | `~/AIEditor/config.json` | — |
| Proyecto (timeline JSON) | `{proyecto}/project.json` | — |
| Biblioteca de elementos | `{workspace}/elements/*.json` + `customElements` en proyecto |

---

## Solución de problemas

| Mensaje | Solución |
|---------|----------|
| Falta API key | Ajustes → añade Claude/OpenAI/MiniMax/Higgsfield |
| No se pudo extraer JSON | Brief más concreto; el modelo reintentará automáticamente |
| Sin bloques válidos | Revisa que el brief no sea ambiguo; prueba otro estilo |
| Necesitas al menos un archivo de timeline | En Crear, no uses solo referencias |
| Error al subir referencia | Máx 10 MB, formatos jpg/png/mp4/webm |
| MiniMax: Token Plan sin cuota | Configura API key pay-as-you-go en Ajustes |

Documentación técnica de endpoints: `docs/servidor-ia.md`  
Sistema completo: `docs/SISTEMA.md`
