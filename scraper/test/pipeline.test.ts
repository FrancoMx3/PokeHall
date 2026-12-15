import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  DATA_VERSION,
  EquipoSchema,
  StatusSchema,
  type Equipo,
  type JugadorDetalle,
  type Manifest,
  type Revision,
  type Status,
} from '@pokehall/shared';
import { loadFixtureRoutes, runPipeline } from '../src/pipeline';

const root = resolve(__dirname, '..', '..');
let out: string;
let result: Awaited<ReturnType<typeof runPipeline>>;

async function run() {
  return runPipeline({
    rootDir: root,
    configDir: join(root, 'config'),
    sourcesFile: '../scraper/fixtures/sources.json',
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

const readOut = async <T>(rel: string): Promise<T> =>
  JSON.parse(await readFile(join(out, rel), 'utf8')) as T;

beforeAll(async () => {
  out = await mkdtemp(join(tmpdir(), 'pokehall-'));
  result = await run();
});
afterAll(async () => {
  await rm(out, { recursive: true, force: true });
});

describe('pipeline completo con fixtures', () => {
  it('publica equipos válidos según el esquema', async () => {
    expect(result.equipos.length).toBe(9);
    for (const e of result.equipos) expect(EquipoSchema.safeParse(e).success).toBe(true);
    const mc = await readOut<Equipo[]>('public/data/equipos/m-c.json');
    expect(mc.length).toBe(8);
  });

  it('fusiona el equipo repetido entre VGCPastes y el Sheet genérico', () => {
    const ana = result.equipos.find(
      (e) => e.torneo_id === 'fixture-regional-2027' && e.puesto === 1 && e.division === 'masters',
    )!;
    expect(ana.fuentes.map((f) => f.fuente)).toEqual(['sheets', 'vgcpastes']);
    expect(ana.pokemon[0]!.especie).toBe('Charizard-Mega-Y');
    expect(ana.pokemon[1]!.objeto).toBe('Black Glasses'); // solo lo trae VGCPastes
    expect(ana.codigo_alquiler).toBe('RCMC010');
    expect(result.torneos.find((t) => t.id === 'fixture-regional-2027')!.jugadores).toBe(512);
  });

  it('envía el caso dudoso a revisar.json sin fusionarlo', async () => {
    const revisar = await readOut<Revision[]>('data/revisar.json');
    expect(revisar.map((r) => r.tipo)).toEqual(['equipo_distinto_mismo_jugador']);
    expect(result.equipos.filter((e) => e.jugador_id === 'brunoplata')).toHaveLength(1);
  });

  it('descarta puestos fuera del top 5, vídeos y filas incompletas', () => {
    expect(result.equipos.some((e) => e.jugador_nombre === 'Fede Sexto')).toBe(false);
    expect(result.equipos.some((e) => e.jugador_nombre === 'Gabi Video')).toBe(false);
    expect(result.equipos.some((e) => e.jugador_nombre === 'Sin Especies')).toBe(false);
  });

  it('agrupa regulaciones actuales e históricas por juego y descarta formatos ajenos al VGC', async () => {
    const clasico = result.equipos.find((e) => e.jugador_nombre === 'Iris Clasica')!;
    expect(clasico.regulacion).toBe('vgc18');
    expect(clasico.pokemon[0]!.especie).toBe('Charizard-Mega-Y');
    expect(result.equipos.some((e) => e.torneo_id.startsWith('smogon'))).toBe(false);
    const manifest = await readOut<Manifest>('public/data/manifest.json');
    expect(manifest.version).toBe(DATA_VERSION);
    expect(manifest.juegos.filter((j) => j.equipos > 0).map((j) => j.id)).toEqual([
      'champions',
      'usum',
    ]);
    expect(manifest.regulaciones.find((r) => r.id === 'sv-j')?.equipos).toBe(0);
    expect(await readOut('public/data/meta/sv-j.json')).toMatchObject({
      equipos: 0,
      especies: [],
      uso: {},
    });
    expect(manifest.juegos[0]!.equipos).toBe(8);
    expect(manifest.regulaciones.find((r) => r.id === 'vgc18')?.juego).toBe('usum');
  });

  it('una fuente que falla no detiene a las demás y se reporta en status.json', async () => {
    const status = await readOut<Status>('public/data/status.json');
    expect(StatusSchema.safeParse(status).success).toBe(true);
    const roto = status.fuentes.find((f) => f.fuente === 'sheet-roto')!;
    expect(roto.ok).toBe(false);
    expect(roto.errores[0]).toMatch(/HTTP 500/);
    expect(status.fuentes.find((f) => f.fuente === 'vgcpastes-m-c')!.ok).toBe(true);
    expect(status.totales.equipos).toBe(9);
  });

  it('respeta la privacidad: oculto y menores', async () => {
    const alpensee = await readOut<{ equipos: Equipo[] }>(
      'public/data/torneo/alpensee-tour-85.json',
    );
    const oculto = alpensee.equipos.find((e) => e.puesto === 2)!;
    expect(oculto.jugador_nombre).toBe('Jugador oculto');
    expect(oculto.jugador_id).toBe('oculto');
    expect(oculto.fuentes.every((f) => !f.url && !f.id_externo)).toBe(true);
    expect(oculto).toMatchObject({
      pokepaste_url: null,
      codigo_alquiler: null,
      reporte_url: null,
      descripcion: null,
    });
    const jugadores = await readOut<{ id: string; perfil: boolean }[]>(
      'public/data/jugadores.json',
    );
    expect(jugadores.find((j) => j.id === 'oculta')).toBeUndefined();
    expect(jugadores.find((j) => j.id === 'leojunior')!.perfil).toBe(false);
    await expect(readOut('public/data/jugador/leojunior.json')).rejects.toThrow();
    const ana = await readOut<JugadorDetalle>('public/data/jugador/anacampeona.json');
    expect(ana.jugador.redes.twitter).toBe('https://x.com/anacampeona');
    expect(ana.resumen.titulos).toBe(2);
  });

  it('es idempotente: una segunda ejecución no crea equipos nuevos', async () => {
    const again = await run();
    expect(again.status.equipos_nuevos).toBe(0);
    expect(again.status.torneos_nuevos).toBe(0);
    expect(again.equipos.map((e) => e.id)).toEqual(result.equipos.map((e) => e.id));
  });
});
