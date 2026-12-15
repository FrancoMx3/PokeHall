import { describe, expect, it } from 'vitest';
import { type DexLite, type Registro, toId, normalizeSpecies } from '@pokehall/shared';
import { toDexLite } from '../src/dex';
import { victoryRoad } from '../src/adapters/victory';
import { libertyIndex, libertyTeams, traducir } from '../src/adapters/liberty';
import { ladder, sinPorcentajes } from '../src/adapters/pikalytics';
import { unicos, validarCodigos, alquileres } from '../src/library';

const pokemon = ['Charizard', 'Raichu', 'Venusaur', 'Arcanine', 'Alakazam', 'Clefable'];
const dex: DexLite = {
  species: Object.fromEntries(pokemon.map((name) => [toId(name), { name }])),
  megaStones: {},
};
const icons = pokemon.map((name) => '<img src="/icons/' + name + '.png">').join('');
const jp = 'https://liberty-note.com/2026/12/02/champions-seasonm8-top100/';
const vr = 'https://victoryroad.pro/champions-replica/';

describe('Resultados externos', () => {
  it('resuelve piedras compartidas según la forma previa, en cualquier orden de Pokédex', () => {
    for (const forms of [
      ['Curly', 'Stretchy', 'Droopy'],
      ['Stretchy', 'Droopy', 'Curly'],
    ]) {
      const dex = toDexLite({
        descargado: '',
        moves: {},
        species: Object.fromEntries(
          forms.map((f) => {
            const name = `Tatsugiri-${f}-Mega`;
            return [
              toId(name),
              {
                name,
                num: 978,
                types: ['Dragon', 'Water'],
                baseSpecies: 'Tatsugiri',
                forme: f + '-Mega',
                requiredItem: 'Tatsugirinite',
                battleOnly: f === 'Curly' ? 'Tatsugiri' : 'Tatsugiri-' + f,
              },
            ];
          }),
        ),
      });
      const opts = { dex, item: 'Tatsugirinite' };
      expect(normalizeSpecies('Tatsugiri', opts).display).toBe('Tatsugiri-Curly-Mega');
      expect(normalizeSpecies('Tatsugiri-Droopy', opts).display).toBe('Tatsugiri-Droopy-Mega');
      expect(normalizeSpecies('Tatsugiri-Stretchy-Mega', opts).display).toBe(
        'Tatsugiri-Stretchy-Mega',
      );
    }
  });
  it('descubre solo páginas permitidas y clasifica por la etiqueta real, no por el slug', () => {
    const index = libertyIndex(
      '<article><a href="' +
        jp +
        '">ok</a><a href="https://example.org/2026/12/02/slug/">no</a></article>',
      jp,
    );
    expect(index.articulos).toEqual([jp]);
    const row = '<tr><td>１位</td><td><b>さくら</b></td></tr><tr><td>' + icons + '</td></tr>';
    const html =
      '<span class="dateList__item"><a>レギュレーション M-C</a></span><table><tr><th>名前</th></tr>' +
      row +
      row.replace('Raichu', 'pokeball-sv') +
      '</table>';
    const rows = libertyTeams(html, jp, dex);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ reg: 'm-c', puesto: 1, autor: 'さくら', pokemon });
    expect(libertyTeams('<title>ジュニア</title>' + html, jp, dex)).toEqual([]);
  });
  it('traduce datos de sets sin adivinar los términos desconocidos', () => {
    expect(traducir('moves', 'まもる', 'es')).toBe('Protección');
    expect(traducir('moves', 'まもる', 'en')).toBe('Protect');
    expect(traducir('ability', '?', 'es')).toBe('Sin traducción');
  });
  it('enriquece una sola clasificación con su informe, sin mezclar puestos, autores ni megas', () => {
    const lista: Registro = {
      origen: 'liberty',
      clase: 'ladder',
      autor: 'さくら',
      titulo: 'Temporada M-8',
      reg: 'm-c',
      url: jp,
      puesto: 12,
      pokemon,
      codigo: null,
    };
    const informe: Registro = {
      ...lista,
      clase: 'informe',
      url: jp + 'report/',
      datos: pokemon.map(() => ({ item: 'objeto' })),
      pokemon: [...pokemon.slice(1), 'Charizard-Mega-Y'],
    };
    const match = unicos([informe, lista, lista]);
    expect(match).toHaveLength(1);
    expect(match[0]).toMatchObject({
      tabla: jp,
      clase: 'ladder',
      pokemon: informe.pokemon,
      datos: informe.datos,
    });
    for (const diff of [
      { puesto: 11 },
      { autor: 'ゆき' },
      { reg: 'm-a' },
      { pokemon: [...pokemon.slice(1), 'Charizard-Mega-X'] },
    ]) {
      expect(unicos([informe, { ...lista, ...diff }])).toHaveLength(2);
    }
  });
  it('descubre eventos y archivos y excluye réplicas incompletas', () => {
    const html =
      '<h2>Regulation Set M-C</h2><a href="/champions-replica-m-a/">M-A</a><table><tr><th>Player</th><th>Team</th><th>Code</th><th>Best results</th></tr><tr><td>Luz</td><td>' +
      icons +
      '</td><td>TEST1234</td><td><a href="/2027-final/">Final</a></td></tr></table>';
    const page = victoryRoad(html, vr, dex);
    expect(page.registros[0]).toMatchObject({
      autor: 'Luz',
      pokemon,
      codigo: 'TEST1234',
      reg: 'm-c',
    });
    expect(page.eventos).toEqual(['https://victoryroad.pro/2027-final/']);
    expect(page.archivos).toHaveLength(1);
    expect(victoryRoad(html.replace('Raichu', 'unknown'), vr, dex).registros).toEqual([]);
  });
  it('un solo alquiler por código, sin publicar códigos contradictorios', () => {
    const lista: Registro = {
      origen: 'victory',
      clase: 'alquiler',
      codigo: 'TESTABC123',
      titulo: 'Evento',
      puesto: null,
      autor: 'Ana',
      url: vr,
      reg: 'm-c',
      pokemon,
    };
    const rows = [lista, { ...lista, pokemon: [...pokemon].reverse() }];
    expect(alquileres(validarCodigos(rows).registros)).toHaveLength(1);
    const conflicting = validarCodigos([
      ...rows,
      { ...lista, pokemon: ['Blastoise', ...pokemon.slice(1)] },
    ]);
    expect(conflicting.conflictos.has('m-c::TESTABC123')).toBe(true);
    expect(
      validarCodigos([lista, { ...lista, reg: 'm-b' }]).registros.every(
        (r) => r.codigo === 'TESTABC123',
      ),
    ).toBe(true);
    expect(validarCodigos([{ ...lista, reg: 'sv-g' }]).registros[0]?.codigo).toBeNull();
    expect(validarCodigos([lista, { ...lista, reg: null }]).conflictos.size).toBe(0);
    expect(alquileres(conflicting.registros)).toHaveLength(0);
    expect(conflicting.registros).toHaveLength(3);
    const mega = (suffix: string) => ({
      ...lista,
      pokemon: ['Charizard-Mega-' + suffix, ...pokemon.slice(1)],
    });
    expect(validarCodigos([lista, mega('X')]).conflictos.size).toBe(0);
    expect(validarCodigos([lista, mega('X'), mega('Y')]).conflictos.size).toBe(1);
  });
  it('conserva la identidad del Top 5 y reordena el detalle de otra fuente por especie', () => {
    const principal: Registro = {
      origen: 'top5',
      clase: 'resultado',
      url: vr,
      interno: 'equipo/m-c/123456789abc',
      autor: 'Ana',
      puesto: 1,
      codigo: null,
      pokemon,
      reg: 'm-c',
      titulo: 'Liga',
      torneo: 'liga',
    };
    const extra: Registro = {
      ...principal,
      interno: undefined,
      origen: 'limitless',
      pokemon: [...pokemon].reverse(),
      datos: [...pokemon].reverse().map((name) => ({ item: name })),
    };
    const rows = unicos([principal, extra, { ...extra, torneo: 'otra' }]);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.interno).toBe(principal.interno);
    expect(rows[0]?.datos?.map((d) => d.item)).toEqual(pokemon);
  });
  it('un archivo de posiciones o legalidad no aporta porcentajes', () => {
    for (const text of ['Legal', '#1']) {
      const html =
        '<div id="min_list" class="list gen9championsvgc2026regmb"><a class="pokedex_entry" data-name="Raichu"><span class="float-right">' +
        text +
        '</span></a></div>';
      expect(sinPorcentajes(html)).toBe(true);
      expect(ladder(html, 'https://www.pikalytics.com/')).toBeNull();
    }
  });
  it('admite iconos numéricos únicamente con un nombre de especie conocido', () => {
    const html =
      '<table><tr><th>名前</th></tr><tr><td>1位</td><td><b>Test</b></td></tr><tr><td>' +
      icons.replace('Raichu.png"', '026-150x150.png" alt="ライチュウ"') +
      '</td></tr></table>';
    expect(libertyTeams(html, jp, dex)[0]?.pokemon).toEqual(pokemon);
    expect(libertyTeams(html.replace('ライチュウ', '???'), jp, dex)).toHaveLength(0);
  });
  it('lee la tasa de uso y la de victorias por separado, sin compañeros ni porcentajes inválidos', () => {
    const slug = 'gen9championsvgc2026regmdbo3';
    const entry =
      '<a class="pokedex_entry" href="/pokedex/' +
      slug +
      '/Raichu" data-name="Raichu" style="--share: 12.45"><span class="pokedex-list-winrate">51.7%</span></a>';
    const html = entry + '<div id="min_list" class="list ' + slug + '">' + entry + entry + '</div>';
    const url = 'https://www.pikalytics.com/';
    expect(ladder(html, url)).toMatchObject({
      reg: 'm-d',
      modo: 'bo3',
      filas: [{ nombre: 'Raichu', uso: 12.45, victorias: 51.7 }],
    });
    expect(ladder(html.replaceAll('12.45', '123'), url)).toBeNull();
    expect(ladder(entry, url)).toBeNull();
  });
});
