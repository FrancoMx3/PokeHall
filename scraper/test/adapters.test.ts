import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EquipoSchema, type CandidatoEquipo, type Status } from '@pokehall/shared';
import { loadConfig } from '../src/config';
import { completarLista, pasteId } from '../src/adapters/pokepaste';
import { regulationForTournament } from '../src/adapters/limitless';
import { parseVgcPastes, vgcPastesCategory } from '../src/adapters/google-sheets-csv';
import { parseCsv } from '@pokehall/shared';
import { applyRegulationFromName, loadFixtureRoutes, runPipeline } from '../src/pipeline';
import type { State } from '../src/state';

const root = resolve(__dirname, '..', '..');
let out: string;
let result: Awaited<ReturnType<typeof runPipeline>>;

async function run() {
  return runPipeline({
    rootDir: root,
    configDir: join(root, 'config'),
    sourcesFile: '../scraper/fixtures/sources-completo.json',
    dataDir: join(out, 'data'),
    publicDataDir: join(out, 'public', 'data'),
    spritesDir: join(out, 'public', 'sprites'),
    fixtures: await loadFixtureRoutes(join(root, 'scraper', 'fixtures', 'http')),
    downloadSprites: false,
    env: {},
    silent: true,
    now: () => new Date('2026-12-13T12:00:00Z'),
  });
}
const readOut = async <T>(rel: string): Promise<T> => JSON.parse(await readFile(join(out, rel), 'utf8')) as T;

beforeAll(async () => {
  out = await mkdtemp(join(tmpdir(), 'pokehall-adapters-'));
  result = await run();
});
afterAll(async () => {
  await rm(out, { recursive: true, force: true });
});

describe('Limitless + PokéPaste con fixtures', () => {
  it('fusiona el mismo equipo de VGCPastes, Limitless y PokéPaste en un solo registro', () => {
    const ana = result.equipos.find((e) => e.jugador_id === 'anacampeona' && e.puesto === 1 && e.division === 'masters')!;
    expect(EquipoSchema.safeParse(ana).success).toBe(true);
    expect(ana.fuentes.map((f) => f.fuente).sort()).toEqual(['limitless', 'pokepaste', 'vgcpastes']);
    expect(ana.torneo_id).toBe('fixture-regional-2027');
    // Sets del paste (prioridad "sets"): EVs de Champions y movimientos.
    const zard = ana.pokemon.find((p) => p.especie_id === 'charizard')!;
    expect(zard.especie).toBe('Charizard-Mega-Y');
    expect(zard.evs).toEqual({ hp: 2, spa: 32, spe: 32 });
    expect(zard.movimientos).toEqual(['Heat Wave', 'Solar Beam', 'Weather Ball', 'Protect']);
    expect(ana.pais).toBe('ES');
    expect(result.torneos.find((t) => t.id === 'fixture-regional-2027')!.jugadores).toBe(512);
  });

  it('completa con Limitless los sets del equipo que solo trae especies y objetos', () => {
    const bruno = result.equipos.find((e) => e.jugador_id === 'brunoplata')!;
    expect(bruno.fuentes.map((f) => f.fuente).sort()).toEqual(['limitless', 'vgcpastes']);
    expect(bruno.pokemon.find((p) => p.especie_id === 'incineroar')!.movimientos).toContain('Parting Shot');
    expect(bruno.pokemon.find((p) => p.especie_id === 'urshifurapidstrike')!.especie).toBe('Urshifu-Rapid-Strike');
  });

  it('detecta la regulación de torneos CUSTOM por su nombre y descarta lo que no aplica', async () => {
    const zoe = result.equipos.find((e) => e.jugador_id === 'zoecustom')!;
    expect(zoe.regulacion).toBe('m-c');
    expect(result.equipos.some((e) => e.jugador_id === 'octavo' || e.jugador_id === 'drop' || e.jugador_id === 'sinlista')).toBe(false);
    const state = await readOut<State>('data/state.json');
    const procesados = Object.keys(state.fuentes.limitless!.procesados).sort();
    // lt002 es pequeño (no se mira), lt004 no tiene regulación, lt005 sigue en curso (se reintenta).
    expect(procesados).toEqual(['lt001', 'lt003', 'lt004']);
  });

  it('informa del acceso público sin clave y es idempotente', async () => {
    const status = await readOut<Status>('public/data/status.json');
    const lim = status.fuentes.find((f) => f.fuente === 'limitless')!;
    expect(lim.ok).toBe(true);
    expect(lim.avisos.join(' ')).toMatch(/acceso público/);
    const again = await run();
    expect(again.equipos).toEqual(result.equipos);
  });
});

