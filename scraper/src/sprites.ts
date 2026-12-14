import { access, writeFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { toId, type DexData, type SpriteGeom } from '@pokehall/shared';
import { spriteId, type DexCache } from './dex';
import type { PoliteHttp } from './http';
import type { Logger } from './log';
import type { State } from './state';
import { analyzeSprite } from './sprite-meta';

const BASE = 'https://play.pokemonshowdown.com/sprites';
const RETRY_DAYS = 7;

const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

/**
 * Descarga SOLO los sprites de las especies que aparecen en los datos:
 * animado (ani/*.gif) y estático (gen5/*.png) como fallback. Si una forma no tiene sprite,
 * se prueba con la especie base. Los que no existen se recuerdan en state.json para no
 * reintentar en cada ejecución.
 */
export async function syncSprites(opts: {
  http: PoliteHttp;
  dex: DexCache | null;
  species: Iterable<string>;
  dir: string;
  state: State;
  log: Logger;
  enabled: boolean;
}): Promise<{ map: DexData['sprites']; descargados: number; faltantes: string[] }> {
  const { http, dex, dir, state, log } = opts;
  const map: DexData['sprites'] = {};
  let descargados = 0;
  const faltantes: string[] = [];
  const now = Date.now();

  async function ensure(kind: 'ani' | 'gen5', sid: string): Promise<string | null> {
    const ext = kind === 'ani' ? 'gif' : 'png';
    const rel = `${kind}/${sid}.${ext}`;
    const file = join(dir, rel);
    if (await exists(file)) return rel;
    if (!opts.enabled) return null;
    const missKey = rel;
    const lastMiss = state.sprites_faltantes[missKey];
    if (lastMiss && now - Date.parse(lastMiss) < RETRY_DAYS * 86400_000) return null;
    try {
      const bytes = await http.binary(`${BASE}/${rel}`);
      if (!bytes) {
        state.sprites_faltantes[missKey] = new Date().toISOString();
        return null;
      }
      await mkdir(join(dir, kind), { recursive: true });
      await writeFile(file, bytes);
      delete state.sprites_faltantes[missKey];
      descargados++;
      return rel;
    } catch (err) {
      log.warn(`Sprite ${rel}: ${(err as Error).message}`);
      return null;
    }
  }

  // Geometría de cada archivo (caja visible y fotogramas), una vez por archivo y ejecución.
  const geometrias = new Map<string, SpriteGeom | null>();
  async function geometry(rel: string): Promise<SpriteGeom | null> {
    if (!geometrias.has(rel)) {
      const m = analyzeSprite(await readFile(join(dir, rel)).catch(() => new Uint8Array()), rel);
      geometrias.set(rel, m ? [m.ancho, m.alto, ...m.caja, m.fotogramas] : null);
    }
    return geometrias.get(rel) ?? null;
  }

  for (const name of new Set(opts.species)) {
    const sid = spriteId(name, dex);
    const entry = dex?.species[toId(name)];
    const baseSid = entry?.baseSpecies ? toId(entry.baseSpecies) : sid.split('-')[0]!;
    const a = (await ensure('ani', sid)) ?? (sid !== baseSid ? await ensure('ani', baseSid) : null);
    const s = (await ensure('gen5', sid)) ?? (sid !== baseSid ? await ensure('gen5', baseSid) : null);
    if (!a && !s) faltantes.push(name);
    const am = a ? await geometry(a) : null;
    const sm = s ? await geometry(s) : null;
    map[toId(name)] = { ...(a ? { a } : {}), ...(s ? { s } : {}), ...(am ? { am } : {}), ...(sm ? { sm } : {}) };
  }
  if (descargados) log.info(`${descargados} sprites nuevos descargados`);
  if (faltantes.length && opts.enabled) log.warn(`Sin sprite (se usará silueta): ${faltantes.slice(0, 10).join(', ')}`);
  return { map, descargados, faltantes };
}

export const SPRITES_CREDITS = `Sprites de Pokémon Showdown (https://play.pokemonshowdown.com/sprites/),
creados por la comunidad de Smogon / Pokémon Showdown y sus artistas (ver https://www.smogon.com/forums/threads/sprite-project.3647722/ y créditos en Showdown).
Pokémon y sus nombres son marcas de Nintendo, Creatures Inc. y GAME FREAK inc.
PokeHall es un proyecto fan no oficial y sin fines de lucro; solo descarga los sprites de las especies presentes en sus datos.
`;
