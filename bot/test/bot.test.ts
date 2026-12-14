import { describe, expect, it, vi } from 'vitest';
import type { EquipoRef, Manifest, TorneoDetalle } from '@pokehall/shared';
import { COMMANDS } from '../src/commands';
import { createLoader, clearMemoryCache, DataNotFound } from '../src/data';
import { autocomplete, buscar, equipo, estado, COLOR, jugador, langFromLocale, type Ctx } from '../src/handlers';
import worker, { siteFromData } from '../src/index';
import { verifyDiscordRequest } from '../src/verify';

const toHex = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString('hex');

async function keypair() {
  const kp = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const pub = toHex((await crypto.subtle.exportKey('raw', kp.publicKey)) as ArrayBuffer);
  const sign = async (msg: string) => toHex(await crypto.subtle.sign('Ed25519', kp.privateKey, new TextEncoder().encode(msg)));
  return { pub, sign };
}

const ref = (over: Partial<EquipoRef>): EquipoRef => ({
  id: 'abc', t: 'regional', tn: 'Regional', f: '2026-11-01', p: 1, r: 'm-c', j: 'Ana Campeona', jid: 'anacampeona', d: 'masters',
  e: ['Incineroar', 'Rillaboom', 'Flutter Mane', 'Urshifu-Rapid-Strike', 'Amoonguss', 'Tornadus'], ...over,
});

const DATA: Record<string, unknown> = {
  'manifest.json': {
    juegos: [
      { id: 'champions', nombre: 'Pokémon Champions', nombre_en: 'Pokémon Champions', corto: 'Champions', equipos: 3 },
      { id: 'sv', nombre: 'Pokémon Escarlata y Púrpura', nombre_en: 'Pokémon Scarlet & Violet', corto: 'Escarlata y Púrpura', equipos: 1 },
    ],
    regulaciones: [
      { id: 'm-c', nombre: 'Regulación M-C', nombre_en: 'Regulation M-C', corto: 'M-C', juego: 'champions', equipos: 3, actual: true },
      { id: 'sv-h', nombre: 'Regulación H', nombre_en: 'Regulation H', corto: 'Reg H', juego: 'sv', equipos: 1 },
    ],
  } as unknown as Manifest,
  'bot/reg/sv-h.json': [ref({ id: 'h1', r: 'sv-h', j: 'Dana Hache', jid: 'danahache', f: '2024-05-01' })],
  'bot/reg/m-c.json': [ref({ id: 'a1' }), ref({ id: 'a2', p: 2, j: 'Bruno', jid: 'bruno', f: '2026-11-02' }), ref({ id: 'a3', p: 1, j: 'Carla', jid: 'carla', f: '2026-10-01', e: ['Gholdengo'] })],
  'pokemon/incineroar.json': [ref({ id: 'a1' }), ref({ id: 'a2', p: 2, j: 'Bruno', jid: 'bruno', f: '2026-11-02' })],
  'recientes.json': { campeones: [ref({ id: 'a1' })], torneos: [] },
  'bot/especies.json': [['incineroar', 'Incineroar', 20], ['rillaboom', 'Rillaboom', 15], ['gholdengo', 'Gholdengo', 3]],
  'bot/jugadores.json': [['anacampeona', 'Ana Campeona', 1, 3, 5, 'AR'], ['leojunior', 'Leo Junior', 0, 1, 1, null]],
  'bot/torneos.json': [['regional', 'Regional', '2026-11-01', 'm-c', 512]],
  'torneo/regional.json': {
    torneo: { nombre: 'Regional' },
    equipos: [{ id: 'a1', puesto: 1, division: 'masters', jugador_nombre: 'Ana', fecha: '2026-11-01', regulacion: 'm-c', pokemon: [{ especie: 'Incineroar', objeto: 'Safety Goggles', habilidad: 'Intimidate', teratipo: 'Ghost', naturaleza: 'Careful', movimientos: ['Fake Out', 'Parting Shot'] }] }],
  } as unknown as TorneoDetalle,
  'jugador/anacampeona.json': {
    jugador: { id: 'anacampeona', nombre: 'Ana Campeona', pais: 'AR', redes: { twitter: 'https://x.com/ana' } },
    resumen: { titulos: 3, podios: 4, top5: 5 },
    equipos: [{ id: 'a1', puesto: 1, fecha: '2026-11-01', regulacion: 'm-c' }],
    pokemon_top: [{ especie: 'Incineroar', usos: 5 }],
  },
  'status.json': { fecha: new Date().toISOString(), totales: { torneos: 1, equipos: 3, jugadores: 2 }, fuentes: [{ fuente: 'vgcpastes', ok: true, errores: [] }, { fuente: 'limitless', ok: false, errores: ['HTTP 500'] }] },
};

