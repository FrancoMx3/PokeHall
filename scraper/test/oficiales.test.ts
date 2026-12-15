import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EquipoSchema, type DexLite } from '@pokehall/shared';
import { regulationOnDate, type Calendario } from '../src/calendar';
import { parseEventDate } from '../src/dates';
import { qualifierSuffix, speciesFromBracketed, speciesWithForm } from '../src/forms';
import { parseRobots } from '../src/robots';
import { bulbapediaSpecies, cleanWiki, parseChampionsTable, parseInfobox } from '../src/adapters/bulbapedia';
import { parseLenientJson, parseNewIndex, parseOldIndex, splitNameCountry } from '../src/adapters/pokedata';
import { loadFixtureRoutes, runPipeline } from '../src/pipeline';
import type { State } from '../src/state';

const root = resolve(__dirname, '..', '..');
const fx = join(root, 'scraper', 'fixtures', 'http');
let out: string;
let result: Awaited<ReturnType<typeof runPipeline>>;

/** Calendario observado sembrado: agosto de 2023 se jugó con la Regulación D. */
const CALENDARIO: Calendario = {
  version: 1,
  torneos: {
    a: ['2023-08-05', 'sv-d', 100],
    b: ['2023-08-12', 'sv-d', 200],
    c: ['2023-08-15', 'sv-d', 80],
    d: ['2023-08-10', 'sv-c', 20],
  },
};

async function run() {
  return runPipeline({
    rootDir: root,
    configDir: join(root, 'config'),
    sourcesFile: '../scraper/fixtures/sources-oficiales.json',
    dataDir: join(out, 'data'),
    publicDataDir: join(out, 'public', 'data'),
    spritesDir: join(out, 'public', 'sprites'),
    fixtures: await loadFixtureRoutes(fx),
    downloadSprites: false,
    env: {},
    silent: true,
    now: () => new Date('2026-12-13T12:00:00Z'),
  });
}
const readOut = async <T>(rel: string): Promise<T> => JSON.parse(await readFile(join(out, rel), 'utf8')) as T;

beforeAll(async () => {
  out = await mkdtemp(join(tmpdir(), 'pokehall-oficiales-'));
  await mkdir(join(out, 'data', 'cache'), { recursive: true });
  await writeFile(join(out, 'data', 'cache', 'calendario-regulaciones.json'), JSON.stringify(CALENDARIO));
  result = await run();
});
afterAll(async () => {
  await rm(out, { recursive: true, force: true });
});

describe('pokedata.ovh + Bulbapedia con fixtures', () => {
  it('publica equipos válidos de ambos índices de pokedata', () => {
    for (const e of result.equipos) expect(EquipoSchema.safeParse(e).success).toBe(true);
    const regional = result.equipos.filter((e) => e.torneo_id === 'fixture-regional-2027');
    // Índice nuevo: solo los jugadores del top 5 con lista abierta publicada (Ana 1.ª y Carla 3.ª).
    expect(regional.map((e) => [e.puesto, e.jugador_nombre])).toEqual(
      expect.arrayContaining([
        [1, 'Ana Campeona'],
        [3, 'Carla Tercera'],
      ]),
    );
    expect(regional).toHaveLength(2);
    const ana = regional.find((e) => e.puesto === 1)!;
    expect(ana.regulacion).toBe('m-c'); // vigencia oficial de config/formats.json
    expect(ana.pais).toBe('ES');
    expect(ana.pokemon.map((p) => p.especie)).toContain('Charizard-Mega-Y');
    expect(ana.pokemon.find((p) => p.especie_id === 'kingambit')!.movimientos).toEqual(['Kowtow Cleave', 'Sucker Punch', 'Protect', 'Swords Dance']);
    expect(result.torneos.find((t) => t.id === 'fixture-regional-2027')!.nombre).toBe('Fixture Regional 2027');
    expect(result.torneos.find((t) => t.id === 'fixture-regional-2027')!.jugadores).toBe(6);
  });

  it('deduce la regulación del Mundial 2023 con el calendario y une pokedata con Bulbapedia', () => {
    const worlds = result.equipos.filter((e) => e.torneo_id === 'pokemon-world-championships-2023');
    expect(new Set(worlds.map((e) => e.regulacion))).toEqual(new Set(['sv-d']));
    const kimura = worlds.find((e) => e.division === 'masters' && e.puesto === 1)!;
    expect(kimura.fuentes.map((f) => f.fuente).sort()).toEqual(['bulbapedia', 'pokedata']);
    // Sets completos de pokedata (prioridad "sets"), con la forma traducida desde "[Rapid Strike Style]".
    const urshifu = kimura.pokemon.find((p) => p.especie_id === 'urshifurapidstrike')!;
    expect(urshifu.objeto).toBe('Focus Sash');
    expect(urshifu.naturaleza).toBe('Jolly');
    expect(kimura.pokemon.find((p) => p.especie === 'Landorus-Therian')).toBeDefined();
    expect(worlds.find((e) => e.division === 'junior')?.jugador_nombre).toBe('Junior Campeon');
    // Sin lista (3.º) y fuera del top 5 (6.º) no se publican.
    expect(worlds.filter((e) => e.division === 'masters').map((e) => e.puesto).sort()).toEqual([1, 2]);
  });

  it('añade campeones históricos de Bulbapedia con su regulación y división', () => {
    const w09 = result.equipos.filter((e) => e.torneo_id === 'pokemon-world-championships-2009');
    expect(w09).toHaveLength(1); // la fila junior solo tiene 2 especies: se descarta
    const tsuji = w09[0]!;
    expect(tsuji.regulacion).toBe('vgc09');
    expect(tsuji.division).toBe('masters'); // "Senior (Masters Division Predecessor)"
    expect(tsuji.jugador_nombre).toBe('Kazuyuki Tsuji');
    expect(tsuji.fecha).toBe('2009-08-13');
    expect(tsuji.pokemon.map((p) => p.especie)).toEqual(
      expect.arrayContaining(['Landorus-Therian', 'Kangaskhan-Mega', 'Charizard-Mega-Y', 'Tornadus']),
    );
  });

  it('marca como procesados los eventos cerrados y no pide los futuros ni los anteriores a "desde"', async () => {
    const state = await readOut<State>('data/state.json');
    expect(Object.keys(state.fuentes.pokedata!.procesados).sort()).toEqual(['antiguo:0000089', 'nuevo:1000090']);
    const cache = await readOut<{ anios: Record<string, { fecha: string }> }>('data/cache/bulbapedia.json');
    expect(cache.anios['2023']!.fecha).toBe('2023-08-11');
  });

  it('agrupa las regulaciones por juego en el manifest', async () => {
    const manifest = await readOut<{ juegos: { id: string }[] }>('public/data/manifest.json');
    expect(manifest.juegos.map((j) => j.id).sort()).toEqual(
      ['champions', 'sv', 'swsh', 'usum', 'sm', 'oras', 'xy', 'b2w2', 'bw', 'hgss', 'pt'].sort(),
    );
  });

  it('es idempotente', async () => {
    const again = await run();
    expect(again.status.equipos_nuevos).toBe(0);
    expect(again.equipos).toHaveLength(result.equipos.length);
  });
});

