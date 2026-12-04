# Marca — personaliza intro, outro, marca de agua y la IA

AIEditor no lleva una marca fija: todo lo que ves como "marca" en los vídeos sale de **⚙ Ajustes → Marca** y se guarda en `config.json` de tu carpeta de trabajo (`brand`).

## Qué puedes configurar

| Campo | Dónde se usa |
|---|---|
| **Nombre** | Intro (si no hay eslogan), outro (si no hay web), contexto de los prompts IA («…para la marca «X»») |
| **Eslogan** | Bajo el logo en la intro |
| **Web** | Texto de la outro (`urlWeb` del clip lo sobreescribe) |
| **Logo** | Intro, outro, marca de agua, bloque *Logo reveal*. SVG/PNG/JPG/WebP; se copia a `{workspace}/brand/` y se sirve en `/brand-assets/…` |
| **Colores** | `primary`, `accent`, `secondary`, `text`, `cream`, `teal` — intro/outro, bloques y prompts IA |

## Cómo llega a los componentes

- **Editor y previews**: `src/editor/brandStore.ts` lee `/api/config` → `brand` y lo pasa como `inputProps.brand` al `<Player>`.
- **Render**: `server/brandService.ts` inyecta `brand` en los `inputProps` del render (logo absolutizado al servidor).
- **Componentes**: `useBrand()` (`src/brand/BrandContext.tsx`) devuelve `{ name, tagline, web, logoSrc, colors }` con defaults de `src/brand/config.ts` y `src/brand/colors.ts`.
- **IA**: el servidor llama a `setBrandContext()` en cada petición; los prompts usan `brandColorsDoc()` y `brandSuffix()` (`src/registry/aiPrompts.ts`).

## Defaults (sin configurar nada)

```ts
// src/brand/colors.ts
primary   #6366F1   // índigo
accent    #22D3EE   // cian (CTAs, detalles)
secondary #A5B4FC
text      #0F172A
teal      #0F172A   // fondo oscuro
charcoal  #1E293B
cream     #F8FAFC   // texto sobre oscuro
```

Fuente por defecto: **Figtree** (Google Fonts). Cada bloque puede elegir otra (`fontFamily`, ver `src/brand/googleFonts.ts`).

## Añadir un color a la paleta

1. `src/brand/colors.ts` → nueva clave.
2. `src/brand/BrandContext.tsx` → se recoge automáticamente si el usuario lo guarda con el mismo nombre en `brand`.
3. `SettingsPanel.tsx` → añade la entrada en `BRAND_KEYS` para que aparezca el picker.
