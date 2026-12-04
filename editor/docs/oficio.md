# Revisión de oficio y dirección de arte

Dos piezas para que un vídeo no parezca de plantilla, las dos **sin IA ni tokens**.

## Rúbrica de oficio

`inspectCraft(clips, { width, height })` en `src/registry/craftRubric.ts`. Son **avisos**: orientan, no bloquean la exportación.

| Regla | Qué detecta |
|-------|-------------|
| `ritmo-uniforme`, `planos-iguales` | Planos de vídeo que duran casi lo mismo; tres seguidos de igual duración |
| `entrada-dominante`, `entrada-repetida` | Una misma entrada en más del 40 % de los gráficos, o en tres seguidos |
| `salida-larga` | Salida que dura más que la entrada |
| `sin-salida` | Gráfico con capas que termina antes que la escena y desaparece de golpe |
| `sin-escalonado`, `escalonado-lento` | Capa partida cuyas unidades entran a la vez, o con demasiados frames entre ellas |
| `curva-lineal` | Movimiento sin aceleración ni frenada (capas o keyframes de caja) |
| `rebote` | Varias capas con muelle de rebote en el mismo gráfico |
| `zona-segura` | Subtítulo bajo la interfaz de la red social (solo en vertical) |
| `caption-larga` | Subtítulos con demasiadas palabras a la vez |
| `solape-texto` | Dos textos que se pisan en pantalla al mismo tiempo |
| `sin-novedad` | Más de 12 s sin que empiece nada nuevo |
| `musica-alta` | Música que compite con la voz |

Los umbrales están en `CRAFT_DEFAULTS` y son valores de partida: se pueden pasar otros como tercer argumento.

Dónde se usa:

- **Editor** → Añadir → *Revisar oficio*: lista en vivo; cada aviso lleva a su clip.
- **Propuestas del chat** → *Comprobar calidad* incluye los avisos que provoca la propuesta.
- **Chat del editor**: al terminar una propuesta, el editor devuelve a la IA los defectos que ha introducido (`proposalFindings`, hasta 2 rondas) antes de enseñártela. Lo que ya estaba así no se le achaca.
- **MCP / API**: `aieditor_lint_project` y la respuesta de `aieditor_apply_ops` traen `craft` junto a `issues`.

La valoración visual opcional (requiere proveedor con visión) ahora ve **todos** los fotogramas de muestra en una tira, no solo uno.

## Dirección de arte

El estilo de movimiento del proyecto (`project.motionStyle`, `src/registry/motionStyle.ts`) fija lo que las capas animadas usan **por defecto**: curva de entrada y de salida, muelle de los acentos, duración de la entrada, proporción de la salida y frames de escalonado.

| Estilo | Carácter |
|--------|----------|
| `energico` (por defecto) | Entra rápido y frena largo. Lanzamientos, producto, formato corto |
| `elegante` | Lento y continuo. Marca, lujo, piezas pausadas |
| `editorial` | Preciso y seco, escalonado corto. Datos y contenido formativo |
| `jugueton` | Con muelle y rebote en los acentos. Tono cercano |

Lo que una capa indique de forma explícita (`ease`, `duration`, `stagger`) siempre manda. Cambiar el estilo no modifica las capas que ya existen: afecta a las que se creen después.

- **Editor**: Inspector → Capas animadas → *Dirección de arte del proyecto*.
- **Agentes**: operación `setMotionStyle` (en `aieditor_apply_ops`); el estado del proyecto la devuelve en `motionStyle`.
