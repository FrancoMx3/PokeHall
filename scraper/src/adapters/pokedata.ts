import {
  detectRegulation,
  normalizeCountry,
  normalizeSpecies,
  regulationForDate,
  toId,
  type DexLite,
  type Division,
  type PokemonSet,
  type RegulacionDef,
} from '@pokehall/shared';
import { loadCalendar, regulationOnDate } from '../calendar';
import type { LoadedConfig, PokedataFuente } from '../config';
import { parseEventDate } from '../dates';
import { speciesFromBracketed } from '../forms';
import { HttpError } from '../http';
import { sourceState } from '../state';
import type { AdapterContext, AdapterResult } from './types';

/**
 * Adaptador de pokedata.ovh: clasificaciones oficiales de Play! Pokémon (RK9) con las listas de
 * equipos abiertas que publica Pokémon desde la temporada 2023.
 *
 * - Índice antiguo (/standingsVGC/): un JSON por división con la decklist incluida.
 * - Índice nuevo (/standings2/, desde la temporada 2026): clasificación y listas de equipos van en
 *   JSON separados; se unen por nombre + país. El orden del array es el puesto final.
 * - Ninguno indica la regulación: se toma del nombre, de la vigencia oficial (config/formats.json)
 *   o del calendario observado en Limitless (calendar.ts), por este orden.
 * - Incremental ("agregar"): cada evento se procesa una vez (state.json). Un evento reciente sin
 *   resultados o sin listas todavía se reintenta en la siguiente ejecución.
 */

export interface PokedataEvento {
  /** Id de pokedata ("0000195" en el índice antiguo, "1000090" en el nuevo). */
  id: string;
  indice: 'antiguo' | 'nuevo';
  nombre: string;
  fecha: string;
}

/** Jugador del JSON del índice antiguo. */
export interface PokedataOldPlayer {
  name: string;
  placing: number | null;
  drop?: number | null;
  decklist?: {
    id?: string;
    name: string;
    ability?: string | null;
    item?: string | null;
    teratype?: string | null;
    stat_alignment?: string | null;
    badges?: string[];
  }[];
}

/** Clasificación del índice nuevo. */
export interface PokedataNewStandings {
  tournament?: { title?: string; date?: string };
  standings?: { players?: { n: string; c?: string | null }[] };
}

/** Lista de equipo del índice nuevo: tl = [dex, forma, naturaleza, tera, habilidad, especie, objeto, movimientos]. */
export interface PokedataRoster {
  n: string;
  c?: string | null;
  d: string;
  tl?: [string, string, string | null, string | null, string | null, string, string | null, string[]][];
}

const DIVISION_FILE: Record<PokedataEvento['indice'], Record<Division, string>> = {
  antiguo: { masters: 'Masters', senior: 'Seniors', junior: 'Juniors' },
  nuevo: { masters: 'Masters', senior: 'Senior', junior: 'Junior' },
};
const DIVISION_LETTER: Record<Division, string> = { masters: 'M', senior: 'S', junior: 'J' };
/** Días tras los que un evento sin resultados o sin listas se da por cerrado. */
const DIAS_ESPERA = 21;

const decode = (s: string) =>
  s
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();

/** Eventos de VGC del índice antiguo (botones "NNNNNNN/" con "Nombre - Fechas"). */
export function parseOldIndex(html: string): PokedataEvento[] {
  const out: PokedataEvento[] = [];
  const re = /location\.href='(\d{7})\/'[^>]*>([\s\S]*?)<\/button>/g;
  for (const m of html.matchAll(re)) {
    const [nombre, fechas] = decode(m[2]!).split(/\s+-\s+(?=[A-Z][a-z]+ \d)/);
    const fecha = fechas ? parseEventDate(fechas) : null;
    if (nombre && fecha) out.push({ id: m[1]!, indice: 'antiguo', nombre, fecha });
  }
  return out;
}

/** Eventos de VGC del índice nuevo (tarjetas "tournament vg" con un formulario POST id=…). */
export function parseNewIndex(html: string): PokedataEvento[] {
  const out: PokedataEvento[] = [];
  const re =
    /class="tournament vg"[\s\S]*?class="title">([\s\S]*?)<\/div>[\s\S]*?class="dates">([\s\S]*?)<\/div>[\s\S]*?name="id" value="(\d+)"/g;
  for (const m of html.matchAll(re)) {
    const fecha = parseEventDate(decode(m[2]!));
    if (fecha) out.push({ id: m[3]!, indice: 'nuevo', nombre: decode(m[1]!), fecha });
  }
  return out;
}

/** "Joseph Ugarte [US]" → { nombre, pais }. */
export function splitNameCountry(raw: string): { nombre: string; pais: string | null } {
  const m = /^(.*?)\s*\[([A-Za-z]{2})\]\s*$/.exec(raw.trim());
  return m ? { nombre: m[1]!.trim(), pais: m[2]!.toUpperCase() } : { nombre: raw.trim(), pais: null };
}

