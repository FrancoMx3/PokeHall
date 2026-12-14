import { access, writeFile, mkdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { toId, type DexData, type SpriteGeom } from '@pokehall/shared';
import { spriteId, type DexCache } from './dex';
import type { PoliteHttp } from './http';
import type { Logger } from './log';
import type { State } from './state';
import { analyzeSprite } from './sprite-meta';

const BASE = 'https://play.pokemonshowdown.com/sprites';
const DIA = 86_400_000;
/** Un sprite que no existe (p. ej. la mega recién anunciada) se vuelve a buscar cada día. */
const REINTENTO_FALTANTE = 1 * DIA;
/**
 * Un sprite provisional se comprueba cada día: GIF de un solo fotograma (Showdown aún no lo ha animado)
 * o sprite de la especie base usado en lugar del de una forma que aún no tiene el suyo.
 */
const REVISION_PROVISIONAL = 20 * 3_600_000;
/** El resto se comprueba muy de vez en cuando (Showdown retoca sprites antiguos de forma ocasional)… */
const REVISION_NORMAL = 45 * DIA;
/** …y como mucho estos por ejecución, para repartir las peticiones y no cargar a Showdown. */
const MAX_REVISIONES_NORMALES = 40;

const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

/** ¿Toca volver a comprobar un sprite descargado? */
export function needsRevision(opts: {
  provisional: boolean;
  ultimaRevision: string | undefined;
  ahora: number;
  presupuestoNormal: number;
}): 'provisional' | 'normal' | null {
  const hace = opts.ultimaRevision ? opts.ahora - Date.parse(opts.ultimaRevision) : Infinity;
  if (opts.provisional) return hace >= REVISION_PROVISIONAL ? 'provisional' : null;
  return hace >= REVISION_NORMAL && opts.presupuestoNormal > 0 ? 'normal' : null;
}

/** Huella corta del contenido: va en la URL (?v=) para que navegador, CDN y app descarguen la versión nueva. */
export function spriteVersion(bytes: Uint8Array): string {
  return createHash('sha1').update(bytes).digest('hex').slice(0, 8);
}

/**
 * Descarga SOLO los sprites de las especies que aparecen en los datos: animado (ani/*.gif) y estático
 * (gen5/*.png) como respaldo; si no hay estático de píxeles, la ilustración (dex/*.png). Si una forma no
 * tiene sprite, se conserva su marcador hasta que aparezca el propio.
 *
 * Se actualiza solo: lo provisional (GIF de un fotograma, como las megas nuevas de Champions, o el sprite
 * base en lugar de una forma) se comprueba cada día, y en cuanto Showdown publica la animación o el
 * sprite propio, se descarga y sustituye. Como la URL lleva la huella del archivo, nadie se queda con la
 * versión vieja en caché.
 */
export async function syncSprites(opts: {
  http: PoliteHttp;
  dex: DexCache | null;
  species: Iterable<string>;
  dir: string;
  state: State;
  log: Logger;
  enabled: boolean;
  ahora?: number;
}): Promise<{
  map: DexData['sprites'];
  descargados: number;
  actualizados: string[];
  faltantes: string[];
}> {
  const { http, dex, dir, state, log } = opts;
  const map: DexData['sprites'] = {};
  let descargados = 0;
  const actualizados: string[] = [];
  const faltantes: string[] = [];
  const ahora = opts.ahora ?? Date.now();
  const revisados = (state.sprites_revisados ??= {});
  let presupuesto = MAX_REVISIONES_NORMALES;

  async function download(rel: string): Promise<Uint8Array | null> {
    const bytes = await http.binary(`${BASE}/${rel}`);
    revisados[rel] = new Date(ahora).toISOString();
    if (bytes && !analyzeSprite(bytes, rel))
      throw new Error('Imagen inválida, se conserva la última válida');
    return bytes;
  }

  /** Ruta del sprite si existe (descargándolo si hace falta y está permitido). */
  async function ensure(kind: 'ani' | 'gen5' | 'dex', sid: string): Promise<string | null> {
    const rel = `${kind}/${sid}.${kind === 'ani' ? 'gif' : 'png'}`;
    if (await exists(join(dir, rel))) return rel;
    if (!opts.enabled) return null;
    const lastMiss = state.sprites_faltantes[rel];
    if (lastMiss && ahora - Date.parse(lastMiss) < REINTENTO_FALTANTE) return null;
    try {
      const bytes = await download(rel);
      if (!bytes) {
        state.sprites_faltantes[rel] = new Date(ahora).toISOString();
        return null;
      }
      await mkdir(join(dir, kind), { recursive: true });
      await writeFile(join(dir, rel), bytes);
      delete state.sprites_faltantes[rel];
      descargados++;
      return rel;
    } catch (err) {
      log.warn(`Sprite ${rel}: ${(err as Error).message}`);
      return null;
    }
  }

  /** Vuelve a descargar un sprite ya guardado y lo sustituye si Showdown lo cambió. */
  async function refresh(rel: string, provisional: boolean): Promise<void> {
    if (!opts.enabled) return;
    const motivo = needsRevision({
      provisional,
      ultimaRevision: revisados[rel],
      ahora,
      presupuestoNormal: presupuesto,
    });
    if (!motivo) return;
    if (motivo === 'normal') presupuesto--;
    try {
      const nuevo = await download(rel);
      if (!nuevo) return; // Si Showdown lo retirara, se conserva el que hay.
      const viejo = await readFile(join(dir, rel));
      if (Buffer.compare(Buffer.from(nuevo), viejo) !== 0) {
        if (
          rel.endsWith('.gif') &&
          (analyzeSprite(viejo, rel)?.fotogramas ?? 0) > 1 &&
          (analyzeSprite(nuevo, rel)?.fotogramas ?? 0) <= 1
        )
          return;
        await writeFile(join(dir, rel), nuevo);
        info.delete(rel);
        actualizados.push(rel);
      }
    } catch (err) {
      log.warn(`Sprite ${rel}: ${(err as Error).message}`);
    }
  }

  // Geometría y huella de cada archivo, una vez por archivo y ejecución.
  const info = new Map<string, { geom: SpriteGeom | null; v: string } | null>();
  async function describe(rel: string): Promise<{ geom: SpriteGeom | null; v: string } | null> {
    if (!info.has(rel)) {
      const bytes = await readFile(join(dir, rel)).catch(() => null);
      if (!bytes) info.set(rel, null);
      else {
        const m = analyzeSprite(bytes, rel);
        info.set(rel, {
          geom: m ? [m.ancho, m.alto, ...m.caja, m.fotogramas] : null,
          v: spriteVersion(bytes),
        });
      }
    }
    return info.get(rel) ?? null;
  }

  for (const name of new Set(opts.species)) {
    const sid = spriteId(name, dex);
    // Nunca representar una mega con el dibujo de otra forma.
    const propioA = await ensure('ani', sid);
    const propioS = await ensure('gen5', sid);
    const a = propioA;
    // Sin sprite de píxeles propio (Pokémon de una generación recién salida), la ilustración de Showdown
    // (dex/) llega antes y es mejor que mostrar la especie base.
    const s = propioS ?? (await ensure('dex', sid));
    if (!a && !s) faltantes.push(name);
    // Un GIF de un solo fotograma es un marcador hasta que Showdown lo anime: se comprueba cada día.
    if (propioA) await refresh(propioA, ((await describe(propioA))?.geom?.[6] ?? 2) <= 1);
    if (propioS) await refresh(propioS, false);
    const ia = a ? await describe(a) : null;
    const is = s ? await describe(s) : null;
    map[toId(name)] = {
      ...(a ? { a: ia ? `${a}?v=${ia.v}` : a } : {}),
      ...(s ? { s: is ? `${s}?v=${is.v}` : s } : {}),
      ...(ia?.geom ? { am: ia.geom } : {}),
      ...(is?.geom ? { sm: is.geom } : {}),
    };
  }
  if (descargados) log.info(`${descargados} sprites nuevos descargados`);
  if (actualizados.length)
    log.info(`Sprites actualizados por Showdown: ${actualizados.join(', ')}`);
  if (faltantes.length && opts.enabled)
    log.warn(`Sin sprite (se usará silueta): ${faltantes.slice(0, 10).join(', ')}`);
  return { map, descargados, actualizados, faltantes };
}

export const SPRITES_CREDITS = `Sprites de Pokémon Showdown (https://play.pokemonshowdown.com/sprites/),
creados por la comunidad de Smogon / Pokémon Showdown y sus artistas (ver https://www.smogon.com/forums/threads/sprite-project.3647722/ y créditos en Showdown).
Pokémon y sus nombres son marcas de Nintendo, Creatures Inc. y GAME FREAK inc.
PokeHall es un proyecto fan no oficial y sin fines de lucro; solo descarga los sprites de las especies presentes en sus datos.
`;
