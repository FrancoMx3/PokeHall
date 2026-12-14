/** Sugerencias del buscador principal: Pokémon y jugadores que coinciden con lo escrito. */
import type { IndiceEspecie, IndiceJugador } from '@pokehall/shared';
import { toId } from '@pokehall/shared';

export type Sugerencia =
  | { tipo: 'pokemon'; id: string; nombre: string; usos: number }
  | { tipo: 'jugador'; id: string; nombre: string; perfil: boolean; titulos: number; top5: number; pais: string | null };

export const MAX_POR_GRUPO = 5;

/** Texto normalizado para comparar nombres de jugador (sin tildes ni mayúsculas). */
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim();

/** Puntuación de coincidencia: 0 = empieza igual, 1 = empieza una palabra, 2 = contiene; null = no coincide. */
function score(name: string, q: string): number | null {
  const n = norm(name);
  if (n.startsWith(q)) return 0;
  if (n.split(/[\s._-]+/).some((w) => w.startsWith(q))) return 1;
  if (toId(n).includes(toId(q))) return 2;
  return null;
}

export function sugerencias(query: string, especies: IndiceEspecie[], jugadores: IndiceJugador[]): Sugerencia[] {
  const q = norm(query);
  if (q.length < 2) return [];
  const pk = especies
    .map(([id, nombre, usos]) => ({ s: score(nombre, q), item: { tipo: 'pokemon' as const, id, nombre, usos } }))
    .filter((x) => x.s !== null)
    .sort((a, b) => a.s! - b.s! || b.item.usos - a.item.usos)
    .slice(0, MAX_POR_GRUPO)
    .map((x) => x.item);
  const pl = jugadores
    .map(([id, nombre, perfil, titulos, top5, pais]) => ({
      s: score(nombre, q),
      item: { tipo: 'jugador' as const, id, nombre, perfil: perfil === 1, titulos, top5, pais: pais ?? null },
    }))
    .filter((x) => x.s !== null)
    .sort((a, b) => a.s! - b.s! || b.item.titulos - a.item.titulos || b.item.top5 - a.item.top5)
    .slice(0, MAX_POR_GRUPO)
    .map((x) => x.item);
  return [...pk, ...pl];
}

/**
 * Buscador de la portada: sugiere Pokémon y jugadores mientras se escribe ("Luca…" → Luca Ceribelli).
 * Combobox accesible (ARIA 1.2): flechas para moverse, Enter para abrir, Escape para cerrar.
 * Los índices se descargan al enfocar el campo, no al cargar la portada.
 */