function toSet(raw: string, item: string | null | undefined, config: LoadedConfig, dex: DexLite | null, rest: Partial<PokemonSet>): PokemonSet {
  const objeto = item?.trim() || null;
  const n = normalizeSpecies(speciesFromBracketed(raw, dex), { alias: config.alias, dex: dex ?? undefined, item: objeto });
  return {
    especie: n.display,
    especie_id: n.id,
    forma: n.forma,
    apodo: null,
    objeto,
    habilidad: null,
    teratipo: null,
    naturaleza: null,
    evs: null,
    ivs: null,
    nivel: null,
    movimientos: [],
    ...rest,
  };
}

export function oldDeckToSets(deck: NonNullable<PokedataOldPlayer['decklist']>, config: LoadedConfig, dex: DexLite | null): PokemonSet[] {
  return deck.map((p) =>
    toSet(p.name, p.item, config, dex, {
      habilidad: p.ability?.trim() || null,
      teratipo: p.teratype?.trim() || null,
      naturaleza: p.stat_alignment?.trim() || null,
      movimientos: (p.badges ?? []).map((m) => m.trim()).filter(Boolean).slice(0, 4),
    }),
  );
}

export function rosterToSets(tl: NonNullable<PokedataRoster['tl']>, config: LoadedConfig, dex: DexLite | null): PokemonSet[] {
  return tl.map(([, , nature, tera, ability, species, item, moves]) =>
    toSet(species, item, config, dex, {
      habilidad: ability?.trim() || null,
      teratipo: tera?.trim() || null,
      naturaleza: nature?.trim() || null,
      movimientos: (moves ?? []).map((m) => m.trim()).filter(Boolean).slice(0, 4),
    }),
  );
}

interface Fila {
  puesto: number;
  nombre: string;
  pais: string | null;
  pokemon: PokemonSet[] | null;
}

/** Top N de una división en el índice antiguo. */
export function oldStandingsToRows(players: PokedataOldPlayer[], maxPuesto: number, config: LoadedConfig, dex: DexLite | null): Fila[] {
  return players
    .filter((p) => typeof p.placing === 'number' && p.placing >= 1 && p.placing <= maxPuesto)
    .sort((a, b) => a.placing! - b.placing!)
    .map((p) => ({
      puesto: p.placing!,
      ...splitNameCountry(p.name),
      pokemon: p.decklist?.length === 6 ? oldDeckToSets(p.decklist, config, dex) : null,
    }));
}

/** Top N de una división en el índice nuevo, uniendo la clasificación con las listas por nombre + país. */
export function newStandingsToRows(
  standings: PokedataNewStandings,
  roster: PokedataRoster[],
  division: Division,
  maxPuesto: number,
  config: LoadedConfig,
  dex: DexLite | null,
): Fila[] {
  const key = (n: string, c: string | null | undefined) => `${toId(n)}|${(c ?? '').toUpperCase()}`;
  const lists = new Map(roster.filter((r) => r.d === DIVISION_LETTER[division]).map((r) => [key(r.n, r.c), r.tl]));
  return (standings.standings?.players ?? []).slice(0, maxPuesto).map((p, i) => {
    const tl = lists.get(key(p.n, p.c));
    return {
      puesto: i + 1,
      nombre: p.n.trim(),
      pais: normalizeCountry(p.c),
      pokemon: tl?.length === 6 ? rosterToSets(tl, config, dex) : null,
    };
  });
}

/** Regulación de un evento oficial: nombre → vigencia oficial → calendario observado. */
export function regulationForEvent(
  ev: Pick<PokedataEvento, 'nombre' | 'fecha'>,
  config: LoadedConfig,
  calendario: Parameters<typeof regulationOnDate>[0],
): RegulacionDef | null {
  const byId = (id: string | null) => (id ? (config.formats.regulaciones.find((r) => r.id === id) ?? null) : null);
  return detectRegulation(ev.nombre, config.formats, ev.fecha) ?? regulationForDate(ev.fecha, 'vgc', config.formats) ?? byId(regulationOnDate(calendario, ev.fecha));
}

