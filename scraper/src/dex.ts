import type { DexData, DexLite } from '@pokehall/shared';
import { toId } from '@pokehall/shared';
import { readJson, writeJson } from './fsutil';
import type { PoliteHttp } from './http';
import type { Logger } from './log';

const SHOWDOWN = 'https://play.pokemonshowdown.com/data';

interface ShowdownSpecies {
  name: string;
  num: number;
  types: string[];
  baseStats?: Record<string, number>;
  abilities?: Record<string, string>;
  baseSpecies?: string;
  forme?: string;
  battleOnly?: string | string[];
  requiredItem?: string;
  cosmeticFormes?: string[];
}
interface ShowdownMove {
  name: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
}

/** Pokédex compacta que se cachea en data/cache/showdown-dex.json (fallback si Showdown no responde). */
export interface DexCache {
  descargado: string;
  species: Record<string, Omit<ShowdownSpecies, 'cosmeticFormes'> & { cosmeticOf?: string }>;
  moves: Record<string, ShowdownMove>;
}

export async function loadDex(
  http: PoliteHttp,
  cachePath: string,
  log: Logger,
): Promise<DexCache | null> {
  try {
    const [pokedex, moves] = await Promise.all([
      http.json<Record<string, ShowdownSpecies>>(`${SHOWDOWN}/pokedex.json`),
      http.json<Record<string, ShowdownMove>>(`${SHOWDOWN}/moves.json`),
    ]);
    const species: DexCache['species'] = {};
    for (const [id, s] of Object.entries(pokedex)) {
      if (!s?.name || !Array.isArray(s.types)) continue;
      species[id] = {
        name: s.name,
        num: s.num,
        types: s.types,
        baseStats: s.baseStats,
        abilities: s.abilities,
        baseSpecies: s.baseSpecies,
        forme: s.forme,
        battleOnly: s.battleOnly,
        requiredItem: s.requiredItem,
      };
    }
    // Las formas cosméticas (Tatsugiri-Curly...) no siempre tienen entrada propia: las creamos.
    for (const s of Object.values(pokedex)) {
      for (const cosmetic of s.cosmeticFormes ?? []) {
        const id = toId(cosmetic);
        species[id] = {
          ...(species[id] ?? {
            ...species[toId(s.name)]!,
            name: cosmetic,
            forme: cosmetic.split('-').slice(1).join('-'),
          }),
          cosmeticOf: s.name,
          baseSpecies: s.name,
        };
      }
    }
    const mv: DexCache['moves'] = {};
    for (const [id, m] of Object.entries(moves))
      if (m?.name) mv[id] = { name: m.name, type: m.type, category: m.category };
    const anterior = await readJson<DexCache | null>(cachePath, null);
    if (
      !Object.keys(species).length ||
      !Object.keys(mv).length ||
      (anterior &&
        (Object.keys(species).length < 0.95 * Object.keys(anterior.species).length ||
          Object.keys(mv).length < 0.95 * Object.keys(anterior.moves).length))
    )
      throw new Error('Respuesta incompleta de Showdown');
    const cache: DexCache = { descargado: new Date().toISOString(), species, moves: mv };
    await writeJson(cachePath, cache);
    log.info(
      `Pokédex de Showdown: ${Object.keys(species).length} especies, ${Object.keys(mv).length} movimientos`,
    );
    return cache;
  } catch (err) {
    log.warn(
      `No se pudo descargar la Pokédex de Showdown (${(err as Error).message}); se usa la caché`,
    );
    const cached = await readJson<DexCache | null>(cachePath, null);
    if (!cached) log.warn('Sin caché de Pokédex: se normaliza sin datos de formas');
    return cached;
  }
}

/** Datos que necesita la normalización (formas de combate, megapiedras, formas cosméticas). */
export function toDexLite(cache: DexCache): DexLite {
  const megaStones: DexLite['megaStones'] = {};
  const species: DexLite['species'] = {};
  for (const [id, s] of Object.entries(cache.species)) {
    species[id] = {
      name: s.name,
      baseSpecies: s.baseSpecies,
      forme: s.forme,
      battleOnly: s.battleOnly,
      requiredItem: s.requiredItem,
      cosmeticOf: s.cosmeticOf,
    };
    if (s.requiredItem && /(^|-)(Mega|Primal)/.test(s.forme ?? '')) {
      const key = toId(s.requiredItem),
        prev = megaStones[key];
      megaStones[key] = prev ? [...[prev].flat(), s.name] : s.name;
    }
  }
  return { species, megaStones };
}

/** Sprite de Showdown: especie base + "-" + forma, ambas en formato id. "Charizard-Mega-Y" -> "charizard-megay". */
export function spriteId(name: string, cache: DexCache | null): string {
  const s = cache?.species[toId(name)];
  if (s?.baseSpecies && s.forme) return `${toId(s.baseSpecies)}-${toId(s.forme)}`;
  // Especies con guion en el nombre pero sin forma (Kommo-o, Ho-Oh, Porygon-Z, Chi-Yu): id plano.
  if (s) return toId(s.name);
  const [base, ...rest] = name.split('-');
  return rest.length ? `${toId(base)}-${toId(rest.join(''))}` : toId(name);
}

/** Subconjunto de la Pokédex publicado para la web: solo especies y movimientos presentes en los datos. */
export function buildDexData(
  cache: DexCache | null,
  speciesNames: Iterable<string>,
  moveNames: Iterable<string>,
  sprites: DexData['sprites'],
  /** Especies jugadas que Showdown aún no tiene (ver provisionalSpecies): id -> nombre. */
  provisionales: Map<string, string> = new Map(),
): DexData {
  const species: DexData['species'] = {};
  for (const name of speciesNames) {
    const s = cache?.species[toId(name)];
    if (s)
      species[toId(name)] = {
        n: s.name,
        t: s.types,
        num: s.num,
        ...(s.baseStats ? { bs: s.baseStats } : {}),
        ...(s.abilities ? { a: Object.values(s.abilities) } : {}),
      };
    else if (provisionales.has(toId(name))) {
      // Número de la especie base si es una forma nueva («Raichu-Mega-Z»), para ordenarla junto a ella.
      const base = cache?.species[toId(name.split('-')[0])];
      species[toId(name)] = { n: provisionales.get(toId(name))!, t: [], num: base?.num ?? 0, p: 1 };
    }
  }
  const moves: DexData['moves'] = {};
  for (const name of moveNames) {
    const m = cache?.moves[toId(name)];
    if (m) moves[toId(name)] = { n: m.name, t: m.type, c: m.category };
  }
  return { species, moves, sprites };
}
