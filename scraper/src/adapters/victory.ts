import { load } from 'cheerio';
import type { Registro, DexLite } from '@pokehall/shared';
import { agregar, codigo, enlace, especie, limpio, pagina } from './archivo';

function regulation(s: string) {
  return s.match(/Regulation(?: Set)?\s+(M-[A-Z])\b/i)?.[1]?.toLowerCase() ?? null;
}
export function victoryRoad(html: string, url: string, dex: DexLite, evento = false) {
  const $ = load(html),
    registros: Registro[] = [],
    eventos = new Set<string>();
  let reg = evento
    ? regulation(
        $('table')
          .first()
          .find('th,td')
          .toArray()
          .map((c) => $(c).text())
          .join(' '),
      )
    : null;
  let seccion = '',
    masters = !evento;
  const titulo = limpio($('h1').first().text() || $('title').text().split('– Victory Road')[0]!);
  $('h2,h3,table').each((_, el) => {
    const text = limpio($(el).text());
    if (el.tagName === 'h2') {
      if (evento) masters = /^(?:teams and )?results$/i.test(text);
      else reg = regulation(text);
      return;
    }
    if (el.tagName === 'h3') {
      if (evento && /juniors?|seniors?/i.test(text)) masters = false;
      seccion = text;
      return;
    }
    if (!masters || !reg) return;
    const header = $(el)
      .find('tr')
      .first()
      .children()
      .map((_, td) => limpio($(td).text()).toLowerCase())
      .get();
    const player = header.indexOf('player'),
      team = header.indexOf('team'),
      code = header.findIndex((x) => x === 'code' || x === 'replica');
    if (player < 0 || team < 0 || (evento && header[0] !== '#')) return;
    $(el)
      .find('tr')
      .slice(1)
      .each((_, tr) => {
        const cells = $(tr).children('td');
        const mon = cells
          .eq(team)
          .find('img')
          .map((_, img) => especie($(img).attr('src'), dex))
          .get();
        const autor = limpio(
          cells.eq(player).find('b,strong').first().text() ||
            cells.eq(player).text().split('(')[0]!,
        );
        const detail = header.includes('best results')
          ? cells.eq(header.indexOf('best results'))
          : $();
        const target = enlace(detail.find('a').first().attr('href'), url);
        if (!evento && target && /^\/20\d\d-[a-z0-9-]+\/$/i.test(new URL(target).pathname))
          eventos.add(target);
        const paste = enlace(
          cells.find('a[href*="pokepast.es"],a[href*="vrpastes.com"]').first().attr('href'),
          url,
          ['pokepast.es', 'www.vrpastes.com', 'vrpastes.com'],
        );
        const puesto = evento ? Number(cells.eq(0).text().trim()) : null;
        if (evento && (!Number.isInteger(puesto) || !puesto)) return;
        const image = cells.eq(code).find('a').attr('href') ?? '';
        const rental =
          code >= 0
            ? (codigo(cells.eq(code).text()) ??
              image.match(/[-_]([A-Z0-9]{10})\.(?:png|jpg|webp)$/)?.[1] ??
              null)
            : null;
        const grupo = evento
          ? titulo
          : limpio(detail.find('a').first().text() || detail.text() || seccion);
        if (!evento && !rental && !paste) return;
        agregar(registros, {
          origen: 'victory',
          clase: evento ? 'resultado' : /ranked battles/i.test(seccion) ? 'ladder' : 'alquiler',
          url: evento ? url : (target ?? url),
          reg,
          autor,
          titulo: grupo,
          pokemon: mon,
          codigo: rental,
          puesto,
          ...(paste ? { paste } : {}),
        });
      });
  });
  return {
    registros,
    eventos: [...eventos],
    archivos: pagina(html, url, /^\/champions-replica-m-[a-z]\/$/),
  };
}
