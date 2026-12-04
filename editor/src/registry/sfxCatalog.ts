/**
 * Efectos de sonido incluidos. Los genera el propio editor con ffmpeg (ruido y
 * tonos sintetizados): sin descargas ni licencias de terceros, y disponibles
 * sin conexión. `peakSec` es el instante del archivo donde está el golpe: al
 * colocarlo, ese instante se hace coincidir con el momento visual.
 */
export type SfxEntry = { id: string; label: string; description: string; durationSec: number; peakSec: number };

export const SFX_CATALOG = [
  { id: "whoosh", label: "Whoosh", description: "Barrido de aire para entradas rápidas, deslizamientos y transiciones.", durationSec: 0.5, peakSec: 0.2 },
  { id: "pop", label: "Pop", description: "Golpe corto y agudo para elementos que aparecen de golpe (etiquetas, palabras clave).", durationSec: 0.15, peakSec: 0 },
  { id: "click", label: "Clic", description: "Tic seco para cambios pequeños: un contador, un punto de lista, un interruptor.", durationSec: 0.06, peakSec: 0 },
  { id: "impact", label: "Impacto", description: "Golpe grave para un titular, una cifra o un cambio de sección.", durationSec: 0.9, peakSec: 0 },
  { id: "riser", label: "Subida", description: "Tensión creciente que termina justo antes de un momento clave.", durationSec: 1.6, peakSec: 1.5 },
] as const satisfies readonly SfxEntry[];

export type SfxId = (typeof SFX_CATALOG)[number]["id"];
export const SFX_IDS = SFX_CATALOG.map(s => s.id) as [SfxId, ...SfxId[]];
export const sfxUrl = (id: string) => `/user-assets/sfx/${id}.wav`;
