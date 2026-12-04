# Guía LLM — Element Packs y bloques AIEditor

Documento para agentes IA (Cursor, Claude, ChatGPT…) que crean **elementos reutilizables** o **bloques de timeline** para AIEditor.

## Fuentes de verdad (machine-readable)

| Recurso | Ubicación |
|---------|-----------|
| Tipos de clip + props + campos | `schema/clip-types.json` |
| Formato Element Pack | `schema/element-pack.schema.json` |
| Schema en vivo (servidor) | `GET http://localhost:3002/api/elements/schema` |
| Registry en código | `src/registry/` |

Regenerar JSON tras cambiar tipos:

```bash
npm run schema:export
```

---

## Conceptos

### Clip (bloque en timeline)

```json
{
  "type": "badge",
  "track": 2,
  "startSec": 2,
  "durationSec": 3,
  "props": {
    "texto": "MÓDULO 1",
    "emoji": "🎓",
    "estilo": "solid",
    "posicion": "top"
  }
}
```

- **FPS = 30** — duración mínima **1 segundo**
- **track 0** = vídeo, **1** = marca, **2+** = gráficos

### Element Pack (preset reutilizable)

```json
{
  "version": 1,
  "name": "Badge curso premium",
  "icon": "⭐",
  "clipType": "badge",
  "durationSec": 3,
  "props": {
    "texto": "PREMIUM",
    "emoji": "⭐",
    "estilo": "solid",
    "colorFondo": "#FFD700",
    "colorTexto": "#17363C"
  },
  "transform": { "x": 50, "y": 12, "w": 35, "h": 10, "rotation": 0, "opacity": 1, "lockAspect": false }
}
```

Importar: panel **Añadir → Mis elementos → { } Pegar LLM**

### Bloque libre (`freeblock`) — HTML + CSS total

Máxima libertad de diseño. Ideal para LLM o CSS propio:

```json
{
  "name": "Card premium",
  "icon": "🧩",
  "clipType": "freeblock",
  "durationSec": 4,
  "props": {
    "html": "<div class=\"card\"><h1 class=\"title\">Premium</h1><p class=\"sub\">Acceso completo</p></div>",
    "css": ".card { background: linear-gradient(135deg, #17363C, #5E1EF8); padding: 32px; border-radius: 16px; border: 2px solid #A8FF43; } .title { margin: 0; font-size: 48px; color: #A8FF43; } .sub { margin: 12px 0 0; color: #F3F1EC; font-size: 24px; }",
    "alineacion": "center"
  }
}
```

Los selectores CSS se **scopean automáticamente** al bloque (no afectan al resto del vídeo).

### CSS extra en cualquier bloque (`customCss`)

En badge, textbox, cta, etc. puedes añadir una capa CSS sin cambiar de tipo:

```json
{
  "clipType": "badge",
  "props": {
    "texto": "PRO",
    "customCss": ".ae-styled-root > * { letter-spacing: 0.15em; transform: skewX(-6deg); }"
  }
}
```

En el inspector: sección **CSS personalizado** (clips con transform).

---

## Colores de marca

| Token | Hex |
|-------|-----|
| Accent | `#A8FF43` |
| Teal | `#17363C` |
| Cream | `#F3F1EC` |
| Purple | `#5E1EF8` |

---

## Props multilínea

| clipType | prop | Formato |
|----------|------|---------|
| `bulletlist`, `steps`, `pricing`, `modulecard` | `items` | Una línea por ítem |
| `iconrow` | `items` | `emoji\|texto` por línea |
| `barchart` | `datos` | `etiqueta\|valor` por línea |
| `milestones` | `hitos` | `nombre\|subtítulo` por línea |

---

## API Element Packs

```
GET  /api/elements          → { system, user }
GET  /api/elements/schema   → clipTypes + elementPack schema
POST /api/elements          → guardar pack usuario
POST /api/elements/import   → { json: "..." }
DELETE /api/elements/:id
```

## Generación con IA (Claude)

### Elemento reutilizable (recomendado)

Panel **IA → Elemento reutilizable** o API directa:

```
POST /api/generar-elemento
Body: { "brief": "Tarjeta premium con gradiente teal→morado…", "count": 1 }
→ { "elementos": ElementPack[] }
```

La IA prefiere `freeblock` (HTML+CSS) para diseños custom; usa tipos estándar (`badge`, `textbox`, etc.) cuando encajan mejor.

### Bloques en timeline

```
POST /api/generar-bloques
Body: { "transcripcion": "…", "duracionSeg": 60 }
   o { "brief": "Vídeo curso módulo 1…", "duracionSec": 60 }
→ { "bloques": [{ type, track, startSec, durationSec, props }] }
```

Los tipos permitidos están en `AI_BLOCK_TYPES` (`src/registry/index.ts`).

---

## Añadir tipo nuevo (solo dev)

1. Componente en `src/components/motion/`
2. Case en `DynamicSequence.tsx`
3. Entrada en `src/registry/clipMeta.ts`
4. `npm run schema:export`

Los LLM solo combinan tipos existentes — no crean animaciones nuevas sin código.
