import { detectRegulation, normalizeSpecies, regulationForDate, type DexLite, type Division, type PokemonSet, type RegulacionDef } from '@pokehall/shared';
import { join } from 'node:path';
import { loadCalendar, regulationOnDate, type Calendario } from '../calendar';
import type { BulbapediaFuente, LoadedConfig } from '../config';
import { parseEventDate } from '../dates';
import { speciesWithForm } from '../forms';
import { readJson, writeJson } from '../fsutil';
import type { AdapterContext, AdapterResult } from './types';

/**
 * Adaptador de Bulbapedia: equipos campeones del Mundial de VGC (2009 en adelante, por división).
 *
 * - Lee la tabla "World Champion VGC Teams" de la página World Championships con la API de MediaWiki.
 * - Solo trae especies (sin objetos ni movimientos): cuando otra fuente tiene el mismo equipo con
 *   sets completos, la fusión por huella se queda con los de esa fuente.
 * - Fecha y serie de cada año salen de la ficha de la página de ese Mundial; se cachean en
 *   data/cache/bulbapedia.json porque el sitio pide 5 s entre peticiones (Crawl-delay).
 * - Contenido de Bulbapedia bajo licencia CC BY-NC-SA 2.5: se atribuye en la web y en el README.
 */

export interface CampeonBulbapedia {
  anio: number;
  division: Division;
  jugador: string;
  especies: { nombre: string; forma: string | null; etiqueta: string | null }[];
}

interface CacheBulbapedia {
  version: 1;
  /** Año -> datos de la ficha del Mundial. */
  anios: Record<string, { fecha: string | null; serie: string | null }>;
  /** Último wikitext bueno de la tabla de campeones, por si Bulbapedia bloquea la petición. */
  tabla?: string;
}

const WIKI = 'https://bulbapedia.bulbagarden.net/wiki/';
const CACHE_FILE = 'bulbapedia.json';

