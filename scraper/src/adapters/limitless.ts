import { detectRegulation, normalizeCountry, normalizeSpecies, toId, type DexLite, type PokemonSet, type RegulacionDef } from '@pokehall/shared';
import type { LimitlessFuente, LoadedConfig } from '../config';
import { loadCalendar, saveCalendar } from '../calendar';
import { sourceState } from '../state';
import type { AdapterContext, AdapterResult } from './types';

/**
 * Adaptador de la API de Limitless (play.limitlesstcg.com/api).
 *
 * - Lista torneos por formato (M-D, M-C… y CUSTOM, cuya regulación se deduce del nombre).
 * - Filtra por tamaño (minJugadores) y fecha (desde), y descarta los ya procesados (state.json).
 * - Para cada torneo nuevo pide /details y /standings y genera el top 5 con su decklist completa.
 * - Es incremental ("agregar"): cada ejecución solo descarga torneos nuevos, como máximo
 *   maxTorneosPorEjecucion, empezando por los más recientes.
 * - Si existe LIMITLESS_API_KEY se envía como X-Access-Key; si no, se usa el acceso público.
 */

export interface LimitlessTournament {
  id: string;
  game: string;
  format: string | null;
  name: string;
  date: string;
  players: number | null;
}

export interface LimitlessDetails {
  id: string;
  name: string;
  date: string;
  format: string | null;
  players: number | null;
  organizer?: { name?: string | null } | null;
  isOnline?: boolean | null;
  decklists?: boolean;
}

export interface LimitlessDeckPokemon {
  id: string;
  name: string;
  item?: string | null;
  ability?: string | null;
  attacks?: string[] | null;
  nature?: string | null;
  tera?: string | null;
}

export interface LimitlessStanding {
  name: string;
  player: string;
  country?: string | null;
  placing: number | null;
  decklist: LimitlessDeckPokemon[] | null;
  drop?: number | null;
}

/** Días durante los que un torneo sin resultados aún se considera "en curso" y se reintenta. */
const DIAS_EN_CURSO = 3;
/** Tamaño mínimo de un torneo para contar en el calendario de regulaciones. */
const MIN_JUGADORES_CALENDARIO = 32;

/**
 * Regulación de un torneo de Limitless. Una regulación explícita en el nombre ("[Reg M-D]") manda
 * sobre el código de formato: hay organizadores que dejan el formato anterior al cambiar de regulación.
 * Los torneos CUSTOM solo tienen el nombre.
 */
export function regulationForTournament(t: Pick<LimitlessTournament, 'format' | 'name'> & { date?: string }, config: LoadedConfig): RegulacionDef | null {
  const byName = detectRegulation(t.name, config.formats, t.date?.slice(0, 10));
  if (byName) return byName;
  if (!t.format || t.format === 'CUSTOM') return null;
  return config.formats.regulaciones.find((r) => r.limitless === t.format) ?? null;
}

/** "ninetales-alola" -> "Ninetales-Alola" (solo si no hay Pokédex disponible). */
const idToName = (id: string) => id.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('-');

export function deckToSets(deck: LimitlessDeckPokemon[], config: LoadedConfig, dex: DexLite | null): PokemonSet[] {
  return deck.map((p) => {
    const item = p.item?.trim() || null;
    // El id de Limitless sigue la convención de Showdown ("ninetales-alola", "indeedee-f");
    // el nombre visible ("Alolan Ninetales") se usa solo si el id no se reconoce.
    const known = dex?.species[toId(p.id)];
    const raw = known ? p.id : dex ? p.name : idToName(p.id);
    const n = normalizeSpecies(raw, { alias: config.alias, dex: dex ?? undefined, item });
    return {
      especie: n.display,
      especie_id: n.id,
      forma: n.forma,
      apodo: null,
      objeto: item,
      habilidad: p.ability?.trim() || null,
      teratipo: p.tera?.trim() || null,
      naturaleza: p.nature?.trim() || null,
      evs: null,
      ivs: null,
      nivel: null,
      movimientos: (p.attacks ?? []).map((m) => m.trim()).filter(Boolean).slice(0, 4),
    };
  });
}

export function standingsToCandidates(
  details: LimitlessDetails,
  standings: LimitlessStanding[],
  reg: RegulacionDef,
  fuente: LimitlessFuente,
  config: LoadedConfig,
  dex: DexLite | null,
): { candidatos: unknown[]; avisos: string[]; conResultados: boolean } {
  const avisos: string[] = [];
  const top = standings
    .filter((s) => typeof s.placing === 'number' && s.placing >= 1 && s.placing <= config.sources.maxPuesto)
    .sort((a, b) => a.placing! - b.placing!);
  const candidatos: unknown[] = [];
  for (const s of top) {
    if (!s.decklist || s.decklist.length !== 6) {
      if (s.decklist) avisos.push(`${details.name}: ${s.name} tiene ${s.decklist.length} Pokémon, se omite`);
      continue;
    }
    candidatos.push({
      fuente: fuente.grupo,
      torneo: {
        nombre: details.name,
        fecha: details.date.slice(0, 10),
        formato: reg.formato,
        regulacion: reg.id,
        url: `https://play.limitlesstcg.com/tournament/${details.id}`,
        jugadores: details.players ?? null,
        id_externo: details.id,
        organizador: details.organizer?.name ?? null,
        online: details.isOnline ?? null,
      },
      puesto: s.placing,
      etiqueta_puesto: null,
      division: 'masters',
      jugador: s.name.trim() || s.player,
      pais: normalizeCountry(s.country),
      url: `https://play.limitlesstcg.com/tournament/${details.id}/player/${encodeURIComponent(s.player)}`,
      id_externo: `${details.id}:${s.player}`,
      pokemon: deckToSets(s.decklist, config, dex),
    });
  }
  return { candidatos, avisos, conResultados: top.length > 0 };
}

