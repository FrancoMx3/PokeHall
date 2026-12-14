import type { CandidatoEquipo, PokemonSet } from '../src';
import { normalizeSpecies } from '../src';

export function mon(especie: string, extra: Partial<PokemonSet> = {}): PokemonSet {
  const n = normalizeSpecies(especie, { item: extra.objeto ?? null });
  return {
    especie: n.display,
    especie_id: n.id,
    forma: n.forma,
    apodo: null,
    objeto: null,
    habilidad: null,
    teratipo: null,
    naturaleza: null,
    evs: null,
    ivs: null,
    nivel: null,
    movimientos: [],
    ...extra,
  };
}

export const SIX = ['Incineroar', 'Rillaboom', 'Flutter Mane', 'Urshifu-Rapid-Strike', 'Amoonguss', 'Tornadus'];

export function candidato(over: Partial<CandidatoEquipo> & { especies?: string[] } = {}): CandidatoEquipo {
  const { especies, ...rest } = over;
  return {
    fuente: 'sheets',
    torneo: {
      nombre: 'Regional Test 2026',
      fecha: '2026-11-01',
      formato: 'vgc',
      regulacion: 'm-c',
      url: null,
      jugadores: null,
    },
    puesto: 1,
    division: 'masters',
    jugador: 'Ash Ketchum',
    pokemon: (especies ?? SIX).map((s) => mon(s)),
    ...rest,
  };
}
