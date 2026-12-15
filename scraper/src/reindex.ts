/** Regenera los índices sin tocar fuentes ni simular una actualización de datos. */
import { collectLibrary } from './library';
import { resolve, join } from 'node:path';
import { readJson } from './fsutil';
import { loadConfig } from './config';
import { publishIndices, type PublishInput } from './indices';
import { resolveCompetitiveForms } from './competitive';
import { toDexLite, type DexCache } from './dex';
import { syncSprites } from './sprites';
import { createLogger } from './log';
import { PoliteHttp } from './http';
import { EMPTY_STATE } from './state';
import { buildDexData } from './dex';
import { provisionalSpecies } from './pipeline';
import { toId } from '@pokehall/shared';
import { readFile } from 'node:fs/promises';

const root = resolve(import.meta.dirname, '../..'),
  data = join(root, 'data'),
  out = join(root, 'web/public/data');
const load = async <T>(file: string): Promise<T> => JSON.parse(await readFile(file, 'utf8')) as T;
const status = await load<PublishInput['status']>(join(data, 'status.json'));
const { formats } = await loadConfig(join(root, 'config'), undefined, {
  hoy: status.fecha.slice(0, 10),
  regulacionesDetectadas: await readJson(join(data, 'regulaciones-detectadas.json'), []),
  juegosDetectados: await readJson(join(data, 'juegos-detectados.json'), []),
});
const equipos = await load<PublishInput['equipos']>(join(data, 'db/equipos.json'));
const cache = await load<DexCache>(join(data, 'cache/showdown-dex.json'));
resolveCompetitiveForms(equipos, toDexLite(cache));
const log = createLogger();
const species = new Set(equipos.flatMap((e) => e.pokemon.map((p) => p.especie)));
const moves = new Set(equipos.flatMap((e) => e.pokemon.flatMap((p) => p.movimientos)));
const sprites = await syncSprites({
  dex: cache,
  species,
  dir: join(root, 'web/public/sprites'),
  enabled: false,
  log,
  state: structuredClone(EMPTY_STATE),
  http: new PoliteHttp({
    userAgent: 'PokeHall',
    pausaMs: 1000,
    log,
    fixtures: { dir: '', routes: [] },
  }),
});
const dex = buildDexData(
  cache,
  species,
  moves,
  sprites.map,
  provisionalSpecies(equipos, (n) => Boolean(cache.species[toId(n)])),
);
console.log(
  await publishIndices(out, {
    equipos,
    dex,
    status,
    formats,
    generado: status.fecha,
    torneos: await load(join(data, 'db/torneos.json')),
    jugadores: await load(join(data, 'db/jugadores.json')),
  }),
);

await collectLibrary(root, true);
