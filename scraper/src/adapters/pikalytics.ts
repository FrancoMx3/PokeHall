import { load } from 'cheerio';
import { LadderSchema, type Ladder, toId } from '@pokehall/shared';
import { pagina } from './archivo';

// Solo la tabla de uso, no las cifras condicionales de compañeros ni los textos promocionales.
export function ladder(html: string, url: string): Ladder | null {
  const $ = load(html),
    list = $('#min_list').first();
  const formato = list.attr('class')?.match(/\b(gen\d+championsvgc\d{4}regm([a-z])(bo3)?)\b/i);
  if (!formato) return null;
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
        ?.startsWith('/pokedex/' + formato[1] + '/')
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
    url: new URL('/pokedex/' + formato[1], url).href,
    modo: formato[3] ? 'bo3' : 'bo1',
    reg: 'm-' + formato[2]!.toLowerCase(),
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
  pagina(html, url, /^\/pokedex\/gen\d+championsvgc\d{4}regm[a-z](?:bo3)?$/i);
