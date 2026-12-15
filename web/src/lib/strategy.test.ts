import { describe, expect, it } from 'vitest';
import { calcStat } from '@smogon/calc';
import type { PokemonSet } from '@pokehall/shared';
import { frequentCores } from './cores';
import { battleSet, damage, defensiveChart, profile, speed, spread } from './strategy';

const p: PokemonSet = {
  especie: 'Raichu',
  especie_id: 'raichu',
  forma: null,
  objeto: 'Focus Sash',
  habilidad: 'Lightning Rod',
  naturaleza: 'Timid',
  evs: { spe: 252, spa: 252, hp: 4 },
  ivs: null,
  teratipo: null,
  nivel: 50,
  movimientos: ['Thunderbolt', 'Protect', 'Double Kick'],
};
const roster = (...names: string[]) => ({ pokemon: names.map((especie) => ({ ...p, especie })) });

describe('análisis del Top 5', () => {
  it('ignora nombres heredados que no corresponden a datos del motor', () => {
    expect(battleSet({ ...p, objeto: 'constructor' })).toBeNull();
    expect(speed({ ...p, naturaleza: 'constructor' }, 'sv', 110)).toBeNull();
    expect(defensiveChart(['constructor'])).toEqual([]);
  });
  it('cuenta combinaciones sin importar orden, separa formas y deduplica por equipo', () => {
    const teams = [
      roster('A', 'B', 'C', 'D', 'D'),
      roster('D', 'C', 'B', 'A'),
      roster('A-Mega-X', 'B', 'C', 'D'),
    ];
    expect(frequentCores(teams, 3)[0]).toEqual({ ids: ['b', 'c', 'd'], usos: 3, pct: 100 });
    expect(frequentCores(teams, 4)).toEqual([
      { ids: ['a', 'b', 'c', 'd'], usos: 2, pct: 66.7 },
      { ids: ['amegax', 'b', 'c', 'd'], usos: 1, pct: 33.3 },
    ]);
  });
  it('no asigna una naturaleza ni un reparto por defecto a una muestra parcial', () => {
    const teams = [
      roster('Raichu', 'Raichu', 'Raichu-Mega-X'),
      { pokemon: [{ ...p, evs: null }] },
      { pokemon: [{ ...p, naturaleza: 'Adament' }] },
    ];
    expect(profile(teams, 'raichu', 'sv', 110)).toMatchObject({
      total: 3,
      natures: { total: 2, rows: [['Timid', 2]] },
      spreads: { total: 2, rows: [['4/0/0/252/0/252', 2]] },
      speeds: { total: 1, rows: [['178', 1]] },
    });
    expect(profile(teams, 'raichu', 'sv').speeds.total).toBe(0);
  });
  it('distingue límites individuales y totales y respeta la inversión nula', () => {
    expect(spread({ ...p, evs: { hp: 32, spe: 32, atk: 3 } }, 'champions')).toBeNull();
    expect(spread({ ...p, evs: { hp: 33 } }, 'champions')).toBeNull();
    expect(spread({ ...p, evs: { hp: 252, def: 252, atk: 7 } }, 'sv')).toBeNull();
    expect(spread({ ...p, evs: { hp: 253 } }, 'sv')).toBeNull();
    expect(speed({ ...p, evs: { hp: 32, def: 32, spe: 2 } }, 'champions', 110)).toBe(145);
    expect(speed({ ...p, evs: { hp: 32 }, naturaleza: 'Quiet' }, 'champions', 110)).toBe(117);
  });
  it('contrasta velocidades clásicas contra el motor de novena generación', () => {
    for (const naturaleza of ['Quiet', 'Timid', 'Serious', 'Hardy', 'Adamant']) {
      for (const spe of [0, 1, 30, 31])
        for (const ev of [0, 4, 7, 12, 248, 252]) {
          expect(speed({ ...p, naturaleza, ivs: { spe }, evs: { spe: ev } }, 'sv', 85)).toBe(
            calcStat(9, 'spe', 85, spe, ev, 50, naturaleza),
          );
        }
    }
  });
  it('aplica debilidades dobles e inmunidades y omite tipos desconocidos', () => {
    const chart = defensiveChart(['Fire', 'Flying']);
    expect(chart).toContainEqual({ type: 'Rock', factor: 4 });
    expect(chart).toContainEqual({ type: 'Ground', factor: 0 });
    expect(chart).toContainEqual({ type: 'Grass', factor: 0.25 });
    expect(defensiveChart(['Fire', 'Pending'])).toEqual([]);
  });
  it('limita el daño a sets reconocidos y conserva las inmunidades', () => {
    const a = battleSet(p)!;
    expect(a.moves).toEqual(['Thunderbolt']);
    expect(battleSet({ ...p, habilidad: null })).toBeNull();
    expect(damage(a, a, 'Protect')).toBeNull();
    expect(damage(a, a, 'Thunderbolt')).toEqual({ min: 0, max: 0, hp: 136 });
    const b = battleSet({ ...p, especie: 'Gyarados', habilidad: 'Intimidate' })!;
    const hit = damage(a, b, 'Thunderbolt')!;
    expect(hit.min).toBeGreaterThan(hit.hp);
    expect(hit.max).toBeGreaterThan(hit.min);
  });
});