export async function runPokedata(fuente: PokedataFuente, ctx: AdapterContext): Promise<AdapterResult> {
  const { http, config, dex, log, now } = ctx;
  const st = sourceState(ctx.state, fuente.id);
  const base = fuente.baseUrl.replace(/\/+$/, '');
  const hoy = now.toISOString().slice(0, 10);
  const avisos: string[] = [];
  const calendario = await loadCalendar(ctx.cacheDir);

  // 1) Índices. El nuevo va primero: si un evento aparece en ambos, se usa el nuevo.
  const eventos: PokedataEvento[] = [];
  if (fuente.indices.includes('nuevo')) eventos.push(...parseNewIndex(await http.text(`${base}/standings2/`)));
  if (fuente.indices.includes('antiguo')) {
    const vistos = new Set(eventos.map((e) => `${e.fecha}|${toId(e.nombre)}`));
    eventos.push(...parseOldIndex(await http.text(`${base}/standingsVGC/`)).filter((e) => !vistos.has(`${e.fecha}|${toId(e.nombre)}`)));
  }
  const pendientes = eventos
    .filter((e) => e.fecha >= fuente.desde && e.fecha <= hoy && !st.procesados[`${e.indice}:${e.id}`])
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const lote = pendientes.slice(0, fuente.maxEventosPorEjecucion);
  if (pendientes.length > lote.length) avisos.push(`${pendientes.length - lote.length} evento(s) quedan pendientes para la siguiente ejecución`);

  // 2) Resultados de cada evento.
  const candidatos: unknown[] = [];
  const procesados: string[] = [];
  for (const ev of lote) {
    const reg = regulationForEvent(ev, config, calendario);
    if (!reg) {
      avisos.push(`${ev.nombre}: no se pudo deducir la regulación (falta calendario de Limitless para ${ev.fecha})`);
      continue;
    }
    const antiguo = Date.parse(hoy) - Date.parse(ev.fecha) > DIAS_ESPERA * 86_400_000;
    let filas = 0;
    let conEquipo = 0;
    try {
      const roster = ev.indice === 'nuevo' ? await loadRoster(`${base}/standings2/RosterData/${ev.id}.json`) : [];
      for (const division of fuente.divisiones) {
        const file = DIVISION_FILE[ev.indice][division];
        let rows: Fila[];
        let jugadores: number | null;
        let url: string;
        if (ev.indice === 'antiguo') {
          url = `${base}/standingsVGC/${ev.id}/${file.toLowerCase()}/`;
          const players = await optionalJson<PokedataOldPlayer[]>(`${url}${ev.id}_${file}.json`);
          if (!players) continue;
          jugadores = players.length;
          rows = oldStandingsToRows(players, config.sources.maxPuesto, config, dex);
        } else {
          url = `${base}/standings2/`;
          const standings = await optionalJson<PokedataNewStandings>(`${base}/standings2/standings/${ev.id}_${file}.json`);
          if (!standings) continue;
          jugadores = standings.standings?.players?.length ?? null;
          rows = newStandingsToRows(standings, roster, division, config.sources.maxPuesto, config, dex);
        }
        filas += rows.length;
        for (const r of rows) {
          if (!r.pokemon) continue;
          conEquipo++;
          candidatos.push({
            fuente: fuente.grupo,
            torneo: {
              nombre: ev.nombre,
              fecha: ev.fecha,
              formato: reg.formato,
              regulacion: reg.id,
              url: division === 'masters' ? url : null,
              jugadores: division === 'masters' ? jugadores : null,
              id_externo: `${ev.indice}:${ev.id}`,
              organizador: 'Play! Pokémon',
              online: false,
            },
            puesto: r.puesto,
            etiqueta_puesto: null,
            division,
            jugador: r.nombre,
            pais: r.pais,
            url: null,
            id_externo: `${ev.indice}:${ev.id}:${division}:${r.puesto}`,
            pokemon: r.pokemon,
          });
        }
      }
    } catch (err) {
      avisos.push(`${ev.nombre}: ${(err as Error).message}`);
      continue;
    }
    // Eventos antiguos (2018-2022) no tienen listas: se marcan para no volver a pedirlos.
    if (conEquipo > 0 || antiguo) procesados.push(`${ev.indice}:${ev.id}`);
    else if (filas > 0) avisos.push(`${ev.nombre}: hay clasificación pero aún no hay listas de equipos`);
  }
  log.info(`${lote.length} evento(s) de ${pendientes.length} pendientes; ${candidatos.length} equipos`);
  return { candidatos, modo: 'agregar', revisados: eventos.length, torneosRevisados: lote.length, avisos: avisos.slice(0, 30), procesados };

  async function optionalJson<T>(url: string): Promise<T | null> {
    try {
      return parseLenientJson<T>(await http.text(url));
    } catch (err) {
      if (err instanceof HttpError && err.status === 404) return null;
      throw err;
    }
  }

  async function loadRoster(url: string): Promise<PokedataRoster[]> {
    const r = await optionalJson<PokedataRoster[]>(url);
    return Array.isArray(r) ? r : [];
  }
}

/**
 * JSON de pokedata con alguna errata conocida: valores sin comillas como `"table":Bye`.
 * Si el JSON estricto falla, se entrecomillan las palabras sueltas usadas como valor.
 */
export function parseLenientJson<T>(text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    const fixed = text.replace(/:\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?=[,}\]])/g, (m, w: string) =>
      w === 'true' || w === 'false' || w === 'null' ? m : `:"${w}"`,
    );
    return JSON.parse(fixed) as T;
  }
}
