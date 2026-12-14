import { describe, expect, it } from 'vitest';
import {
  compileAlias,
  mergeCandidates,
  normalizeSpecies,
  type CandidatoEquipo,
  type PokemonSet,
} from '@pokehall/shared';
import { flag, formatDate } from './format';
import { buildOptions } from './options';

const mon = (
  especie: string,
  objeto: string | null = null,
  movimientos: string[] = [],
): PokemonSet => {
  const n = normalizeSpecies(especie);
  return {
    especie: n.display,
    especie_id: n.id,
    forma: n.forma,
    objeto,
    habilidad: null,
    teratipo: null,
    naturaleza: null,
    evs: null,
    ivs: null,
    nivel: null,
    movimientos,
  };
};

const cand = (
  jugador: string,
  especies: string[],
  objeto: string | null = null,
): CandidatoEquipo => ({
  fuente: 'test',
  torneo: {
    nombre: 'Copa',
    fecha: '2026-12-01',
    formato: 'vgc',
    regulacion: 'm-d',
    url: null,
    jugadores: null,
  },
  puesto: 1,
  division: 'masters',
  jugador,
  pokemon: especies.map((e, i) => mon(e, i === 0 ? objeto : null, ['Protect'])),
});

describe('buildOptions', () => {
  it('separa las Megas de su especie base y ordena por uso', () => {
    const { equipos } = mergeCandidates({
      alias: compileAlias({}),
      prioridad: {},
      candidatos: [
        cand('a', ['Charizard-Mega-Y', 'B1', 'C1', 'D1', 'E1', 'F1'], 'Charizardite Y'),
        cand('b', ['Charizard', 'B1', 'C2', 'D2', 'E2', 'F2'], 'Charcoal'),
      ],
    });
    const o = buildOptions(equipos);
    expect(o.especies[0]).toMatchObject({ value: 'b1', count: 2 });
    expect(o.especies.find((e) => e.value === 'charizard')).toMatchObject({
      label: 'Charizard',
      count: 1,
    });
    expect(o.especies.find((e) => e.value === 'charizardmegay')?.count).toBe(1);
    expect(o.objetos.map((x) => x.label).sort()).toEqual(['Charcoal', 'Charizardite Y']);
    expect(o.movimientos[0]).toMatchObject({ label: 'Protect', count: 12 });
  });
});

describe('formato', () => {
  it('banderas emoji y fechas por idioma', () => {
    expect(flag('ar')).toBe('🇦🇷');
    expect(flag(null)).toBe('');
    expect(formatDate('2026-12-13', 'es')).toMatch(/13 dic 2026/);
    expect(formatDate('2026-12-13', 'en')).toMatch(/Dec 13, 2026/);
  });
});
