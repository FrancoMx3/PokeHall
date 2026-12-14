import { it, expect } from 'vitest';
import { type Equipo, type DexLite, computeMetaStats, toId } from '@pokehall/shared';
import { resolveCompetitiveForms } from '../src/competitive';

const names = [
  'Rayquaza',
  'Rayquaza-Mega',
  'Raichu',
  'Raichu-Mega-X',
  'Raichu-Mega-Y',
  'Raichu-Mega-Z',
];
const dex: DexLite = {
  species: Object.fromEntries(
    names.map((name) => [
      toId(name),
      { name, baseSpecies: name.split('-')[0], forme: name.split('-').slice(1).join('-') },
    ]),
  ),
  megaStones: {
    raichunitex: 'Raichu-Mega-X',
    raichunitey: 'Raichu-Mega-Y',
    raichunitez: 'Raichu-Mega-Z',
  },
};
function team(
  regulacion: string,
  especie: string,
  objeto: string | null,
  movimientos: string[] = [],
) {
  return {
    fecha: '2026-10-01',
    regulacion,
    pokemon: [{ especie, objeto, movimientos, especie_id: toId(especie) }],
  } as Equipo;
}
it('separa base, X, Y y Z aunque lleguen con el mismo id base', () => {
  const teams = ['Focus Sash', 'Raichunite X', 'Raichunite Y', 'Raichunite Z'].map((i) =>
    team('m-c', 'Raichu', i),
  );
  resolveCompetitiveForms(teams, dex);
  expect(computeMetaStats('m-c', teams).uso).toEqual({
    raichu: 25,
    raichumegax: 25,
    raichumegay: 25,
    raichumegaz: 25,
  });
});
it('solo deduce Mega Rayquaza cuando la regulación y el set lo permiten', () => {
  const teams = [
    team('vgc16', 'Rayquaza', null, ['Dragon Ascent']),
    team('vgc19', 'Rayquaza', 'Life Orb', ['Dragon Ascent']),
    team('vgc19', 'Rayquaza', 'Flyinium Z', ['Dragon Ascent']),
    team('sv-i', 'Rayquaza', 'Focus Sash', ['Dragon Ascent']),
    team('vgc19', 'Rayquaza', 'Life Orb'),
    team('vgc19', 'Rayquaza-Mega', null),
  ];
  resolveCompetitiveForms(teams, dex);
  expect(teams.map((t) => t.pokemon[0]!.especie)).toEqual([
    'Rayquaza-Mega',
    'Rayquaza-Mega',
    'Rayquaza',
    'Rayquaza',
    'Rayquaza',
    'Rayquaza-Mega',
  ]);
});