const daysBetween = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

export async function runLimitless(fuente: LimitlessFuente, ctx: AdapterContext, now = new Date()): Promise<AdapterResult> {
  const { http, config, log } = ctx;
  const st = sourceState(ctx.state, fuente.id);
  const avisos: string[] = [];
  const key = ctx.env.LIMITLESS_API_KEY?.trim();
  const headers: Record<string, string> = key ? { 'X-Access-Key': key } : {};
  if (!key) avisos.push('Sin LIMITLESS_API_KEY: se usa el acceso público de la API');
  const base = fuente.baseUrl.replace(/\/+$/, '');
  const hoy = now.toISOString().slice(0, 10);

  // 1) Descubrir torneos pendientes, del más reciente al más antiguo. De paso se alimenta el
  //    calendario de regulaciones con los torneos grandes de formato explícito (ver calendar.ts).
  const formatos = [...(fuente.formatos ?? []), ...(fuente.incluirCustom ? ['CUSTOM'] : [])];
  const pendientes = new Map<string, { t: LimitlessTournament; reg: RegulacionDef; formato: string }>();
  const calendario = await loadCalendar(ctx.cacheDir);
  let revisados = 0;
  for (const formato of formatos) {
    // Si en una ejecución anterior no quedó nada pendiente de este formato, basta con revisar lo
    // publicado desde entonces (con 14 días de margen para torneos que se cierran tarde).
    const cursor = st.cursores?.[formato];
    const corte = cursor ? new Date(Date.parse(cursor) - 14 * 86_400_000).toISOString().slice(0, 10) : fuente.desde;
    for (let page = 1; page <= fuente.maxPaginas; page++) {
      const url = `${base}/tournaments?game=${encodeURIComponent(fuente.juego)}&format=${encodeURIComponent(formato)}&limit=${fuente.paginaTam}&page=${page}`;
      const list = await http.json<LimitlessTournament[]>(url, headers);
      if (!Array.isArray(list) || list.length === 0) break;
      revisados += list.length;
      for (const t of list) {
        const fecha = t.date.slice(0, 10);
        const regFormato = formato === 'CUSTOM' ? null : regulationForTournament(t, config);
        if (regFormato && (t.players ?? 0) >= MIN_JUGADORES_CALENDARIO) calendario.torneos[t.id] = [fecha, regFormato.id, t.players ?? 0];
        if (fecha < fuente.desde || (t.players ?? 0) < fuente.minJugadores || st.procesados[t.id] || pendientes.has(t.id)) continue;
        const reg = regulationForTournament(t, config);
        if (!reg) {
          // CUSTOM sin regulación reconocible: se marca para no volver a mirarlo.
          if (formato === 'CUSTOM') st.procesados[t.id] = hoy;
          continue;
        }
        pendientes.set(t.id, { t, reg, formato });
      }
      const oldest = list[list.length - 1]!.date.slice(0, 10);
      if (oldest < corte || list.length < fuente.paginaTam) break;
    }
  }
  await saveCalendar(ctx.cacheDir, calendario);

  // 2) Descargar resultados de los más recientes, hasta el límite por ejecución.
  const cola = [...pendientes.values()].sort((a, b) => b.t.date.localeCompare(a.t.date));
  const lote = cola.slice(0, fuente.maxTorneosPorEjecucion);
  if (cola.length > lote.length) avisos.push(`${cola.length - lote.length} torneo(s) quedan pendientes para la siguiente ejecución`);
  const candidatos: unknown[] = [];
  const procesados: string[] = [];
  for (const { t, reg } of lote) {
    try {
      const details = await http.json<LimitlessDetails>(`${base}/tournaments/${t.id}/details`, headers);
      const standings = await http.json<LimitlessStanding[]>(`${base}/tournaments/${t.id}/standings`, headers);
      const r = standingsToCandidates({ ...details, players: details.players ?? t.players }, standings, reg, fuente, config, ctx.dex);
      candidatos.push(...r.candidatos);
      avisos.push(...r.avisos);
      // Un torneo reciente sin clasificación final todavía está en curso: se reintenta más tarde.
      if (r.conResultados || daysBetween(t.date, now.toISOString()) > DIAS_EN_CURSO) procesados.push(t.id);
    } catch (err) {
      avisos.push(`${t.name}: ${(err as Error).message}`);
    }
  }
  // Formatos sin nada pendiente: la próxima ejecución solo mira lo publicado desde hoy.
  const hechos = new Set(procesados);
  const cursores = Object.fromEntries(
    formatos.filter((f) => ![...pendientes.values()].some((p) => p.formato === f && !hechos.has(p.t.id))).map((f) => [f, hoy]),
  );
  log.info(`${lote.length} torneo(s) nuevos de ${pendientes.size} pendientes; ${candidatos.length} equipos`);
  return { candidatos, modo: 'agregar', revisados, torneosRevisados: lote.length, avisos: avisos.slice(0, 30), procesados, cursores };
}