/** Quita enlaces y plantillas simples de MediaWiki: "[[Ray Rizzo|Ray]]" -> "Ray", "A{{!}}B" -> "B". */
export function cleanWiki(text: string): string {
  return text
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/^[^{}]*\{\{!\}\}/, '')
    .replace(/\{\{[^}]*\}\}/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/'''?/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tabla de campeones: una fila por división; el año aparece solo en la primera fila de cada año. */
export function parseChampionsTable(wikitext: string, desdeAnio: number): CampeonBulbapedia[] {
  const start = wikitext.indexOf('World Champion VGC Teams');
  if (start < 0) return [];
  // Fin de la tabla (los comentarios "==== 2023 ====" entre filas parecen títulos: no sirven de corte).
  const end = wikitext.indexOf('\n|}', start);
  const table = wikitext.slice(start, end < 0 ? undefined : end);
  const out: CampeonBulbapedia[] = [];
  let anio: number | null = null;
  for (const row of table.split(/\n\|-/).slice(1)) {
    const year = /'''(\d{4})'''/.exec(row);
    if (year) anio = Number(year[1]);
    if (!anio || anio < desdeAnio) continue;
    const player = /'''(.+?)'''\s*<br>\s*<small>\s*(Masters|Senior|Junior) Division([^<]*<small>\(Masters Division Predecessor\))?/i.exec(row);
    if (!player) continue;
    // Hasta 2010 la división mayor se llamaba Senior ("predecesora de Masters").
    const division: Division = player[3] ? 'masters' : (player[2]!.toLowerCase() as Division);
    const especies = [...row.matchAll(/\{\{MSP\|\d+\|([^|}]+)((?:\|[^}]*)?)\}\}(?:<br>\s*<small>([\s\S]*?)<\/small>)?/g)].map((m) => {
      const lines = (m[3] ?? '').split(/<br\s*\/?>/).map((l) => cleanWiki(l));
      return {
        nombre: m[1]!.trim(),
        forma: /\|form=([A-Z]+)/.exec(m[2] ?? '')?.[1] ?? null,
        etiqueta: lines[1] || null,
      };
    });
    if (especies.length !== 6) continue;
    out.push({ anio, division, jugador: cleanWiki(player[1]!), especies });
  }
  return out;
}

/** Códigos "form=" de la plantilla MSP que no se deducen de la etiqueta. */
const FORM_CODE: Record<string, string> = {
  T: 'Therian',
  W: 'Wash',
  O: 'Heat',
  A: 'Alolan',
  G: 'Galarian',
  H: 'Hisuian',
  S: 'Shadow Rider',
  I: 'Ice Rider',
  C: 'Crowned',
  R: 'Rapid Strike',
  D: 'Dusk',
  F: 'Female',
};

/** Nombre de Showdown de una especie de la tabla ("Landorus" + T -> "Landorus-Therian"). */
export function bulbapediaSpecies(e: CampeonBulbapedia['especies'][number], dex: DexLite | null): string {
  if (e.forma === 'P') return e.nombre; // Primigenio: forma de combate, se registra la base.
  if (e.forma?.startsWith('M')) {
    const xy = e.forma.slice(1);
    const mega = `${e.nombre}-Mega${xy ? `-${xy}` : ''}`;
    return !dex || dex.species[mega.toLowerCase().replace(/[^a-z0-9]/g, '')] ? mega : e.nombre;
  }
  const qualifier = e.etiqueta ?? (e.forma ? FORM_CODE[e.forma] : null);
  return speciesWithForm(e.nombre, qualifier, dex);
}

function toSets(c: CampeonBulbapedia, config: LoadedConfig, dex: DexLite | null): PokemonSet[] {
  return c.especies.map((e) => {
    const n = normalizeSpecies(bulbapediaSpecies(e, dex), { alias: config.alias, dex: dex ?? undefined });
    return {
      especie: n.display,
      especie_id: n.id,
      forma: n.forma,
      apodo: null,
      objeto: null,
      habilidad: null,
      teratipo: null,
      naturaleza: null,
      evs: null,
      ivs: null,
      nivel: null,
      movimientos: [],
    };
  });
}

/** Ficha del Mundial de un año: fecha de inicio y serie/regulación. */
export function parseInfobox(wikitext: string): { fecha: string | null; serie: string | null } {
  const field = (k: string) => new RegExp(`\\|\\s*${k}\\s*=\\s*([^\\n]*)`).exec(wikitext)?.[1]?.trim() || null;
  const date = field('date');
  const series = field('series');
  return { fecha: date ? parseEventDate(cleanWiki(date)) : null, serie: series ? cleanWiki(series) : null };
}

/** Regulación de un Mundial: serie de la ficha → vigencia oficial → calendario → "VGC <año>". */
export function regulationForWorlds(
  anio: number,
  info: { fecha: string | null; serie: string | null },
  config: LoadedConfig,
  calendario: Calendario,
): RegulacionDef | null {
  const serie = info.serie?.replace(/regulation set/i, 'Regulation');
  const byId = (id: string | null) => (id ? (config.formats.regulaciones.find((r) => r.id === id) ?? null) : null);
  return (
    detectRegulation(serie, config.formats) ??
    (info.fecha ? (regulationForDate(info.fecha, 'vgc', config.formats) ?? byId(regulationOnDate(calendario, info.fecha))) : null) ??
    detectRegulation(`VGC ${anio}`, config.formats)
  );
}

const yearPage = (anio: number) => (anio >= 2023 ? `${anio} Pokémon World Championships` : `${anio} World Championships`);

export async function runBulbapedia(fuente: BulbapediaFuente, ctx: AdapterContext): Promise<AdapterResult> {
  const { http, config, dex, log } = ctx;
  const avisos: string[] = [];
  const parse = async (page: string, section?: number) => {
    const url = `${fuente.apiUrl}?action=parse&page=${encodeURIComponent(page)}&prop=wikitext&format=json&redirects=1${section === undefined ? '' : `&section=${section}`}`;
    const res = await http.json<{ parse?: { wikitext?: { '*': string } }; error?: { info: string } }>(url);
    if (!res.parse?.wikitext) throw new Error(res.error?.info ?? `sin contenido en ${page}`);
    return res.parse.wikitext['*'];
  };

  const cachePath = join(ctx.cacheDir, CACHE_FILE);
  const cache = await readJson<CacheBulbapedia>(cachePath, { version: 1, anios: {} });
  let tabla: string;
  try {
    tabla = await parse(fuente.pagina);
    cache.tabla = tabla;
  } catch (err) {
    if (!cache.tabla) throw err;
    tabla = cache.tabla;
    avisos.push(`Tabla de campeones desde la caché: ${(err as Error).message}`);
  }
  const campeones = parseChampionsTable(tabla, fuente.desdeAnio);
  const calendario = await loadCalendar(ctx.cacheDir);
  const hoy = ctx.now.toISOString().slice(0, 10);

  const candidatos: unknown[] = [];
  for (const anio of [...new Set(campeones.map((c) => c.anio))]) {
    const fijo = fuente.mundiales[String(anio)];
    let info = fijo ? { fecha: fijo.fecha, serie: null } : cache.anios[anio];
    if (!info?.fecha) {
      try {
        info = parseInfobox(await parse(yearPage(anio), 0));
        cache.anios[anio] = info;
      } catch (err) {
        avisos.push(`Mundial ${anio}: ${(err as Error).message}`);
        continue;
      }
    }
    if (!info.fecha || info.fecha > hoy) continue;
    const reg = (fijo?.regulacion ? config.formats.regulaciones.find((r) => r.id === fijo.regulacion) : null) ?? regulationForWorlds(anio, info, config, calendario);
    if (!reg) {
      avisos.push(`Mundial ${anio}: no se pudo deducir la regulación`);
      continue;
    }
    for (const c of campeones.filter((x) => x.anio === anio && fuente.divisiones.includes(x.division))) {
      candidatos.push({
        fuente: fuente.grupo,
        torneo: {
          nombre: `Pokémon World Championships ${anio}`,
          fecha: info.fecha,
          formato: reg.formato,
          regulacion: reg.id,
          url: `${WIKI}${encodeURIComponent(yearPage(anio).replace(/ /g, '_'))}`,
          jugadores: null,
          id_externo: `worlds-${anio}`,
          organizador: 'The Pokémon Company International',
          online: false,
        },
        puesto: 1,
        etiqueta_puesto: null,
        division: c.division,
        jugador: c.jugador,
        pais: null,
        url: `${WIKI}World_Championships`,
        id_externo: `worlds-${anio}:${c.division}`,
        pokemon: toSets(c, config, dex),
      });
    }
  }
  await writeJson(cachePath, cache, true);
  log.info(`${campeones.length} campeones en la tabla; ${candidatos.length} equipos`);
  return { candidatos, modo: 'reemplazar', revisados: campeones.length, torneosRevisados: new Set(campeones.map((c) => c.anio)).size, avisos };
}
