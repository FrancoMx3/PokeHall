import { it, expect } from 'vitest';
import type { Registro, MetaStats, Ladder } from '@pokehall/shared';
import { filtrarListas, metricas, combinarLadder } from './explore';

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
it('vincula la build al mismo integrante incluso con el detalle sin descargar', () => {
  const team: Registro = {
    ...row,
    datos: undefined,
    busqueda: [{ moves: 'Protect / Thunderbolt' }, { item: 'Focus Sash' }],
  };
  expect(filtrarListas([team], new URLSearchParams('mov=protect&obj=focussash'))).toHaveLength(0);
  expect(
    filtrarListas(
      [team],
      new URLSearchParams('mov=protect,thunderbolt&sp=raichumegay&jugador=れん'),
    ),
  ).toHaveLength(1);
  expect(filtrarListas([team], new URLSearchParams('mov=protect&sp=garchomp'))).toHaveLength(0);
  expect(filtrarListas([row], new URLSearchParams('excluir=raichumegay'))).toHaveLength(0);
  expect(filtrarListas([row], new URLSearchParams('mov=proteccion'))).toEqual([row]);
  const alias = { ...row, aliasAutor: ['Álex VGC'] };
  expect(filtrarListas([alias], new URLSearchParams('jugador=alex'))).toEqual([alias]);
});
it('no promedia modos sin denominadores compatibles', () => {
  const info = {
    reg: 'm-c' as const,
    url: 'https://www.pikalytics.com/' as const,
    filas: [{ nombre: 'Raichu', uso: 20, victorias: null }],
  };
  expect(
    combinarLadder(
      [
        { ...info, modo: 'bo1' as const },
        { ...info, modo: 'bo3' as const, filas: [{ nombre: 'Raichu', uso: 30, victorias: 51 }] },
      ],
      null,
      new Set(),
    )[0],
  ).toMatchObject({ usage: null, detail: 'BO1 20.0% · BO3 30.0%', winsText: 'BO1 — · BO3 51.0%' });
});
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