const load = (async (path: string) => {
  if (!(path in DATA)) throw new DataNotFound(path);
  return DATA[path];
}) as Ctx['load'];
const ctx: Ctx = { load, siteUrl: 'https://pokehall.pages.dev', lang: 'es' };

describe('firma Ed25519', () => {
  it('acepta firmas válidas y rechaza manipuladas', async () => {
    const { pub, sign } = await keypair();
    const body = '{"type":1}';
    const sig = await sign('123' + body);
    expect(await verifyDiscordRequest(body, sig, '123', pub)).toBe(true);
    expect(await verifyDiscordRequest(body + ' ', sig, '123', pub)).toBe(false);
    expect(await verifyDiscordRequest(body, sig, '124', pub)).toBe(false);
    expect(await verifyDiscordRequest(body, null, '123', pub)).toBe(false);
    expect(await verifyDiscordRequest(body, 'zz', '123', pub)).toBe(false);
  });
});

describe('worker', () => {
  it('responde al PING firmado y rechaza peticiones sin firma', async () => {
    const { pub, sign } = await keypair();
    const env = { DISCORD_PUBLIC_KEY: pub, DISCORD_APPLICATION_ID: '1', DATA_BASE_URL: 'https://x/data' };
    const body = JSON.stringify({ type: 1 });
    const ok = await worker.fetch(
      new Request('https://bot', { method: 'POST', body, headers: { 'X-Signature-Ed25519': await sign('9' + body), 'X-Signature-Timestamp': '9' } }),
      env,
      { waitUntil: () => {}, passThroughOnException: () => {} } as unknown as ExecutionContext,
    );
    expect(await ok.json()).toEqual({ type: 1 });
    const bad = await worker.fetch(new Request('https://bot', { method: 'POST', body }), env, {} as ExecutionContext);
    expect(bad.status).toBe(401);
  });
  it('deriva la URL del sitio desde DATA_BASE_URL', () => {
    expect(siteFromData('https://pokehall.pages.dev/data/')).toBe('https://pokehall.pages.dev');
  });
});

