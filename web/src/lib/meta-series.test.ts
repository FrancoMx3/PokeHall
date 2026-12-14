import { describe, expect, it } from 'vitest';
import {
  formatShare,
  niceMax,
  pointsDelta,
  pointsPerTeam,
  previousRegulation,
  seriesDelta,
  trendSeries,
  usageIn,
  visibleSections,
} from './meta-series';

describe('evolución del uso', () => {
  const meta = {
    tendencia: {
      unidad: 'mes' as const,
      puntos: [
        { desde: '2026-09-01', hasta: '2026-09-30', equipos: 331, uso: { rillaboom: 58.9, kingambit: 0 } },
        { desde: '2026-10-01', hasta: '2026-10-31', equipos: 384, uso: { rillaboom: 38.5, kingambit: 4.1 } },
        { desde: '2026-11-01', hasta: '2026-11-30', equipos: 220, uso: { rillaboom: 44.5, kingambit: 3 } },
      ],
    },
  };

  it('usa el porcentaje de cada periodo tal cual (sin volver a dividir entre los equipos)', () => {
    expect(trendSeries(meta, 'rillaboom').map((p) => p.pct)).toEqual([58.9, 38.5, 44.5]);
    expect(trendSeries(meta, 'rillaboom')[1]!.equipos).toBe(384);
  });

  it('la variación es la del primer al último periodo', () => {
    expect(seriesDelta(trendSeries(meta, 'rillaboom'))).toBe(-14.4);
    expect(seriesDelta(trendSeries(meta, 'kingambit'))).toBe(3);
    expect(seriesDelta([])).toBeNull();
  });
});

describe('comparativa entre regulaciones', () => {
  it('la diferencia en puntos se redondea a un decimal sin errores de coma flotante', () => {
    expect(pointsDelta(46.9, 49.6)).toBe(2.7);
    expect(pointsDelta(10.1, 10.1)).toBe(0);
    expect(Object.is(pointsDelta(5, 5), -0)).toBe(false);
  });

  it('una especie que no se usó en la regulación anterior tiene un 0 % real', () => {
    expect(usageIn({ uso: { rillaboom: 46.9 } }, 'rillaboom')).toBe(46.9);
    expect(usageIn({ uso: { rillaboom: 46.9 } }, 'raichumegay')).toBe(0);
  });

  const regs = [
    { id: 'm-d', juego: 'champions', desde: '2026-12-02', equipos: 122 },
    { id: 'm-c', juego: 'champions', desde: '2026-09-09', equipos: 950 },
    { id: 'm-b', juego: 'champions', desde: '2026-06-18', equipos: 800 },
    { id: 'sv-j', juego: 'sv', desde: '2025-09-01', equipos: 40 },
  ];
  it('la regulación anterior es la del mismo juego que empezó justo antes', () => {
    expect(previousRegulation(regs, 'm-d')?.id).toBe('m-c');
    expect(previousRegulation(regs, 'm-b')).toBeNull();
    expect(previousRegulation(regs, 'sv-j')).toBeNull();
  });
});

describe('sets', () => {
  it('muestra las mismas secciones para toda la regulación según lo que publican las fuentes', () => {
    expect(visibleSections({ cobertura: { objetos: 0.8, habilidades: 0.8, teratipos: 0.01, movimientos: 0.8 } })).toEqual([
      'objetos',
      'habilidades',
      'movimientos',
    ]);
    expect(visibleSections({ cobertura: { objetos: 0, habilidades: 0, teratipos: 0, movimientos: 0 } })).toEqual([]);
  });

  it('nunca muestra 0 % para algo que sí aparece', () => {
    expect(formatShare(1, 446)).toBe('<1');
    expect(formatShare(4, 446)).toBe('<1'); // 0,9 %
    expect(formatShare(5, 446)).toBe('1');
    expect(formatShare(23, 46)).toBe('50');
    expect(formatShare(0, 46)).toBe('0');
  });
});

describe('escala del gráfico', () => {
  it('empieza en 0 y termina en un valor redondo por encima del máximo', () => {
    expect(niceMax([58.9, 38.5, 44.5])).toBe(80);
    expect(niceMax([12, 18])).toBe(20);
    expect(niceMax([3, 4.5])).toBe(5);
    expect(niceMax([97])).toBe(100);
    expect(niceMax([0, 0])).toBe(10);
  });
});

describe('muestras pequeñas', () => {
  it('dice cuántos puntos mueve un solo equipo', () => {
    expect(pointsPerTeam(2)).toBe(50);
    expect(pointsPerTeam(30)).toBe(3.3);
    expect(pointsPerTeam(0)).toBe(0);
  });
});
