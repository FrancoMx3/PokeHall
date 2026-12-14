import { sha1 } from './sha1';
import { toId } from './normalize';

/**
 * Huella de un equipo: sha1 de las 6 especies normalizadas (ids base) ordenadas y unidas con "|".
 * Dos equipos con las mismas especies tienen la misma huella aunque cambien sets u orden.
 */
export function teamFingerprint(speciesIds: readonly string[]): string {
  const ids = speciesIds.map((s) => toId(s)).filter(Boolean).sort();
  return sha1(ids.join('|'));
}

/** Clave de deduplicación: torneo + formato + jugador normalizado + huella. */
export function dedupeKey(torneoId: string, formato: string, jugadorNorm: string, huella: string): string {
  return `${torneoId}::${formato}::${jugadorNorm}::${huella}`;
}

/** Id corto y estable de un equipo a partir de su clave de deduplicación. */
export function teamId(key: string): string {
  return sha1(key).slice(0, 12);
}
