import { toId } from './normalize';
import type { Equipo, PokemonSet } from './schemas';

/**
 * Filtros combinables del buscador. Se serializan en la URL para poder compartir búsquedas,
 * y el bot reutiliza la misma lógica sobre índices pequeños.
 */
/** Valor de TeamFilters.juego que abarca todos los juegos (sin él, la web usa el juego actual). */
export const JUEGO_TODOS = 'todos';

export interface TeamFilters {
  /** Ids de regulación (vacío = todas). */
  regulaciones: string[];
  /** Id de juego (Pokémon Champions, Escarlata y Púrpura…); limita a sus regulaciones. */
  juego: string | null;
  torneo: string | null;
  /** Puestos aceptados (1-5); vacío = todos. */
  puestos: number[];
  /** Texto libre del nombre de jugador (coincidencia parcial normalizada). */
  jugador: string | null;
  /** Ids de especie que deben estar TODAS en el equipo. */
  pokemon: string[];
  /** Ids de especie que NO deben estar en el equipo. */
  excluir: string[];
  /** Set concreto: un mismo Pokémon del equipo debe cumplir todas las condiciones dadas. */
  set: SetFilter;
  division: string | null;
  desde: string | null;
  hasta: string | null;
  orden: 'reciente' | 'antiguo' | 'puesto';
}

export interface SetFilter {
  especie: string | null;
  objeto: string | null;
  habilidad: string | null;
  teratipo: string | null;
  movimientos: string[];
}

export const EMPTY_SET_FILTER: SetFilter = {
  especie: null,
  objeto: null,
  habilidad: null,
  teratipo: null,
  movimientos: [],
};

export const EMPTY_FILTERS: TeamFilters = {
  regulaciones: [],
  juego: null,
  torneo: null,
  puestos: [],
  jugador: null,
  pokemon: [],
  excluir: [],
  set: EMPTY_SET_FILTER,
  division: null,
  desde: null,
  hasta: null,
  orden: 'reciente',
};

export function isSetFilterActive(s: SetFilter): boolean {
  return Boolean(s.especie || s.objeto || s.habilidad || s.teratipo || s.movimientos.length);
}

export function countActiveFilters(f: TeamFilters): number {
  return (
    (f.regulaciones.length ? 1 : 0) +
    (f.juego && f.juego !== JUEGO_TODOS ? 1 : 0) +
    (f.torneo ? 1 : 0) +
    (f.puestos.length ? 1 : 0) +
    (f.jugador ? 1 : 0) +
    f.pokemon.length +
    f.excluir.length +
    (isSetFilterActive(f.set) ? 1 : 0) +
    (f.division ? 1 : 0) +
    (f.desde || f.hasta ? 1 : 0)
  );
}

export function setMatches(p: PokemonSet, s: SetFilter): boolean {
  if (s.especie && p.especie_id !== toId(s.especie) && toId(p.especie) !== toId(s.especie)) return false;
  if (s.objeto && toId(p.objeto) !== toId(s.objeto)) return false;
  if (s.habilidad && toId(p.habilidad) !== toId(s.habilidad)) return false;
  if (s.teratipo && toId(p.teratipo) !== toId(s.teratipo)) return false;
  if (s.movimientos.length) {
    const moves = new Set(p.movimientos.map(toId));
    if (!s.movimientos.every((m) => moves.has(toId(m)))) return false;
  }
  return true;
}

/** Una especie coincide por id base ("charizard") o por forma exacta ("charizardmegay"). */
function hasSpecies(e: Equipo, id: string): boolean {
  return e.pokemon.some((p) => p.especie_id === id || toId(p.especie) === id);
}

/** Contexto opcional: a qué juego pertenece cada regulación (necesario para filtrar por juego). */
export interface FilterContext {
  juegoDe?: (regulacion: string) => string | undefined;
}

