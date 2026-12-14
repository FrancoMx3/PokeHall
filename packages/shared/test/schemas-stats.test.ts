import { describe, expect, it } from 'vitest';
import { CandidatoEquipoSchema, computeMetaStats, EquipoSchema, mergeCandidates, compileAlias, parseCsv, csvToObjects } from '../src';
import { candidato, mon, SIX } from './helpers';

describe('validación Zod', () => {
  it('acepta un candidato válido', () => {
    expect(CandidatoEquipoSchema.safeParse(candidato()).success).toBe(true);
  });
  it('rechaza equipos sin 6 Pokémon o puestos fuera del top 5', () => {
    expect(CandidatoEquipoSchema.safeParse(candidato({ pokemon: [mon('Pikachu')] })).success).toBe(false);
    expect(CandidatoEquipoSchema.safeParse({ ...candidato(), puesto: 6 }).success).toBe(false);
    expect(CandidatoEquipoSchema.safeParse({ ...candidato(), torneo: { ...candidato().torneo, fecha: '12/12/2026' } }).success).toBe(false);
  });
  it('los equipos fusionados cumplen el esquema publicado', () => {
    const { equipos } = mergeCandidates({ candidatos: [candidato()], alias: compileAlias({}), prioridad: {} });
    expect(EquipoSchema.safeParse(equipos[0]).success).toBe(true);
  });
});

describe('estadísticas', () => {
  it('calcula uso, núcleos y títulos', () => {
    const { equipos } = mergeCandidates({
      alias: compileAlias({}),
      prioridad: {},
      candidatos: [
        candidato({ jugador: 'a', puesto: 1 }),
        candidato({ jugador: 'b', puesto: 2, especies: ['Gholdengo', ...SIX.slice(1)] }),
      ],
    });
    const s = computeMetaStats('m-c', equipos);
    expect(s.equipos).toBe(2);
    const rilla = s.especies.find((e) => e.id === 'rillaboom')!;
    expect(rilla.pct).toBe(100);
    expect(s.especies.find((e) => e.id === 'incineroar')!.titulos).toBe(1);
    expect(s.nucleos[0]!.pct).toBe(100);
    expect(s.tendencia.puntos).toEqual([]); // 2 equipos: ningún periodo representativo
  });
});

describe('CSV', () => {
  it('soporta comillas, comas y saltos de línea en celdas', () => {
    const rows = parseCsv('a,b,c\n"x, y","multi\nlínea","con ""comillas"""\n');
    expect(rows).toEqual([['a', 'b', 'c'], ['x, y', 'multi\nlínea', 'con "comillas"']]);
    expect(csvToObjects(rows)[0]).toEqual({ a: 'x, y', b: 'multi\nlínea', c: 'con "comillas"' });
  });
});
