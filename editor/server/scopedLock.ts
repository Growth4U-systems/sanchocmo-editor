/**
 * Candado en memoria keyed por "scope" (p.ej. `${projectId}/${sceneId}`), en vez
 * de una única variable booleana global por proceso — dos operaciones exclusivas
 * de scopes DISTINTOS no deben bloquearse entre sí (T05: "dos revisiones
 * simultáneas de proyectos distintos siguen chocando... en vez de encolarse").
 * Sin `scope` (o vacío), todos los llamadores comparten una clave — mismo
 * comportamiento restrictivo de antes, retrocompatible.
 */
const busyScopes = new Set<string>();

export function lockKeyFor(scope: string | undefined): string {
  return scope?.trim() || "__global__";
}

/** true si se adquirió el candado; false si ese scope ya estaba ocupado. */
export function tryAcquireScope(key: string): boolean {
  if (busyScopes.has(key)) return false;
  busyScopes.add(key);
  return true;
}

export function releaseScope(key: string): void {
  busyScopes.delete(key);
}
