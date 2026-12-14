import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PoliteHttp } from '../src/http';
import type { Logger } from '../src/log';
import { needsRevision, syncSprites } from '../src/sprites';
import { EMPTY_STATE, type State } from '../src/state';

const publico = resolve(__dirname, '..', 'fixtures', 'sprites');
const log = {
  info() {},
  warn() {},
  child() {
    return log;
  },
} as unknown as Logger;
const DIA = 86_400_000;
const AHORA = Date.parse('2026-12-14T12:00:00Z');

/** Showdown falso: sirve los archivos del mapa y cuenta las peticiones. */
function showdown(archivos: Record<string, Uint8Array>) {
  const pedidas: string[] = [];
  const http = {
    async binary(url: string) {
      const rel = url.replace('https://play.pokemonshowdown.com/sprites/', '');
      pedidas.push(rel);
      return archivos[rel] ?? null;
    },
  } as unknown as PoliteHttp;
  return { http, pedidas };
}

async function carpeta(archivos: Record<string, Uint8Array>) {
  const dir = await mkdtemp(join(tmpdir(), 'sprites-'));
  for (const [rel, bytes] of Object.entries(archivos)) {
    await mkdir(join(dir, rel.split('/')[0]!), { recursive: true });
    await writeFile(join(dir, rel), bytes);
  }
  return dir;
}

const estado = (over: Partial<State> = {}): State => ({
  ...structuredClone(EMPTY_STATE),
  sprites_revisados: {},
  ...over,
});

describe('actualización automática de sprites', () => {
  it('cuando Showdown anima una mega nueva, se sustituye sola y cambia la URL', async () => {
    const quieto = await readFile(join(publico, 'ani/raichu-megay.gif')); // 1 fotograma
    const animado = await readFile(join(publico, 'ani/raichu.gif')); // 29 fotogramas (hace de «versión nueva»)
    const png = await readFile(join(publico, 'gen5/raichu.png'));
    const dir = await carpeta({ 'ani/raichu-megay.gif': quieto, 'gen5/raichu.png': png });
    const state = estado({
      sprites_revisados: { 'ani/raichu-megay.gif': new Date(AHORA - 2 * DIA).toISOString() },
      sprites_faltantes: { 'gen5/raichu-megay.png': new Date(AHORA - 2 * DIA).toISOString() },
    });

    const antes = await syncSprites({
      http: showdown({}).http,
      dex: null,
      species: ['Raichu-Mega-Y'],
      dir,
      state: estado(),
      log,
      enabled: false,
      ahora: AHORA,
    });
    expect(antes.map['raichumegay']!.am![6]).toBe(1);

    const { http, pedidas } = showdown({ 'ani/raichu-megay.gif': animado });
    const r = await syncSprites({
      http,
      dex: null,
      species: ['Raichu-Mega-Y'],
      dir,
      state,
      log,
      enabled: true,
      ahora: AHORA,
    });
    expect(pedidas).toContain('ani/raichu-megay.gif');
    expect(r.actualizados).toEqual(['ani/raichu-megay.gif']);
    expect(r.map['raichumegay']!.am![6]).toBe(29);
    // La huella de la URL cambia: ningún navegador se queda con la versión quieta en caché.
    expect(r.map['raichumegay']!.a).not.toBe(antes.map['raichumegay']!.a);
    expect(r.map['raichumegay']!.a).toMatch(/^ani\/raichu-megay\.gif\?v=[0-9a-f]{8}$/);
    // Un PNG de la forma base sería engañoso.
    expect(r.map.raichumegay?.s).toBeUndefined();
    expect(pedidas).toContain('gen5/raichu-megay.png');
  });

  it('no sustituye un GIF animado por HTML ni por un marcador estático', async () => {
    const original = await readFile(join(publico, 'ani/raichu.gif'));
    const dir = await carpeta({ 'ani/raichu.gif': original });
    for (const bytes of [
      Buffer.from('<html>Error</html>'),
      await readFile(join(publico, 'ani/raichu-megay.gif')),
    ]) {
      const result = await syncSprites({
        http: showdown({ 'ani/raichu.gif': bytes }).http,
        dex: null,
        species: ['Raichu'],
        dir,
        state: estado(),
        log,
        enabled: true,
        ahora: AHORA,
      });
      expect(result.actualizados).toEqual([]);
      expect(result.map.raichu?.am?.[6]).toBe(29);
    }
  });
  it('no vuelve a preguntar por lo provisional el mismo día ni por lo animado cada vez', async () => {
    const animado = await readFile(join(publico, 'ani/raichu.gif'));
    const quieto = await readFile(join(publico, 'ani/raichu-megay.gif'));
    const dir = await carpeta({ 'ani/raichu.gif': animado, 'ani/raichu-megay.gif': quieto });
    const hace = (h: number) => new Date(AHORA - h * 3_600_000).toISOString();
    const state = estado({
      sprites_revisados: { 'ani/raichu.gif': hace(24 * 10), 'ani/raichu-megay.gif': hace(3) },
      sprites_faltantes: {
        'gen5/raichu.png': hace(2),
        'gen5/raichu-megay.png': hace(2),
        'dex/raichu.png': hace(2),
        'dex/raichu-megay.png': hace(2),
      },
    });
    const { http, pedidas } = showdown({});
    await syncSprites({
      http,
      dex: null,
      species: ['Raichu', 'Raichu-Mega-Y'],
      dir,
      state,
      log,
      enabled: true,
      ahora: AHORA,
    });
    expect(pedidas).toEqual([]);
  });

  it('si Showdown deja de servir un sprite, se conserva el que hay', async () => {
    const animado = await readFile(join(publico, 'ani/raichu.gif'));
    const dir = await carpeta({ 'ani/raichu.gif': animado });
    const r = await syncSprites({
      http: showdown({}).http,
      dex: null,
      species: ['Raichu'],
      dir,
      state: estado(),
      log,
      enabled: true,
      ahora: AHORA,
    });
    expect(r.map['raichu']!.a).toMatch(/^ani\/raichu\.gif\?v=/);
    expect(await readFile(join(dir, 'ani/raichu.gif'))).toEqual(animado);
  });
});

describe('cuándo revisar un sprite', () => {
  it('lo provisional cada día; lo demás cada 45 días y con un tope por ejecución', () => {
    const hace = (d: number) => new Date(AHORA - d * DIA).toISOString();
    expect(
      needsRevision({
        provisional: true,
        ultimaRevision: hace(1),
        ahora: AHORA,
        presupuestoNormal: 0,
      }),
    ).toBe('provisional');
    expect(
      needsRevision({
        provisional: true,
        ultimaRevision: hace(0.5),
        ahora: AHORA,
        presupuestoNormal: 9,
      }),
    ).toBeNull();
    expect(
      needsRevision({
        provisional: false,
        ultimaRevision: hace(30),
        ahora: AHORA,
        presupuestoNormal: 9,
      }),
    ).toBeNull();
    expect(
      needsRevision({
        provisional: false,
        ultimaRevision: hace(50),
        ahora: AHORA,
        presupuestoNormal: 9,
      }),
    ).toBe('normal');
    expect(
      needsRevision({
        provisional: false,
        ultimaRevision: undefined,
        ahora: AHORA,
        presupuestoNormal: 0,
      }),
    ).toBeNull();
  });
});
