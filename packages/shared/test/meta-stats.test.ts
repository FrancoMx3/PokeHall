import { describe, expect, it } from 'vitest';
import { computeMetaStats, computeTrend, type Equipo } from '../src';
import { mon } from './helpers';

/** Equipo mínimo: especies (la primera con set opcional) y fecha. */
let n = 0;
function eq(fecha: string, especies: string[], set: Partial<Equipo['pokemon'][number]> = {}, puesto = 2): Equipo {
  const pokemon = especies.map((e, i) => (i === 0 ? mon(e, set) : mon(e)));
  return {
    id: `e${++n}`,
    torneo_id: `t-${fecha}`,
    puesto,
    division: 'masters',
    jugador_id: `j${n}`,
    jugador_nombre: `J${n}`,
    huella: '0'.repeat(40),
    formato: 'vgc',
    regulacion: 'm-c',
    fecha,
    fuentes: [{ fuente: 'x', url: null }],
    pokemon,
  } as unknown as Equipo;
}
const RESTO = ['Incineroar', 'Amoonguss', 'Tornadus', 'Flutter Mane', 'Urshifu'];
const con = (fecha: string) => eq(fecha, ['Rillaboom', ...RESTO]);
const sin = (fecha: string) => eq(fecha, ['Kingambit', ...RESTO]);
const repetir = <T>(k: number, f: (i: number) => T) => Array.from({ length: k }, (_, i) => f(i));

describe('porcentajes de sets', () => {
  const equipos = [
    eq('2026-10-01', ['Rillaboom', ...RESTO], { objeto: 'Assault Vest', habilidad: 'Grassy Surge', movimientos: ['Fake Out', 'Grassy Glide'] }),
    eq('2026-10-01', ['Rillaboom', ...RESTO], { objeto: 'Miracle Seed', habilidad: 'Grassy Surge', movimientos: ['Fake Out'] }),
    // Dos equipos de fuentes que solo publican las especies: no cuentan en el denominador de los sets.
    eq('2026-10-01', ['Rillaboom', ...RESTO]),
    eq('2026-10-01', ['Rillaboom', ...RESTO]),
  ];
  const r = computeMetaStats('m-c', equipos).especies.find((e) => e.id === 'rillaboom')!;

  it('el denominador de cada dato son los equipos que lo publican', () => {
    expect(r.usos).toBe(4);
    expect(r.muestras).toEqual({ objetos: 2, habilidades: 2, teratipos: 0, movimientos: 2 });
    // Assault Vest: 1 de 2 sets = 50 % (no 1 de 4 = 25 %).
    expect(r.objetos).toEqual([
      { n: 'Assault Vest', c: 1 },
      { n: 'Miracle Seed', c: 1 },
    ]);
    expect(r.movimientos.find((m) => m.n === 'Fake Out')!.c).toBe(2);
  });

  it('la cobertura de la regulación indica qué datos publican las fuentes', () => {
    const s = computeMetaStats('m-c', equipos);
    // 24 Pokémon; 2 con objeto, ninguno con teratipo.
    expect(s.cobertura.objetos).toBeCloseTo(2 / 24, 3);
    expect(s.cobertura.teratipos).toBe(0);
  });
});

