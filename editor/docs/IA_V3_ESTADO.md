# IA V3: entrega funcional y trabajo pendiente

Actualizado: 2026-09-08.
La integración inicial de Codex se publicó en `main` en `e5ea806`.
Esta entrega amplía esa base; no cierra todo el plan IA V3.

## Qué cambia al usar la app

- El chat entiende la selección de textos y gráficos, además del vídeo, y recibe
  contexto de la escena, el formato y el punto de reproducción.
- Puedes comparar la propuesta con el original, refinarla y aplicarla con deshacer.
  El borrador se conserva al guardar y reabrir el proyecto. Si un refinamiento
  falla, permanece la propuesta anterior.
- Los cambios propuestos comprueban si has editado los clips afectados entretanto;
  avisan del conflicto en lugar de sobrescribirlos. Los clips bloqueados se respetan.
- La IA dispone de operaciones para conservar contenido al cambiar estilo,
  distribuir elementos, ajustar volumen/fades y componer títulos con listas.
  Distribuir elementos no cambia la resolución ni crea una escena nueva del proyecto.
- Los diseños HTML pueden convertir textos e imágenes en campos editables y
  recuperar el HTML original. Las imágenes se sustituyen mediante URL; todavía
  no hay un selector de archivos dentro de esos campos.
- Hay 30 presets editables: diez familias en horizontal, vertical y cuadrado.
  Contienen ejemplos, no datos del usuario. Elegir una variante no cambia el formato del proyecto.
- La revisión de una propuesta comprueba estructura y legibilidad orientativa,
  genera tres imágenes reales con Remotion y permite pedir una opinión visual a
  un proveedor compatible. La revisión visual es opcional.
- Las siete familias de fuentes incluidas se sirven localmente para mantener
  consistencia entre vista previa y exportación, sin peticiones a Google Fonts.

## Conexiones de IA

- Se respeta el proveedor elegido para cada función. Una conexión ausente produce
  un aviso; no se cambia automáticamente de proveedor ni de cuenta de consumo.
- OpenAI usa Responses para generación y herramientas. Los endpoints personalizados
  conservan la compatibilidad con chat/completions y adaptan parámetros admitidos.
- Codex local utiliza `codex exec` con la sesión ya iniciada. Claude Code usa su
  sesión local, sin herramientas de edición del sistema ni persistencia de sesión
  para estas peticiones. El editor valida y aplica las acciones propuestas.
- Las peticiones tienen límites de concurrencia, cola, pasos y cancelación.
  El proveedor/modelo queda fijado entre las vueltas de una misma ejecución.
- Ajustes distingue configuración/sesión detectada de una prueba real de texto.
  Esa prueba no certifica visión ni todas las funciones del proveedor.
- Codex App Server dispone de una sonda aislada de protocolo; no sustituye aún
  al adaptador principal. No se ha probado un turno autenticado con herramientas dinámicas.

## Evidencia de esta entrega

Pruebas realizadas con proyectos sintéticos y carpetas temporales, sin alterar
los proyectos ni claves guardadas del usuario:

| Comprobación | Resultado |
|---|---|
| Lint y TypeScript | Correctos |
| Compilación del editor | Correcta |
| Pruebas unitarias | 72 superadas, incluidas 40 instrucciones con planes de referencia |
| API | 20 superadas; 1 prueba real opcional de MiniMax omitida |
| Navegador Chromium | 8 superadas |
| Recorridos de edición | Selección, borrador, error de refinamiento, guardar/reabrir, aplicar/deshacer, campos HTML y restauración |
| Render | Muestras en tres formatos y descarga de un MP4 real de un segundo |
| Catálogo | 30 renders y revisión de las tres galerías de contacto |
| Codex local, petición real sintética | 1/1; 37,829 segundos |
| Claude Code, petición real sintética | 1/1; 4,406 segundos |

Los 40 casos deterministas comprueban operaciones e invariantes con planes
predefinidos; no miden comprensión del lenguaje por un LLM real. Las dos peticiones
reales no constituyen un benchmark comparable, una tasa de éxito general ni un p95.
Los ocho casos de navegador incluyen cuatro recorridos funcionales y cuatro
comprobaciones básicas. La exportación corta no valida proyectos largos.

## Qué falta para cerrar el plan

1. **Edición visual completa:** ampliar controles de estilos HTML, subir imágenes
   desde el campo, conservar toda la procedencia en conversiones legacy y avisar
   claramente de diferencias de compatibilidad. El render sanea HTML/CSS y elimina
   scripts, eventos, imports y animaciones CSS; el original guardado se conserva.
2. **Integridad en más situaciones:** migrar todos los flujos de montaje/proyecto al
   contrato estricto, comprobar límites del archivo fuente y conservar continuidad
   de keyframes y fades al dividir clips. El Director todavía aplica sugerencias
   directamente; no comparte todo el ciclo de borradores del chat.
3. **Contexto y recuperación:** unificar operaciones con MCP, ampliar inventario de
   recursos/historial estructurado y cubrir cambios de escena/formato y fallos
   persistidos. El control de conflictos actual compara clips, no la resolución.
4. **Calidad visual automática:** detectar desbordamientos de texto en el render,
   ampliar muestras de movimiento/transiciones y cerrar un ciclo de corrección
   acotado. Tres fotogramas no certifican toda la animación ni la calidad estética.
5. **Validación de proveedores y plataformas:** pruebas reales extensas de API,
   visión, cancelación y carga; proyectos largos; Windows/Linux; costes y latencias
   comparables. El coste desconocido se registra como desconocido, nunca como cero.
6. **App Server y mantenimiento:** decidir su adopción después de probar turnos
   autenticados aislados, revisar dependencias y reducir el tamaño del bundle.
   La instalación reportó 14 avisos de dependencias (2 bajos, 4 moderados, 8 altos);
   falta analizar alcance y correcciones. No se ejecutó una actualización masiva.

## Reproducir

`npm run lint`, `npm run test:unit`, `npm run test:e2e`,
`npm run test:e2e:ui` y `npm run build:editor`.
Playwright usa puertos 3300/3302 y un workspace temporal aislado.
La sonda `scripts/probe-codex-appserver.ts` es manual.
