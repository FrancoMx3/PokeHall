import { load } from 'cheerio';
import { LadderSchema, type Ladder, toId } from '@pokehall/shared';
import { pagina } from './archivo';

// Solo la tabla de uso, no las cifras condicionales de compañeros ni los textos promocionales.
export function ladder(html: string, url: string): Ladder | null {
  const $ = load(html),
    list = $('#min_list').first();
  const formato = list.attr('class')?.match(/\b(gen\d+(?:champions)?vgc[a-z0-9]+?)(bo3)?\b/i);
  const formatos: Record<string, string> = {
    ...Object.fromEntries(
      ['a', 'b', 'c', 'd'].map((x) => ['gen9championsvgc2026regm' + x, 'm-' + x]),
    ),
    gen9vgc2025regi: 'sv-i',
    gen9vgc2024regh: 'sv-h',
    gen9vgc2025regg: 'sv-g',
    gen9vgc2024regf: 'sv-f',
    gen9vgc2024rege: 'sv-e',
    gen9vgc2023regd: 'sv-d',
    gen9vgc2023regulationc: 'sv-c',
    gen9vgc2023series2: 'sv-b',
    gen9vgc2023series1: 'sv-a',
    gen8vgc2022: 'vgc22',
    gen7vgc2019ultraseries: 'vgc19',
    gen7vgc2018: 'vgc18',
    gen7vgc2017: 'vgc17',
    gen6vgc2016: 'vgc16',
    gen6vgc2015: 'vgc15',
    gen6vgc2014: 'vgc14',
    gen5vgc2013: 'vgc13',
    gen5vgc2012: 'vgc12',
    gen5vgc2011: 'vgc11',
    gen4vgc2010: 'vgc10',
    gen4vgc2009: 'vgc09',
  };
  const slug = formato?.[1]?.toLowerCase(),
    reg = slug ? formatos[slug] : undefined;
  if (!formato || !reg) return null;
  const filas: Ladder['filas'] = [];
  const seen = new Set<string>();
  for (const a of list.find('a.pokedex_entry').toArray()) {
    const nombre = $(a).attr('data-name')?.trim(),
      uso = $(a)
        .attr('style')
        ?.match(/--share:\s*(\d+(?:\.\d+)?)(?:\s*;|\s*$)/)?.[1];
    if (
      !nombre ||
      !toId(nombre) ||
      !uso ||
      seen.has(toId(nombre)) ||
      !$(a)
        .attr('href')
        ?.startsWith('/pokedex/' + formato[0] + '/')
    )
      continue;
    seen.add(toId(nombre));
    const wr = $(a)
      .find('.pokedex-list-winrate')
      .text()
      .match(/([\d.]+)%/)?.[1];
    filas.push({ nombre, uso: Number(uso), victorias: wr ? Number(wr) : null });
  }
  const result = LadderSchema.safeParse({
    url: new URL('/pokedex/' + formato[0], url).href,
    modo: formato[2] ? 'bo3' : 'bo1',
    reg,
    filas,
  });
  return result.success ? result.data : null;
}
export function sinPorcentajes(html: string) {
  const $ = load(html);
  const entries = $('#min_list a.pokedex_entry');
  return (
    entries.length > 0 &&
    entries
      .toArray()
      .every((a) => /^(?:#\d+|Legal)$/i.test($(a).find('span.float-right').last().text().trim()))
  );
}
export const ladderLinks = (html: string, url: string) =>
  pagina(html, url, /^\/pokedex\/gen\d+(?:champions)?vgc[a-z0-9]+(?:bo3)?$/i);