describe('uso de especies', () => {
  it('una especie repetida por error en un equipo cuenta una sola vez', () => {
    const s = computeMetaStats('m-c', [eq('2026-10-01', ['Rillaboom', 'Rillaboom', 'Incineroar', 'Amoonguss', 'Tornadus', 'Urshifu'])]);
    expect(s.especies.find((e) => e.id === 'rillaboom')!.usos).toBe(1);
    expect(s.especies.find((e) => e.id === 'rillaboom')!.pct).toBe(100);
  });

  it('cuenta los campeonatos (un título por torneo y división) como referencia de los títulos', () => {
    const s = computeMetaStats('m-c', [eq('2026-10-01', ['Rillaboom', ...RESTO], {}, 1), eq('2026-10-01', ['Rillaboom', ...RESTO], {}, 1), con('2026-10-01')]);
    expect(s.campeones).toBe(2);
    expect(s.especies.find((e) => e.id === 'rillaboom')!.titulos).toBe(2);
  });

  it('publica el uso de TODAS las especies, no solo las del ranking', () => {
    const s = computeMetaStats('m-c', [con('2026-10-01'), sin('2026-10-01')], { topEspecies: 2, topNucleos: 1 });
    expect(s.especies).toHaveLength(2);
    expect(s.uso.rillaboom).toBe(50);
    expect(s.uso.kingambit).toBe(50);
    expect(Object.keys(s.uso)).toHaveLength(7);
  });
});

describe('evolución del uso', () => {
  it('el valor de cada periodo es el % de SUS equipos, sin depender de cuántos torneos hubo', () => {
    // Septiembre: 5 de 10 (50 %); octubre: 24 de 40 (60 %); noviembre: 14 de 20 (70 %). El uso SUBE
    // aunque octubre tenga muchos más equipos (el error que veía el usuario).
    const equipos = [
      ...repetir(10, (i) => (i < 5 ? con('2026-09-10') : sin('2026-09-10'))),
      ...repetir(40, (i) => (i < 24 ? con('2026-10-10') : sin('2026-10-10'))),
      ...repetir(20, (i) => (i < 14 ? con('2026-11-10') : sin('2026-11-10'))),
    ];
    const t = computeTrend(equipos, ['rillaboom']);
    expect(t.unidad).toBe('mes');
    expect(t.puntos.map((p) => p.uso.rillaboom)).toEqual([50, 60, 70]);
    expect(t.puntos.map((p) => [p.desde, p.hasta])).toEqual([
      ['2026-09-01', '2026-09-30'],
      ['2026-10-01', '2026-10-31'],
      ['2026-11-01', '2026-11-30'],
    ]);
  });

  it('una regulación recién empezada (un solo mes) se muestra por semanas', () => {
    // 2026-12-02 es miércoles (semana del lunes 30-11) y 2026-12-09 la siguiente.
    const equipos = [...repetir(12, () => con('2026-12-02')), ...repetir(12, (i) => (i < 6 ? con('2026-12-09') : sin('2026-12-09')))];
    const t = computeTrend(equipos, ['rillaboom']);
    expect(t.unidad).toBe('semana');
    expect(t.puntos.map((p) => [p.desde, p.hasta, p.uso.rillaboom])).toEqual([
      ['2026-11-30', '2026-12-06', 100],
      ['2026-12-07', '2026-12-13', 50],
    ]);
  });

  it('descarta periodos con pocos equipos o residuales (< 5 % de la regulación)', () => {
    const equipos = [
      ...repetir(100, () => con('2026-09-10')),
      ...repetir(100, () => con('2026-10-10')),
      ...repetir(100, () => con('2026-11-10')),
      // 12 equipos de diciembre: más de 10, pero solo el 3,8 % del total.
      ...repetir(12, () => sin('2026-12-10')),
    ];
    expect(computeTrend(equipos, ['rillaboom']).puntos.map((p) => p.desde)).toEqual(['2026-09-01', '2026-10-01', '2026-11-01']);
  });

  it('sin al menos dos periodos representativos no inventa una tendencia', () => {
    expect(computeTrend(repetir(30, () => con('2026-12-02')), ['rillaboom']).puntos).toEqual([]);
  });

  it('incluye todas las especies del ranking, no solo las 12 primeras', () => {
    const equipos = [...repetir(12, () => con('2026-12-02')), ...repetir(12, () => con('2026-12-09'))];
    const s = computeMetaStats('m-c', equipos);
    for (const e of s.especies) expect(s.tendencia.puntos[0]!.uso[e.id]).toBe(100);
  });
});
