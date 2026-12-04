/** Migración de claves antiguas de localStorage. Sin claves heredadas en esta versión. Idempotente. */
const LEGACY_KEYS: [string, string][] = [];

export function migrateLegacyStorage(): void {
  try {
    for (const [oldKey, newKey] of LEGACY_KEYS) {
      const oldVal = localStorage.getItem(oldKey);
      if (oldVal !== null && localStorage.getItem(newKey) === null) {
        localStorage.setItem(newKey, oldVal);
      }
      if (oldVal !== null) localStorage.removeItem(oldKey);
    }
  } catch { /* storage no disponible */ }
}
