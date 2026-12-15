import { load, type CheerioAPI } from 'cheerio';
import { RegistroSchema, type Registro, type DexLite } from '@pokehall/shared';
import { especie, limpio, enlace, agregar } from './archivo';
import names from '../../../config/lexico-ja.json';

const lexicon: Record<string, Record<string, string[]>> = names;
const diccionario: Record<string, string> = {
  特性: 'ability',
  持ち物: 'item',
  性格: 'nature',
  技: 'moves',
};
const categoria =
  /^\/category\/(?:pokemon-champions\/double-battle-champions\/(?:team-report-champions|top-result-champions)|scarlet-violet\/double-battle-sv\/(?:team-report-sv|top-result-sv)|sword-shield\/double-battle\/(?:team-report|top-result))(?:\/page\/\d+)?\/$/;

export function libertyIndex(html: string, url: string) {
  const $ = load(html);
  const links = (selector: string, patron: RegExp) => [
    ...new Set(
      $(selector)
        .toArray()
        .flatMap((el) => {
          const path = enlace($(el).attr('href'), url);
          return path && patron.test(new URL(path).pathname) ? [path] : [];
        }),
    ),
  ];
  return {
    articulos: links('article a[href]', /^\/20\d{2}\/\d{2}\/\d{2}\/[\w-]+\/$/),
    paginas: links('link[rel=next],a[href*="/page/"]', categoria),
  };
}

function regulation($: CheerioAPI) {
  // El slug de M-D incluye «m-c». Solo se lee la etiqueta del propio artículo.
  const tag = $('.dateList__item a')
    .map((_, a) => $(a).text())
    .get()
    .join(' ')
    .normalize('NFKC');
  const champions = tag.match(/レギュレーション\s*(M-[A-Z])\b/i)?.[1]?.toLowerCase();
  if (champions) return champions;
  const sv = tag.match(/レギュレーション\s*([A-J])\b/i)?.[1]?.toLowerCase();
  if (sv) return 'sv-' + sv;
  const svArticle =
    $('.dateList__item a[href*="scarlet-violet"], .breadcrumb a[href*="scarlet-violet"]').length >
      0 || /スカーレット|バイオレット|ポケモンSV/i.test(tag);
  if (svArticle && /シリーズ1(?!\d)/.test(tag)) return 'sv-a';
  if (svArticle && /シリーズ2(?!\d)/.test(tag)) return 'sv-b';
  if (/シリーズ12/.test(tag)) return 'vgc22';
  return null;
}
export function traducir(campo: string, valor: string, idioma: 'es' | 'en') {
  const name = campo === 'moves' ? 'move' : campo;
  const piezas = valor
    .normalize('NFKC')
    .split(/[/→・\n]+/)
    .filter(Boolean);
  const valores = piezas.map((s) => {
    const token = s.trim().replace('ダブルウィング', 'ダブルウイング');
    const texto = lexicon[name]?.[token]?.[idioma === 'es' ? 0 : 1];
    return texto ?? (idioma === 'es' ? 'Sin traducción' : 'Untranslated');
  });
  return valores.join(campo === 'ability' ? ' → ' : ' / ');
}

function evento(url: string) {
  const slug = new URL(url).pathname.split('/').at(-2) ?? '';
  const season = slug.match(/seasonm(\d+)|double-m(\d+)/i);
  const gc = slug.match(/^gc(\d+)-([0-9ivx]+)-/i);
  if (season) return 'Temporada M-' + (season[1] ?? season[2]) + ' · Dobles';
  if (gc) return 'Global Challenge ' + gc[1] + ' · ' + (gc[2] === 'i' ? '1' : gc[2]!.toUpperCase());
  if (slug.includes('mega-evolution')) return 'Desafío de Megaevolución';
  if (slug.includes('pjcs'))
    return 'Japan Championships' + (slug.includes('qualifier') ? ' · Clasificatorio' : '');
  const cup = slug.match(/terurun-challenge-champions-(\d+)/);
  if (/^teruchalle\d+-/.test(slug)) return 'Terurun Challenge #' + slug.match(/\d+/)?.[0];
  if (cup) return 'Terurun Challenge #' + cup[1];
  if (slug.includes('warm-up')) return 'Warm-Up Challenge';
  if (slug.includes('poke_times')) return 'Poké Times Cup';
  return 'Combates dobles · archivo';
}