describe('comandos', () => {
  it('/buscar combina pokémon, puesto y jugador con máximo 5 resultados', async () => {
    const r = await buscar(ctx, [{ name: 'pokemon', value: 'Incineroar' }, { name: 'puesto', value: 2 }]);
    expect(r.embeds[0]!.fields).toHaveLength(1);
    expect(r.embeds[0]!.fields![0]!.name).toContain('Bruno');
    expect(r.embeds[0]!.color).toBe(COLOR);
    expect(r.embeds[0]!.title).toMatch(/^PokeHall/);
    expect(r.embeds[0]!.footer!.text).toBe('PokeHall · Hall de la Fama');
    expect(JSON.stringify(r.components)).toContain('https://pokehall.pages.dev/buscar?pk=incineroar&puesto=2');
    const porJugador = await buscar(ctx, [{ name: 'jugador', value: 'carl' }]);
    expect(porJugador.embeds[0]!.fields![0]!.name).toContain('Carla');
    const nada = await buscar(ctx, [{ name: 'pokemon', value: 'Pikachu' }]);
    expect(nada.flags).toBe(64);
  });
  it('/equipo muestra el set del puesto pedido', async () => {
    const r = await equipo(ctx, [{ name: 'torneo', value: 'regional' }]);
    expect(r.embeds[0]!.fields![0]!.name).toBe('Incineroar @ Safety Goggles');
    expect(r.embeds[0]!.fields![0]!.value).toContain('Tera Ghost');
    expect((await equipo(ctx, [{ name: 'torneo', value: 'regional' }, { name: 'puesto', value: 4 }])).flags).toBe(64);
    expect((await equipo(ctx, [{ name: 'torneo', value: 'no-existe' }])).flags).toBe(64);
  });
  it('/jugador respeta la privacidad de menores', async () => {
    const ana = await jugador(ctx, [{ name: 'nombre', value: 'anacampeona' }]);
    expect(ana.embeds[0]!.fields!.some((f) => f.value.includes('https://x.com/ana'))).toBe(true);
    const leo = await jugador(ctx, [{ name: 'nombre', value: 'Leo Junior' }]);
    expect(leo.embeds[0]!.description).toContain('Masters');
    expect(leo.embeds[0]!.fields).toBeUndefined();
  });
  it('/estado informa fuentes con error', async () => {
    const r = await estado(ctx);
    expect(r.embeds[0]!.fields![1]!.value).toContain('🔴 limitless');
  });
  it('autocompletado y localización', async () => {
    const pk = await autocomplete(ctx, 'buscar', [{ name: 'pokemon', value: 'ril', focused: true }]);
    expect(pk[0]).toEqual({ name: 'Rillaboom (15)', value: 'rillaboom' });
    const tor = await autocomplete(ctx, 'equipo', [{ name: 'torneo', value: 'reg', focused: true }]);
    expect(tor[0]!.value).toBe('regional');
    expect(langFromLocale('en-US')).toBe('en');
    expect(langFromLocale('es-ES')).toBe('es');
    expect((await buscar({ ...ctx, lang: 'en' }, [])).embeds[0]!.description).toMatch(/Showing/);
  });
  it('define comandos válidos para Discord', () => {
    for (const c of COMMANDS) {
      expect(c.name).toMatch(/^[a-z]{1,32}$/);
      expect(c.description.length).toBeLessThanOrEqual(100);
    }
  });
});

describe('cargador de datos', () => {
  it('cachea en memoria y detecta 404/HTML', async () => {
    clearMemoryCache();
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith('ok.json')
        ? new Response('{"a":1}', { headers: { 'content-type': 'application/json' } })
        : new Response('<html>', { headers: { 'content-type': 'text/html' } }),
    );
    const l = createLoader('https://x/data/', fetchMock as unknown as typeof fetch);
    expect(await l('ok.json')).toEqual({ a: 1 });
    await l('ok.json');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await expect(l('falta.json')).rejects.toBeInstanceOf(DataNotFound);
  });
});

describe('juegos y regulaciones', () => {
  it('el autocompletado etiqueta cada regulación con su juego y ofrece juegos enteros en /buscar', async () => {
    const opts = (q: string) => [{ name: 'regulacion', value: q, focused: true }];
    const enBuscar = await autocomplete(ctx, 'buscar', opts('escarlata'));
    expect(enBuscar[0]).toEqual({ name: 'Pokémon Escarlata y Púrpura (todas)', value: 'juego:sv' });
    expect(enBuscar.map((c) => c.value)).toContain('sv-h');
    const enMeta = await autocomplete({ ...ctx, lang: 'en' }, 'meta', opts('reg h'));
    expect(enMeta).toEqual([{ name: 'Regulation H · Pokémon Scarlet & Violet', value: 'sv-h' }]);
  });
  it('/buscar con un juego entero junta todas sus regulaciones', async () => {
    const r = await buscar(ctx, [{ name: 'regulacion', value: 'juego:sv' }]);
    expect(r.embeds![0]!.fields!.map((f) => f.name)).toEqual([expect.stringContaining('Dana Hache')]);
    expect(r.embeds![0]!.fields![0]!.value).toContain('Reg H');
    expect(r.embeds![0]!.url).toContain('juego=sv');
  });
});