describe('piezas de los adaptadores oficiales', () => {
  it('lee los índices de pokedata', () => {
    const html = '<div class="tournament vg"><div class="title">A &amp; B Pokémon VGC Special Event</div><div class="dates">May 31 - June 2, 2024</div><form><input type="hidden" name="id" value="1000007"></form></div>';
    expect(parseNewIndex(html)).toEqual([{ id: '1000007', indice: 'nuevo', nombre: 'A & B Pokémon VGC Special Event', fecha: '2024-05-31' }]);
    const old = `<button onclick="location.href='0000084/'" type="button">Pittsburgh Pokémon VGC Regional Championships 2024\n - September 8-10, 2023</button>`;
    expect(parseOldIndex(old)).toEqual([{ id: '0000084', indice: 'antiguo', nombre: 'Pittsburgh Pokémon VGC Regional Championships 2024', fecha: '2023-09-08' }]);
    expect(splitNameCountry('Joseph Ugarte [US]')).toEqual({ nombre: 'Joseph Ugarte', pais: 'US' });
  });

  it('interpreta rangos de fechas en inglés', () => {
    expect(parseEventDate('October 9-11, 2026')).toBe('2026-10-09');
    expect(parseEventDate('August 11–13, 2023')).toBe('2023-08-11');
    expect(parseEventDate('Sometime 2023')).toBeNull();
  });

  it('traduce formas escritas en prosa al nombre de Showdown', () => {
    const dex = {
      species: Object.fromEntries(
        ['basculegionf', 'landorustherian', 'rotomwash', 'taurospaldeacombat', 'ogerponhearthflame', 'floetteeternal', 'charizardmegay'].map((id) => [id, { name: id }]),
      ),
    } as unknown as DexLite;
    expect(speciesFromBracketed('Basculegion [Female]', dex)).toBe('Basculegion-F');
    expect(speciesFromBracketed('Basculegion [Male]', dex)).toBe('Basculegion');
    expect(speciesFromBracketed('Landorus [Therian Forme]', dex)).toBe('Landorus-Therian');
    expect(speciesFromBracketed('Tornadus [Incarnate Forme]', dex)).toBe('Tornadus');
    expect(speciesFromBracketed('Rotom [Wash Rotom]', dex)).toBe('Rotom-Wash');
    expect(speciesFromBracketed('Tauros [Paldean Form - Combat Breed]', dex)).toBe('Tauros-Paldea-Combat');
    expect(speciesFromBracketed('Floette [Eternal Flower]', dex)).toBe('Floette-Eternal');
    expect(speciesFromBracketed('Sinistcha [Masterpiece Form]', dex)).toBe('Sinistcha'); // forma inexistente en el dex
    expect(speciesWithForm('Ogerpon', 'Hearthflame Mask', dex)).toBe('Ogerpon-Hearthflame');
    expect(qualifierSuffix('Rapid Strike Style')).toBe('Rapid-Strike');
    expect(qualifierSuffix('Gigantamax Form')).toBe('');
    expect(bulbapediaSpecies({ nombre: 'Charizard', forma: 'MY', etiqueta: null }, dex)).toBe('Charizard-Mega-Y');
    expect(bulbapediaSpecies({ nombre: 'Kyogre', forma: 'P', etiqueta: null }, dex)).toBe('Kyogre');
  });

  it('lee la tabla y las fichas de Bulbapedia', () => {
    expect(cleanWiki("'''[[Ray Rizzo|Ray]]'''")).toBe('Ray');
    expect(cleanWiki('Ultra Series{{!}}VGC 2019 Ultra Series')).toBe('VGC 2019 Ultra Series');
    expect(parseInfobox('| date = August 18-21, 2022\n| series = [[Ranked Battles Series 12{{!}}Series 12]]')).toEqual({ fecha: '2022-08-18', serie: 'Series 12' });
    expect(parseChampionsTable('sin tabla', 2009)).toEqual([]);
  });

  it('el calendario elige la regulación con más jugadores cerca de la fecha', () => {
    expect(regulationOnDate(CALENDARIO, '2023-08-11')).toBe('sv-d');
    expect(regulationOnDate(CALENDARIO, '2021-01-01')).toBeNull();
    const reñido: Calendario = { version: 1, torneos: { a: ['2024-01-01', 'sv-f', 100], b: ['2024-01-02', 'sv-e', 100], c: ['2024-01-03', 'sv-f', 10] } };
    expect(regulationOnDate(reñido, '2024-01-02')).toBeNull();
  });

  it('robots.txt: Crawl-delay del grupo aplicable', () => {
    expect(parseRobots('User-agent: *\nCrawl-delay: 5\nDisallow: /w/index.php?title=Special', 'PokeHall/1.0').crawlDelay).toBe(5);
    expect(parseRobots('User-agent: *\nDisallow:', 'PokeHall/1.0').crawlDelay).toBeUndefined();
  });
});