export function libertyTeams(html: string, url: string, dex: DexLite): Registro[] {
  const $ = load(html),
    result: Registro[] = [];
  const titulo = limpio($('title').text().split('│')[0] ?? '');
  if (/ジュニア|シニア|junior|senior/i.test(titulo + url)) return [];
  const reg = regulation($);
  const common = {
    origen: 'liberty' as const,
    url,
    reg,
    fechaPublicacion: new URL(url).pathname.slice(1, 11).replaceAll('/', '-'),
  };
  const nameFrom = (img: ReturnType<CheerioAPI>) => {
    const src = img.attr('data-layzr') ?? img.attr('data-src') ?? img.attr('src');
    const found = especie(src, dex);
    if (found || !src || !/\/\d+(?:fire)?(?:-\w+)?\.png$/i.test(src)) return found;
    // Algunas publicaciones antiguas usan un número de archivo y el nombre japonés como texto alternativo.
    const label = lexicon.species?.[img.attr('alt')?.trim() ?? '']?.[0];
    return label ? especie(label, dex) : '';
  };
  // Cada equipo ocupa dos filas consecutivas. Una fila sin seis iconos no se rellena con el vecino.
  $('table').each((_, table) => {
    if (!$(table).find('tr').first().text().includes('名前')) return;
    $(table)
      .find('tr')
      .each((_, tr) => {
        const cells = $(tr).children('td');
        const puesto = Number(
          cells
            .eq(0)
            .text()
            .normalize('NFKC')
            .match(/^\s*(\d+)位/)?.[1],
        );
        if (!puesto || cells.length < 2) return;
        const autor = limpio(cells.eq(1).find('strong,b').first().text());
        const pokemon = $(tr)
          .next('tr')
          .find('img')
          .map((_, img) => nameFrom($(img)))
          .get();
        if (!autor || autor === '-') return;
        agregar(result, {
          ...common,
          autor,
          pokemon,
          clase: 'ladder',
          titulo: evento(url),
          puesto,
          codigo: null,
        });
      });
  });
  if (result.length) return result;
  const autor = limpio(
    $('h2,h3')
      .filter((_, h) => /(?:パーティ|バトルチーム)作成者/.test($(h).text()))
      .first()
      .next('p')
      .find('strong,b')
      .first()
      .text(),
  ).slice(0, 90);
  const codigo =
    $('body')
      .text()
      .match(/チームID\s*[:：]\s*([A-Z0-9]{10})/i)?.[1]
      ?.toUpperCase() ?? null;
  const pokemon: string[] = [],
    datos: Record<string, string>[] = [];
  $('table').each((_, table) => {
    if (!$(table).text().includes('持ち物')) return;
    const nombre = nameFrom($(table).find('img').first());
    const set: Record<string, string> = {};
    $(table)
      .find('tr')
      .each((_, tr) => {
        const c = $(tr).children('td,th'),
          k = limpio(c.first().text());
        const campo = diccionario[k];
        c.eq(1).find('br').replaceWith('/');
        const value = limpio(c.eq(1).text());
        if (campo && value) {
          set[campo] = traducir(campo, value, 'es');
          set[campo + 'En'] = traducir(campo, value, 'en');
        }
      });
    pokemon.push(nombre);
    datos.push(set);
  });
  const puesto = Number(titulo.normalize('NFKC').match(/最終(\d+)位/)?.[1]) || null;
  const res = RegistroSchema.safeParse({
    ...common,
    clase: 'informe',
    autor: autor || 'Liberty Note',
    titulo: evento(url),
    codigo,
    pokemon,
    datos,
    puesto,
  });
  return res.success ? [res.data] : [];
}
