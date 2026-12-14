import { sha1 } from './sha1';
import { toId } from './normalize';
import type { PokemonSet } from './schemas';

/**
 * Huella de un equipo: sha1 de las 6 especies normalizadas (ids base) ordenadas y unidas con "|".
 * Dos equipos con las mismas especies tienen la misma huella aunque cambien sets u orden.
 */
export function teamFingerprint(speciesIds: readonly string[]): string {
  const ids = speciesIds
    .map((s) => toId(s))
    .filter(Boolean)
    .sort();
  return sha1(ids.join('|'));
}

/**
 * Especie base de un set, sin ninguna forma: "Maushold-Four" → maushold, "Urshifu-Rapid-Strike" → urshifu,
 * "Charizard-Mega-Y" → charizard. Las fuentes discrepan a menudo en formas cosméticas o las omiten.
 */
export function baseSpeciesId(p: Pick<PokemonSet, 'especie' | 'especie_id' | 'forma'>): string {
  const sufijo = p.forma ? `-${p.forma}` : null;
  if (sufijo && p.especie.toLowerCase().endsWith(sufijo.toLowerCase()))
    return toId(p.especie.slice(0, -sufijo.length));
  return toId(p.especie_id);
}

/**
 * Huella de IDENTIDAD de un resultado: las 6 especies base, sin formas. Es lo que decide si dos registros
 * son el mismo equipo; los sets (con sus formas) se fusionan y se muestran aparte.
 */
export function identityFingerprint(
  pokemon: readonly Pick<PokemonSet, 'especie' | 'especie_id' | 'forma'>[],
): string {
  return teamFingerprint(pokemon.map(baseSpeciesId));
}

/** Clave de deduplicación: torneo + formato + jugador normalizado + huella. */
export function dedupeKey(
  torneoId: string,
  formato: string,
  jugadorNorm: string,
  huella: string,
): string {
  return `${torneoId}::${formato}::${jugadorNorm}::${huella}`;
}

/** Id corto y estable de un equipo a partir de su clave de deduplicación. */
export function teamId(key: string): string {
  return sha1(key).slice(0, 12);
}
