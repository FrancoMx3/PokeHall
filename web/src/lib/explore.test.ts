import { it, expect } from 'vitest';
import type { Registro, MetaStats, Ladder } from '@pokehall/shared';
import { filtrarListas, metricas } from './explore';

const row: Registro = {
  autor: 'れん',
  origen: 'liberty',
  clase: 'informe',
  reg: 'm-c',
  codigo: null,
  puesto: 14,
  url: 'https://liberty-note.com/',
  titulo: 'Temporada M-7',
  pokemon: ['Raichu-Mega-Y', 'Garchomp', 'Politoed', 'Clefable', 'Farigiraf', 'Metagross'],
  datos: [{ moves: 'Protección' }],
};
it('combina filtros en Japón y conserva distinciones entre formas', () => {
  for (const q of ['q=れん', 'pk=garchomp,raichumegay&sets=1&reg=m-c&top=16&q=proteccion'])
    expect(filtrarListas([row], new URLSearchParams('vista=japon&' + q))).toEqual([row]);
  for (const q of [
    'pk=raichu',
    'pk=raichumegax',
    'top=8',
    'reg=m-b',
    'vista=alquiler',
    'vista=ampliado',
  ])
    expect(filtrarListas([row], new URLSearchParams(q))).toHaveLength(0);
});
it('compara porcentajes de la misma regulación sin promediar ni inventar ceros', () => {
  const info: Ladder = {
    reg: 'm-d',
    modo: 'bo1',
    url: 'https://www.pikalytics.com/',
    filas: [
      { nombre: 'Rillaboom', uso: 53.04, victorias: 49.99 },
      { nombre: 'Raichu', uso: 22, victorias: null },
      { nombre: 'Ditto', uso: 1, victorias: null },
    ],
  };
  const meta = { regulacion: 'm-d', uso: { rillaboom: 49.6, raichu: 2 } } as unknown as MetaStats;
  const rows = metricas(info, meta, new Set(['raichu']));
  expect(rows.map((r) => r.delta)).toEqual([-3.4, null, null]);
  expect(rows[0]?.wins).toBe(49.99);
  expect(metricas({ ...info, reg: 'm-c' }, meta, new Set()).every((r) => r.local === null)).toBe(
    true,
  );
});
