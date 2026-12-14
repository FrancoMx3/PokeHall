import { describe, expect, it } from 'vitest';
import { monthlySeries, previousRegulation, seriesDelta } from './meta-series';

describe('uso mensual del meta', () => {
  const meta = {
    equipos: 938,
    timeline: [
      { mes: '2026-09', equipos: 331, uso: { rillaboom: 40.2 } },
      { mes: '2026-10', equipos: 384, uso: { rillaboom: 45.1 } },
      { mes: '2026-11', equipos: 220, uso: { rillaboom: 49.6 } },
      // Mes residual: 15 equipos de torneos tardíos (1,6 % del total). No es representativo.
      { mes: '2026-12', equipos: 15, uso: { rillaboom: 33.3 } },
    ],
  };

  it('usa el porcentaje tal cual (sin volver a dividir entre los equipos)', () => {
    expect(monthlySeries(meta, 'rillaboom').map((p) => p.pct)).toEqual([40.2, 45.1, 49.6]);
  });

  it('una especie que sube de uso tiene tendencia positiva aunque el último mes tenga menos torneos', () => {
    expect(seriesDelta(monthlySeries(meta, 'rillaboom'))).toBe(9.4);
  });

  it('una especie ausente un mes cuenta como 0 %', () => {
    expect(monthlySeries(meta, 'kingambit').map((p) => p.pct)).toEqual([0, 0, 0]);
  });
});

describe('regulación anterior', () => {
  const regs = [
    { id: 'm-d', juego: 'champions', desde: '2026-12-02', equipos: 122 },
    { id: 'm-c', juego: 'champions', desde: '2026-09-09', equipos: 950 },
    { id: 'm-b', juego: 'champions', desde: '2026-06-18', equipos: 800 },
    { id: 'sv-j', juego: 'sv', desde: '2025-09-01', equipos: 40 },
  ];
  it('es la del mismo juego que empezó justo antes', () => {
    expect(previousRegulation(regs, 'm-d')?.id).toBe('m-c');
    expect(previousRegulation(regs, 'm-b')).toBeNull();
    expect(previousRegulation(regs, 'sv-j')).toBeNull();
  });
});
