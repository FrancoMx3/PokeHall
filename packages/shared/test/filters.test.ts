import { describe, expect, it } from 'vitest';
import {
  countActiveFilters,
  EMPTY_FILTERS,
  filtersFromParams,
  filtersToParams,
  filterTeams,
  mergeCandidates,
  compileAlias,
  JUEGO_TODOS,
  type TeamFilters,
} from '../src';
import { candidato, mon, SIX } from './helpers';

const { equipos } = mergeCandidates({
  alias: compileAlias({}),
  prioridad: {},
  candidatos: [
    candidato({ jugador: 'Ana', puesto: 1, torneo: { ...candidato().torneo, regulacion: 'm-c', fecha: '2026-11-01' },
      pokemon: SIX.map((s, i) => mon(s, i === 0 ? { objeto: 'Safety Goggles', teratipo: 'Ghost', habilidad: 'Intimidate', movimientos: ['Fake Out', 'Parting Shot'] } : {})) }),
    candidato({ jugador: 'Beto', puesto: 2, especies: ['Gholdengo', ...SIX.slice(1)], torneo: { ...candidato().torneo, regulacion: 'm-c', fecha: '2026-11-01' } }),
    candidato({ jugador: 'Carla', puesto: 1, especies: ['Kingambit', 'Gholdengo', 'Amoonguss', 'Tornadus', 'Rillaboom', 'Incineroar'],
      torneo: { nombre: 'Otro', fecha: '2026-12-05', formato: 'vgc', regulacion: 'm-d', url: null, jugadores: 64 } }),
  ],
});

const f = (over: Partial<TeamFilters>): TeamFilters => ({ ...EMPTY_FILTERS, ...over });

describe('filtros', () => {
  it('sin filtros devuelve todo ordenado por fecha', () => {
    const r = filterTeams(equipos, EMPTY_FILTERS);
    expect(r.map((e) => e.jugador_nombre)).toEqual(['Carla', 'Ana', 'Beto']);
  });
  it('combina regulación, puesto y varios Pokémon', () => {
    expect(filterTeams(equipos, f({ regulaciones: ['m-c'] }))).toHaveLength(2);
    expect(filterTeams(equipos, f({ puestos: [1] }))).toHaveLength(2);
    expect(filterTeams(equipos, f({ pokemon: ['gholdengo', 'amoonguss'] })).map((e) => e.jugador_nombre)).toEqual(['Carla', 'Beto']);
    expect(filterTeams(equipos, f({ pokemon: ['gholdengo'], regulaciones: ['m-c'], puestos: [2] }))).toHaveLength(1);
    expect(filterTeams(equipos, f({ excluir: ['incineroar'] })).map((e) => e.jugador_nombre)).toEqual(['Beto']);
  });
  it('filtra por juego con el mapa regulación → juego', () => {
    const juegoDe = (reg: string) => (reg.startsWith('m-') ? 'champions' : 'sv');
    expect(filterTeams(equipos, f({ juego: 'champions' }), { juegoDe })).toHaveLength(3);
    expect(filterTeams(equipos, f({ juego: 'sv' }), { juegoDe })).toHaveLength(0);
    expect(filterTeams(equipos, f({ juego: JUEGO_TODOS }), { juegoDe })).toHaveLength(3);
    expect(countActiveFilters(f({ juego: JUEGO_TODOS }))).toBe(0);
    expect(filtersFromParams(new URLSearchParams('juego=sv')).juego).toBe('sv');
  });
  it('filtra por jugador parcial e insensible a mayúsculas', () => {
    expect(filterTeams(equipos, f({ jugador: 'car' }))).toHaveLength(1);
  });
  it('set concreto: el mismo Pokémon cumple todo', () => {
    const set = { especie: 'Incineroar', objeto: 'safety goggles', habilidad: null, teratipo: 'Ghost', movimientos: ['Fake Out'] };
    expect(filterTeams(equipos, f({ set }))).toHaveLength(1);
    expect(filterTeams(equipos, f({ set: { ...set, especie: 'Rillaboom' } }))).toHaveLength(0);
  });
  it('ida y vuelta por la URL', () => {
    const original = f({ regulaciones: ['m-c'], puestos: [2, 1], pokemon: ['gholdengo'], jugador: 'be', orden: 'puesto',
      set: { especie: null, objeto: 'Focus Sash', habilidad: null, teratipo: null, movimientos: ['Protect', 'Tailwind'] } });
    const params = filtersToParams(original);
    expect(params.toString()).toContain('pk=gholdengo');
    const back = filtersFromParams(new URLSearchParams(params.toString()));
    expect(back).toEqual({ ...original, puestos: [1, 2] });
    expect(countActiveFilters(back)).toBe(5);
  });
  it('ignora valores inválidos de la URL', () => {
    const back = filtersFromParams(new URLSearchParams('puesto=0,9,x,3&orden=raro'));
    expect(back.puestos).toEqual([3]);
    expect(back.orden).toBe('reciente');
  });
});
