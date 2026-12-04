# MiniMax M3 — Configuración y uso

MiniMax **Hailuo 2.3** (línea M3) genera vídeos desde texto o anima imágenes. Se usa en:

- Panel **✨ IA → 🌊 Media IA** (text2video, img2video)
- Inspector → **Animar con IA** (en clips `imageoverlay`)

API oficial: `https://api.minimax.io` · Modelo por defecto: `MiniMax-Hailuo-2.3`

---

## 1. Obtener API key

MiniMax tiene **dos tipos de key** — no son intercambiables:

| Tipo | Uso | Dónde obtenerla |
|------|-----|-------------------|
| **Subscription Key** | Token Plan + Credits (texto, agentes, etc.) | Billing → Token Plan |
| **API Key pay-as-you-go** | **Generación de vídeo** y facturación por uso | [platform.minimax.io](https://platform.minimax.io/) → Account Management → **API Keys** |

> **Importante:** Si tu Token Plan muestra cuota al 98% pero el vídeo falla con *"Token Plan usage limit reached"*, es porque la cuota de **vídeo es 0/0** en tu plan (bug conocido del panel MiniMax). Necesitas la **API Key pay-as-you-go** o **Credits** que cubran vídeo.

1. Regístrate en [MiniMax Platform](https://platform.minimax.io/).
2. Crea una **API Key** (Open Platform, pay-as-you-go) con permisos de video generation.
3. Asegúrate de tener saldo o créditos para vídeo.

---

## 2. Configurar en AIEditor

### Opción A — `.env` (recomendado para desarrollo)

```bash
cp .env.example .env
```

Edita `.env`:

```env
MINIMAX_API_KEY=tu_key_aqui

# Opcional — cambiar modelo
# MINIMAX_MODEL=MiniMax-Hailuo-2.3
# MINIMAX_IMG2VID_MODEL=MiniMax-Hailuo-2.3-Fast
```

Reinicia el servidor (`npm run dev` o `npm run ia`).

`.env` tiene **prioridad** sobre Ajustes.

### Opción B — Ajustes en la UI

1. Abre el editor → **⚙ Ajustes**
2. Campo **MiniMax M3 (text/img → vídeo)**
3. Pega la key → **Guardar**

Se guarda en `~/AIEditor/config.json` (o tu carpeta de workspace).

---

## 3. Verificar que funciona

```bash
curl -s http://localhost:3002/api/status | jq '{ minimax, minimaxModel, storage }'
```

`minimax: true` → key detectada. `minimaxModel` muestra el modelo activo (p. ej. `MiniMax-Hailuo-2.3`).

En la UI: **✨ IA → Media IA** → proveedor **MiniMax** → escribe un prompt corto → **Generar**.

---

## 4. Dónde se guardan los vídeos generados

| Situación | Carpeta |
|-----------|---------|
| **Proyecto abierto** | `{carpeta-proyecto}/assets/videos/gen_*.mp4` |
| **Sin proyecto activo** | `~/AIEditor/assets/videos/gen_*.mp4` |

Lo mismo aplica a imágenes subidas o generadas: van a `assets/images/` del **proyecto activo** o del **workspace global**.

Los **renders MP4** exportados van a `{proyecto}/renders/` o `~/AIEditor/renders/`.

El timeline del proyecto guarda **URLs** a esos archivos en `project.json` — no copia los bytes dentro del JSON.

---

## 5. Parámetros API

### Texto → Vídeo

```
POST /api/minimax/text2video
```

```json
{
  "prompt": "A professor in a modern studio explaining sales",
  "durationSeconds": 6,
  "aspectRatio": "16:9"
}
```

| Campo | Valores |
|-------|---------|
| `aspectRatio` | `16:9`, `9:16` → 1080P · `1:1` → 768P |
| `durationSeconds` | Se normaliza a **6** o **10** s (Hailuo 2.3) |

Respuesta **SSE** → evento final `{ "done": true, "assetUrl": "..." }`.

### Imagen → Vídeo

```
POST /api/minimax/img2video
```

```json
{
  "imageUrl": "http://localhost:3002/user-assets/images/foto.jpg",
  "prompt": "Subtle cinematic motion",
  "durationSeconds": 6
}
```

- Campo interno MiniMax: `first_frame_image` (URL pública o base64).
- La imagen debe estar ya subida (`POST /api/assets/upload?type=image`).
- Para producción, la URL debe ser accesible desde internet (MiniMax descarga la imagen).

---

## 6. Modelos soportados

| Variable `.env` | Modelo | Uso |
|---------------|--------|-----|
| `MINIMAX_MODEL` | `MiniMax-Hailuo-2.3` (default) | Texto → vídeo |
| `MINIMAX_IMG2VID_MODEL` | igual que arriba | Imagen → vídeo |

Alternativas: `MiniMax-Hailuo-2.3-Fast` (más rápido), `MiniMax-Hailuo-02` (legacy).

---

## 7. Pruebas E2E

```bash
# Tests API sin llamar a MiniMax (validación, storage, upload)
npm run test:e2e

# Generación real (consume créditos API)
E2E_LIVE_MINIMAX=1 MINIMAX_API_KEY=tu_key npm run test:e2e
```

---

## Errores frecuentes

| Error | Causa |
|-------|--------|
| `Falta MINIMAX_API_KEY` | Key no en `.env` ni Ajustes |
| `MiniMax API key inválida (401)` | Key inválida o expirada |
| `Tiempo agotado` | Generación lenta; reintenta |
| `Insufficient account balance` | Sin créditos en MiniMax |
| Vídeo no en timeline tras generar | Pulsa **+ Añadir a timeline** en Media IA |

---

Ver también: `docs/ia.md`, `docs/servidor-ia.md`.