describe('Bulbapedia tras el desafío de Cloudflare', () => {
  let dir: string;
  const runSin = async (sinRutas: (url: string) => boolean) => {
    const { dir: fxDir, routes } = await loadFixtureRoutes(fx);
    return runPipeline({
      rootDir: root,
      configDir: join(root, 'config'),
      sourcesFile: '../scraper/fixtures/sources-mundiales.json',
      dataDir: join(dir, 'data'),
      publicDataDir: join(dir, 'public', 'data'),
      spritesDir: join(dir, 'public', 'sprites'),
      fixtures: { dir: fxDir, routes: routes.filter((r) => !sinRutas(r.url ?? r.prefix ?? '')) },
      downloadSprites: false,
      env: {},
      silent: true,
      now: () => new Date('2026-12-13T12:00:00Z'),
    });
  };
  const fichaAnual = (url: string) => url.includes('section=0');
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'pokehall-mundiales-'));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('usa las fechas y regulaciones fijas de config sin pedir la ficha de cada año', async () => {
    const r = await runSin(fichaAnual);
    const st = r.status.fuentes.find((f) => f.fuente === 'bulbapedia')!;
    expect(st.ok).toBe(true);
    expect(st.avisos).toEqual([]);
    const w09 = r.equipos.find((e) => e.torneo_id === 'pokemon-world-championships-2009')!;
    expect([w09.fecha, w09.regulacion]).toEqual(['2009-08-15', 'vgc09']);
    const w23 = r.equipos.filter((e) => e.torneo_id === 'pokemon-world-championships-2023');
    expect(w23.length).toBeGreaterThan(0);
    expect(w23.every((e) => e.regulacion === 'sv-d' && e.fecha === '2023-08-13')).toBe(true);
  });

  it('si la tabla de campeones queda bloqueada, usa la última copia buena de la caché', async () => {
    const r = await runSin((url) => url.includes('bulbapedia'));
    const st = r.status.fuentes.find((f) => f.fuente === 'bulbapedia')!;
    expect(st.ok).toBe(true);
    expect(st.avisos.join(' ')).toMatch(/caché/);
    expect(r.equipos.some((e) => e.torneo_id === 'pokemon-world-championships-2009')).toBe(true);
  });
});

describe('JSON tolerante de pokedata', () => {
  it('entrecomilla valores sueltos como "table":Bye sin tocar true/false/null', () => {
    const raw = '{"1":{"name":"Ana","table":Bye,"drop":false,"x":null},"2":{"table":3}}';
    expect(parseLenientJson(raw)).toEqual({ '1': { name: 'Ana', table: 'Bye', drop: false, x: null }, '2': { table: 3 } });
    expect(parseLenientJson('[1,2]')).toEqual([1, 2]);
  });
});
