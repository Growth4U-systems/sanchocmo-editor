# Higgsfield — Configuración y uso

Higgsfield genera **imágenes** (Flux Pro) y **anima imágenes a vídeo** (DoP). Se usa en:

- Panel **✨ IA → 🌊 Media IA** (texto→imagen, imagen→vídeo)
- Inspector → **Animar con IA** (en clips `imageoverlay`, si Higgsfield es el proveedor de media activo)

Credenciales: [cloud.higgsfield.ai](https://cloud.higgsfield.ai/) · SDK: `@higgsfield/client/v2`

---

## 1. Obtener credenciales

1. Regístrate en [cloud.higgsfield.ai](https://cloud.higgsfield.ai/).
2. Ve a **API keys** y crea un par **KEY_ID** + **KEY_SECRET**.
3. El formato en AIEditor es siempre: `KEY_ID:KEY_SECRET` (un solo campo, separado por `:`).

---

## 2. Configurar en AIEditor

### Opción A — `.env` (recomendado)

```env
HIGGSFIELD_CREDENTIALS=tu_key_id:tu_key_secret
# Alias equivalente:
# HF_CREDENTIALS=tu_key_id:tu_key_secret

# Opcional — abrir Higgsfield por defecto en Media IA
# AI_MEDIA_PROVIDER=higgsfield
```

Reinicia el servidor (`npm run dev`).

### Opción B — Ajustes en la UI

1. **⚙ Ajustes → IA → API keys → Higgsfield**
2. Pega `KEY_ID:KEY_SECRET` → **Guardar**

Se guarda en `~/AIEditor/config.json` (o tu carpeta de workspace).

---

## 3. Verificar que funciona

```bash
curl -s http://localhost:3002/api/status | jq '{ higgsfield, higgsfieldMock, aiModels }'
```

`higgsfield: true` → credenciales detectadas.

En la UI: **✨ IA → Media IA** → proveedor **Higgsfield** → **Texto → Imagen** → escribe un prompt → **Generar**.

---

## 4. Modelos disponibles

Configurables en **⚙ Ajustes → IA → Media IA — modelo por modo**:

| Modo | Modelo por defecto | Alternativas |
|------|-------------------|--------------|
| Texto → Imagen | Flux Pro Kontext Max | Flux Pro Kontext |
| Imagen → Vídeo | DoP Turbo | DoP Standard, DoP Lite |

También puedes cambiar el modelo en el panel **Media IA** antes de generar.

---

## 5. Flujo profesional recomendado

1. **Texto → Imagen** con Flux (genera la escena)
2. Pulsa **✨ Animar con DoP** en el resultado (pipeline sin volver a subir archivo)
3. **+ Añadir al timeline** en el playhead actual

Para imágenes ya en el proyecto: **Inspector** → clip imagen → **Animar con IA** (usa el proveedor de media configurado en Ajustes).

---

## 6. Dónde se guardan los archivos

| Situación | Carpeta |
|-----------|---------|
| **Proyecto abierto** | `{proyecto}/assets/images/hf_img_*.jpg` · `assets/videos/hf_vid_*.mp4` |
| **Sin proyecto** | `~/AIEditor/assets/images/` · `assets/videos/` |

---

## 7. Imagen → Vídeo y URLs locales

Higgsfield necesita una URL pública para animar imágenes. El servidor:

1. Detecta URLs `localhost` del editor
2. Sube la imagen al CDN de Higgsfield automáticamente
3. Ejecuta DoP con esa URL pública

No necesitas exponer tu Mac a internet.

---

## 8. Errores frecuentes

| Mensaje | Causa | Solución |
|---------|-------|----------|
| Credenciales inválidas | KEY_ID o SECRET incorrectos | Revisa el formato `ID:SECRET` en Ajustes |
| Sin créditos | Saldo agotado | Recarga en cloud.higgsfield.ai |
| Moderación / NSFW | Prompt bloqueado | Reformula el prompt |
| No se encontró imagen local | URL de asset no resuelta | Vuelve a subir la imagen o genera de nuevo |

---

## 9. Tests E2E (desarrollo)

Con `AI_MOCK=1` los endpoints Higgsfield devuelven assets de prueba sin llamar a la API:

```bash
npm run test:e2e
```

---

## 10. MiniMax vs Higgsfield

| Proveedor | Fortaleza | Modos |
|-----------|-----------|-------|
| **MiniMax** | Texto→vídeo, vídeo cinematográfico | Texto→Vídeo, Imagen→Vídeo |
| **Higgsfield** | Imágenes Flux + animación DoP | Texto→Imagen, Imagen→Vídeo |

El proveedor por defecto se elige en **⚙ Ajustes → IA → Proveedor al abrir Media IA**. El endpoint unificado `/api/media/img2video` enruta según esa preferencia (con fallback si falta la key del proveedor elegido).
