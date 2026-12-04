# Codex local

AIEditor puede usar Codex CLI con la sesión de ChatGPT del equipo para texto, gráficos,
elementos, montaje y propuestas de edición en el chat. El editor sigue siendo responsable
de validar y aplicar las acciones sobre la timeline, con revisión y undo.

## Conectar

1. Instala [Codex CLI](https://developers.openai.com/codex/cli) desde su distribución oficial.
2. En una terminal ejecuta `codex login` e inicia sesión con ChatGPT.
3. Abre **Ajustes → IA → Codex local → Comprobar sesión**.
4. Pulsa **Probar conexión**. Esta prueba consume una petición breve de tu cuenta.
5. Elige **Usar esta IA** y **Guardar cambios**, o asígnala a funciones concretas en Avanzado.

El primer arranque también ofrece el camino **Usar Codex con ChatGPT**.
La detección de sesión no consume una generación y no garantiza cuota disponible;
la prueba de conexión comprueba una respuesta real (excepto con `AI_MOCK=1`).

El campo de modelo es opcional. Vacío utiliza el predeterminado del runtime de Codex,
no el modelo de tu `config.toml`, ya que AIEditor ejecuta con `--ignore-user-config`.
Puedes escribir un identificador al que tu cuenta tenga acceso y probarlo antes de guardar.

## Alcance y consumo

- Necesita internet: ejecutar el CLI en tu ordenador no ejecuta el modelo localmente.
- Usa los límites de tu cuenta de ChatGPT. No presupone uso ilimitado ni una tarifa concreta.
- Esta conexión requiere autenticación ChatGPT. Si el CLI tiene sesión con API key,
  AIEditor lo indica y no genera. Para facturación por API, usa el proveedor **OpenAI**.
- No cambia automáticamente desde ni hacia Codex. Si Codex falla, elige otro proveedor explícitamente.
- Las referencias visuales requieren seleccionar otro proveedor para **Visión**.
  Codex local todavía no recibe imágenes. La generación de imágenes/vídeo sigue usando los servicios de media.
- El chat devuelve un plan de acciones en una respuesta, con el clip seleccionado y el contexto del proyecto.
  No es el bucle nativo de herramientas de Codex ni una integración con App Server.

## Requisitos y diagnóstico

El CLI debe admitir `exec --ignore-user-config`, `--ephemeral`, `--output-schema` y `--json`.
Se verifica mediante `codex exec --help`. Integración comprobada en macOS con `codex-cli 0.153.4`.
Las rutas de Windows/npm están contempladas, pero necesitan QA en Windows antes de dar soporte por validado.

Si el launcher no encuentra el comando, configura `AIEDITOR_CODEX_BIN` en el entorno del servidor
con una ruta absoluta al binario nativo o al archivo `bin/codex.js` de la instalación npm.
No se acepta una ruta ejecutable desde una petición del navegador.
`CODEX_TEXT_MODEL` permite fijar un modelo por entorno; Ajustes tiene prioridad.

## Implementación

- Adaptador: `server/codexCliService.ts`; registro y routing: `llmConfig.ts`, `aiModels.ts`, `aiProvider.ts`.
- Estado actualizado: `POST /api/ai/codex/status`; estado normalizado también en `GET /api/ai/models`.
- No se leen ni copian tokens de autenticación: el CLI gestiona su sesión.
- Entorno heredado reducido, sin API keys de AIEditor. Autenticación forzada a ChatGPT.
- Directorio temporal independiente, sandbox de solo lectura, sin configuración personal de Codex,
  shell/unified exec, multiagente, plugins o búsqueda web. No se conceden permisos de escritura sobre proyectos.
- `--output-schema` exige un sobre `{result: string}`. Para tareas JSON se valida también el JSON interior;
  los servicios existentes normalizan los bloques y las herramientas de timeline validan los argumentos.
- Eventos JSONL separados del resultado final. Se exige `turn.completed` y salida del proceso satisfactoria.
- Una generación simultánea, timeout (por defecto 240 s, `LLM_TIMEOUT_MS`), límite de salida y limpieza de temporales.
- Cancelar el chat o cerrar su petición HTTP aborta el CLI y su árbol de procesos. Los errores terminales
  de Codex no disparan los reintentos generales de `generateJson`.

## Validación

`npm run test:unit` incluye `scripts/codex-cli.test.ts`: CLI simulado, auth, compatibilidad,
stdin/argumentos, restricciones, formato, errores, timeout, cancelación y routing hasta una acción de timeline.
La suite simulada no consume la cuenta del usuario.

QA manual: conectar, guardar y reabrir; generar un gráfico sin referencias; pedir un cambio sobre
el clip seleccionado; revisar/aplicar/deshacer; cancelar; configurar Visión por separado; comprobar
el error al cerrar sesión o alcanzar límites. No reutilizar proyectos del usuario para tests automatizados.

Fuentes: [modo no interactivo](https://developers.openai.com/codex/noninteractive),
[autenticación](https://developers.openai.com/codex/auth),
[configuración](https://developers.openai.com/codex/config-reference).