export function matchesFilters(e: Equipo, f: TeamFilters, ctx: FilterContext = {}): boolean {
  if (f.regulaciones.length && !f.regulaciones.includes(e.regulacion)) return false;
  if (f.juego && f.juego !== JUEGO_TODOS && ctx.juegoDe && ctx.juegoDe(e.regulacion) !== f.juego) return false;
  if (f.torneo && e.torneo_id !== f.torneo) return false;
  if (f.puestos.length && !f.puestos.includes(e.puesto)) return false;
  if (f.division && e.division !== f.division) return false;
  if (f.desde && e.fecha < f.desde) return false;
  if (f.hasta && e.fecha > f.hasta) return false;
  if (f.jugador) {
    const q = toId(f.jugador);
    if (q && !toId(e.jugador_nombre).includes(q) && !e.jugador_id.includes(q)) return false;
  }
  for (const id of f.pokemon) if (!hasSpecies(e, toId(id))) return false;
  for (const id of f.excluir) if (hasSpecies(e, toId(id))) return false;
  if (isSetFilterActive(f.set) && !e.pokemon.some((p) => setMatches(p, f.set))) return false;
  return true;
}

export function sortTeams(list: Equipo[], orden: TeamFilters['orden']): Equipo[] {
  const copy = [...list];
  if (orden === 'antiguo') copy.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.puesto - b.puesto);
  else if (orden === 'puesto') copy.sort((a, b) => a.puesto - b.puesto || b.fecha.localeCompare(a.fecha));
  else copy.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.torneo_id.localeCompare(b.torneo_id) || a.puesto - b.puesto);
  return copy;
}

export function filterTeams(list: Equipo[], f: TeamFilters, ctx: FilterContext = {}): Equipo[] {
  return sortTeams(
    list.filter((e) => matchesFilters(e, f, ctx)),
    f.orden,
  );
}

// ---------- Serialización en la URL ----------

const csv = (v: string | null) =>
  (v ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

/** Lee los filtros desde los parámetros de la URL (?juego=champions&reg=m-d&pk=incineroar,rillaboom&puesto=1,2). */
export function filtersFromParams(params: URLSearchParams): TeamFilters {
  const orden = params.get('orden');
  return {
    regulaciones: csv(params.get('reg')),
    juego: params.get('juego') || null,
    torneo: params.get('torneo') || null,
    puestos: csv(params.get('puesto'))
      .map(Number)
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5),
    jugador: params.get('jugador') || null,
    pokemon: csv(params.get('pk')).map(toId).filter(Boolean),
    excluir: csv(params.get('sin')).map(toId).filter(Boolean),
    set: {
      especie: params.get('sp') || null,
      objeto: params.get('obj') || null,
      habilidad: params.get('hab') || null,
      teratipo: params.get('tera') || null,
      movimientos: csv(params.get('mov')),
    },
    division: params.get('div') || null,
    desde: params.get('desde') || null,
    hasta: params.get('hasta') || null,
    orden: orden === 'antiguo' || orden === 'puesto' ? orden : 'reciente',
  };
}

/** Inverso de filtersFromParams: solo escribe los filtros activos, en orden estable. */
export function filtersToParams(f: TeamFilters): URLSearchParams {
  const p = new URLSearchParams();
  const set = (k: string, v: string | null | undefined) => {
    if (v) p.set(k, v);
  };
  set('reg', f.regulaciones.join(','));
  set('juego', f.juego);
  set('torneo', f.torneo);
  set('puesto', [...f.puestos].sort().join(','));
  set('jugador', f.jugador);
  set('pk', f.pokemon.join(','));
  set('sin', f.excluir.join(','));
  set('sp', f.set.especie);
  set('obj', f.set.objeto);
  set('hab', f.set.habilidad);
  set('tera', f.set.teratipo);
  set('mov', f.set.movimientos.join(','));
  set('div', f.division);
  set('desde', f.desde);
  set('hasta', f.hasta);
  if (f.orden !== 'reciente') p.set('orden', f.orden);
  return p;
}