describe('utilidades de adaptadores', () => {
  it('solo completa el set cuando el paste confirma los seis integrantes y sus objetos', async () => {
    const config = await loadConfig(join(root, 'config'));
    const pokemon = ['Tatsugiri-Mega', 'Gyarados', 'Incineroar', 'Pikachu', 'Garchomp', 'Clefable'];
    const row = {
      origen: 'vgcpastes' as const, clase: 'equipo' as const, reg: 'm-d', pokemon,
      url: 'https://docs.google.com/', titulo: 'Liga', autor: 'Ana', codigo: null, puesto: null,
      datos: pokemon.map((_, i) => ({ item: i === 0 ? 'Tatsugirinite' : '' })),
    };
    const texto = [...pokemon.slice(1), 'Tatsugiri-Curly-Mega @ Tatsugirinite']
      .map(n => `${n}\n- Protect`).join('\n\n');
    const ctx = { config, dex: null };
    const publicado = completarLista(row, texto, ctx);
    expect(publicado.pokemon[0]).toBe('Tatsugiri-Curly-Mega');
    expect(publicado.datos?.[0]).toMatchObject({ item: 'Tatsugirinite', moves: 'Protect' });
    expect(completarLista(row, texto.replace('Pikachu', 'Raichu'), ctx)).toBe(row);
    expect(completarLista(row, texto.replace('Tatsugirinite', 'Leftovers'), ctx)).toBe(row);
  });
  it('extrae el id de un enlace de PokéPaste', () => {
    expect(pasteId('https://pokepast.es/1a2b3c4d5e6f7a8b')).toBe('1a2b3c4d5e6f7a8b');
    expect(pasteId('https://pokepast.es/1A2B3C4D5E6F7A8B/raw')).toBe('1a2b3c4d5e6f7a8b');
    expect(pasteId('https://example.com/x')).toBeNull();
    expect(pasteId(null)).toBeNull();
  });
  it('asigna regulación por código de Limitless o por nombre', async () => {
    const config = await loadConfig(join(root, 'config'));
    expect(regulationForTournament({ format: 'SVH', name: 'x' }, config)?.id).toBe('sv-h');
    expect(regulationForTournament({ format: 'CUSTOM', name: "King's Gambit #14 | Reg M-D | Shiny" }, config)?.id).toBe('m-d');
    expect(regulationForTournament({ format: 'CUSTOM', name: 'Liga libre' }, config)).toBeNull();
    // El nombre manda sobre un código de formato desfasado (organizador que dejó M-C al pasar a M-D).
    expect(regulationForTournament({ format: 'M-C', name: 'Sheep Cup#16[Reg M-D](TWD600 to 1st)' }, config)?.id).toBe('m-d');
    expect(regulationForTournament({ format: 'M-C', name: 'Alpensee Tour #87' }, config)?.id).toBe('m-c');
  });
});

describe('regulación explícita en el nombre del torneo', () => {
  it('corrige candidatos guardados con una regulación desfasada y respeta los demás', async () => {
    const config = await loadConfig(join(root, 'config'));
    const cand = (nombre: string, regulacion: string) => ({ torneo: { nombre, regulacion, formato: 'vgc' } }) as unknown as CandidatoEquipo;
    const lista = [cand('Sheep Cup#16[Reg M-D](TWD600 to 1st)', 'm-c'), cand('Alpensee Tour #87', 'm-c'), cand('Reg International Cup', 'sv-h')];
    expect(applyRegulationFromName(lista, config.formats)).toBe(1);
    expect(lista.map((c) => c.torneo.regulacion)).toEqual(['m-d', 'm-c', 'sv-h']);
  });
});

describe('VGCPastes · pestañas de equipos destacados («Featured Teams»)', () => {
  it('lee puestos y divisiones, marca la modalidad y descarta la ladder', async () => {
    const config = await loadConfig(join(root, 'config'));
    const csv = await readFile(join(root, 'scraper', 'fixtures', 'http', 'sheet-vgcpastes-m-a-destacados.csv'), 'utf8');
    const fuente = { id: 'vgcpastes-m-a-destacados', grupo: 'vgcpastes', tipo: 'google-sheets-csv' as const, activa: true, nombre: 'x', preset: 'vgcpastes' as const, url: 'https://x.y', formato: 'vgc', regulacion: 'm-a', destacados: true };
    const r = parseVgcPastes(parseCsv(csv), fuente, config, null);
    expect(r.filas).toBe(5);
    expect((r.candidatos as CandidatoEquipo[]).map((c) => [c.jugador, c.puesto, c.division, c.torneo.nombre, c.torneo.online ?? null, c.codigo_alquiler])).toEqual([
      ['Hiroshi Onishi', 1, 'masters', 'PJCS 2026', false, '42TTHSSH9V'],
      ['Ryu', 1, 'senior', 'PJCS 2026', false, null],
      ['David Gidov', 2, 'masters', 'VR June Challenge', true, null],
    ]);
  });

  it('interpreta la columna «Category»', () => {
    expect(vgcPastesCategory('In Person Event')).toBe('presencial');
    expect(vgcPastesCategory('Special Online Tour')).toBe('online');
    expect(vgcPastesCategory('Online Tour (200+)')).toBe('online');
    expect(vgcPastesCategory('Global/Grand Challenge')).toBe('online');
    expect(vgcPastesCategory('Ladder')).toBe('ladder');
    expect(vgcPastesCategory('Local Tour')).toBeNull();
    expect(vgcPastesCategory(undefined)).toBeNull();
  });
});
