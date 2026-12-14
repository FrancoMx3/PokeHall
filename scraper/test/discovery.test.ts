import { expandFormats, type FormatsEntrada } from '@pokehall/shared';
import { describe, expect, it } from 'vitest';
import type { Fuente } from '../src/config';
import { discover, exactRegulation, parseSheetTabs, parseTabName } from '../src/discovery';
import type { PoliteHttp } from '../src/http';
import { createLogger } from '../src/log';

const HOJA = '1axlwmzPA49rYkqXh7zHvAtSP-TKbM0ijGYBPRflLSWw';

const entrada: FormatsEntrada = {
  juegos: [
    {
      id: 'champions',
      nombre: 'Pokémon Champions',
      nombre_en: 'Pokémon Champions',
      corto: 'Champions',
      generacion: 9,
      orden: 0,
      limitlessIgualCodigo: true,
      descubrir: { limitless: '^M-[A-Z]$', pestana: '^Champions\\s+(M-[A-Z])$' },
    },
  ],
  regulaciones: [
    { id: 'm-c', juego: 'champions', desde: '2026-09-09' },
    { id: 'm-d', juego: 'champions', desde: '2026-12-02' },
  ],
};

/** HTML real de la vista de hoja (recortado): una pestaña por línea. */
const htmlview = (tabs: [string, string][]) =>
  tabs
    .map(
      ([n, gid]) =>
        `items.push({name: "${n}", pageUrl: "https:\\/\\/docs.google.com\\/spreadsheets\\/d\\/${HOJA}\\/htmlview\\/sheet?headers\\x3dtrue&gid=${gid}", gid: "${gid}"});`,
    )
    .join('\n');

const fuentes: Fuente[] = [
  {
    id: 'vgcpastes-m-d',
    grupo: 'vgcpastes',
    tipo: 'google-sheets-csv',
    activa: true,
    nombre: 'VGCPastes · Champions M-D',
    preset: 'vgcpastes',
    url: `https://docs.google.com/spreadsheets/d/${HOJA}/edit?gid=1931060032`,
    formato: 'vgc',
    regulacion: 'm-d',
  },
  {
    id: 'limitless',
    grupo: 'limitless',
    tipo: 'limitless',
    activa: true,
    nombre: 'Limitless VGC',
    baseUrl: 'https://play.limitlesstcg.com/api',
    juego: 'VGC',
    incluirCustom: true,
    minJugadores: 64,
    desde: '2022-01-01',
    maxTorneosPorEjecucion: 150,
    paginaTam: 100,
    maxPaginas: 30,
  },
];

const fakeHttp = (rutas: Record<string, string>) =>
  ({
    text: async (url: string) => {
      // Por defecto, cualquier pestaña exportada a CSV tiene la tabla de VGCPastes.
      const r = Object.entries({ '/export?format=csv': 'x,y\nTeam ID,Full Name', ...rutas }).sort((a, b) => b[0].length - a[0].length).find(([k]) => url.includes(k));
      if (!r) throw new Error(`404 ${url}`);
      return r[1];
    },
  }) as unknown as PoliteHttp;

describe('expandFormats', () => {
  it('completa una regulación escrita en una sola línea', () => {
    const f = expandFormats(entrada, '2026-12-14');
    const md = f.regulaciones.find((r) => r.id === 'm-d')!;
    expect(md).toMatchObject({ corto: 'M-D', nombre: 'Regulación M-D', nombre_en: 'Regulation M-D', limitless: 'M-D', actual: true });
    expect(md.alias).toEqual(['M-D', 'Reg M-D', 'Regulation M-D', 'Regulation Set M-D', 'Champions M-D']);
    // El fin de la anterior se deduce del inicio de la siguiente.
    expect(f.regulaciones.find((r) => r.id === 'm-c')?.hasta).toBe('2026-12-01');
    expect(f.regulaciones.map((r) => r.id)).toEqual(['m-d', 'm-c']);
  });

  it('al llegar M-E, M-D se cierra sola y M-E pasa a ser la actual cuando empieza', () => {
    const conMe: FormatsEntrada = { ...entrada, regulaciones: [...entrada.regulaciones, { id: 'm-e', juego: 'champions', desde: '2027-03-04' }] };
    const antes = expandFormats(conMe, '2027-03-01');
    expect(antes.regulaciones.find((r) => r.actual)?.id).toBe('m-d');
    const despues = expandFormats(conMe, '2027-03-10');
    expect(despues.regulaciones.find((r) => r.actual)?.id).toBe('m-e');
    expect(despues.regulaciones.find((r) => r.id === 'm-d')?.hasta).toBe('2027-03-03');
  });

  it('rechaza una regulación de un juego inexistente', () => {
    expect(() => expandFormats({ ...entrada, regulaciones: [{ id: 'x-a', juego: 'nada' }] })).toThrow(/juego "nada"/);
  });
});

describe('autodescubrimiento', () => {
  const formats = expandFormats(entrada, '2026-12-14');
  const log = createLogger('test', true);

  it('lee las pestañas de una hoja pública', () => {
    expect(parseSheetTabs(htmlview([['Hi 🐹', '1'], ['Champions M-D', '1931060032']]))).toEqual([
      { nombre: 'Hi 🐹', gid: '1' },
      { nombre: 'Champions M-D', gid: '1931060032' },
    ]);
    expect(exactRegulation('Champions M-D', formats)).toBe('m-d');
    expect(exactRegulation('Reg D Stonks', formats)).toBeNull();
  });

  it('registra M-E desde Limitless y crea la fuente de su pestaña de VGCPastes', async () => {
    const http = fakeHttp({
      '/api/games': JSON.stringify([{ id: 'VGC', formats: { 'M-E': 'Regulation Set M-E', 'M-D': 'Regulation Set M-D' } }]),
      [`/d/${HOJA}/htmlview`]: htmlview([
        ['Hi 🐹', '1'],
        ['Champions M-E', '555'],
        ['Champions M-E Featured Teams', '556'],
        ['Champions M-D', '1931060032'],
      ]),
    });
    const d = await discover({ http, formats, fuentes, regulacionesPrevias: [], fuentesPrevias: [], hoy: '2027-03-05', log });
    expect(d.regulaciones).toEqual([{ id: 'm-e', juego: 'champions', desde: '2027-03-05', detectada: '2027-03-05', limitless: 'M-E' }]);
    expect(d.fuentes).toEqual([
      expect.objectContaining({
        id: 'vgcpastes-m-e',
        regulacion: 'm-e',
        destacados: false,
        url: `https://docs.google.com/spreadsheets/d/${HOJA}/edit?gid=555`,
      }),
      expect.objectContaining({
        id: 'vgcpastes-m-e-destacados',
        regulacion: 'm-e',
        destacados: true,
        url: `https://docs.google.com/spreadsheets/d/${HOJA}/edit?gid=556`,
      }),
    ]);
    expect(d.avisos).toHaveLength(3);
    expect(d.juegos).toEqual([]);
  });

  it('no repite avisos de lo ya detectado y sobrevive a una fuente caída', async () => {
    const http = fakeHttp({ '/api/games': '[{"id":"VGC","formats":{"M-E":"x"}}]' });
    const previa = { id: 'm-e', juego: 'champions', desde: '2027-03-05', limitless: 'M-E' };
    const d = await discover({ http, formats, fuentes, regulacionesPrevias: [previa], fuentesPrevias: [], hoy: '2027-03-06', log });
    expect(d.avisos).toEqual([]);
    expect(d.regulaciones).toEqual([previa]);
  });

  it('reconoce las pestañas de equipos destacados', () => {
    expect(parseTabName('Champions M-A Featured Teams')).toEqual({ base: 'Champions M-A', destacados: true });
    expect(parseTabName('Reg F Featured Teams')).toEqual({ base: 'Reg F', destacados: true });
    expect(parseTabName('Champions M-D')).toEqual({ base: 'Champions M-D', destacados: false });
  });

  it('añade la pestaña «Featured» de una regulación ya conocida y no repite las que ya se leen', async () => {
    const http = fakeHttp({
      '/api/games': '[]',
      [`/d/${HOJA}/htmlview`]: htmlview([
        ['Champions M-D', '1931060032'],
        ['Champions M-D Featured Teams', '777'],
        ['Champions M-C Featured Teams', '778'],
        ['Reg B Stonks', '99'],
        ['Team X-Y', '98'],
      ]),
    });
    const d = await discover({ http, formats, fuentes, regulacionesPrevias: [], fuentesPrevias: [], hoy: '2026-12-14', log });
    expect(d.fuentes.map((x) => x.id)).toEqual(['vgcpastes-m-d-destacados', 'vgcpastes-m-c-destacados']);
    expect(d.regulaciones).toEqual([]);
    expect(d.juegos).toEqual([]);
    // Segunda ejecución: ya está todo cubierto.
    const otra = await discover({ http, formats, fuentes, regulacionesPrevias: [], fuentesPrevias: d.fuentes, hoy: '2026-12-15', log });
    expect(otra.avisos).toEqual([]);
  });

  it('un juego nuevo («Wind and Waves F-A») se crea solo y sus regulaciones siguientes se reconocen', async () => {
    // Día 1: Limitless anuncia F-A sin decir el juego.
    const d1 = await discover({
      http: fakeHttp({ '/api/games': JSON.stringify([{ id: 'VGC', formats: { 'F-A': 'Regulation Set F-A' } }]), [`/d/${HOJA}/htmlview`]: htmlview([]) }),
      formats, fuentes, regulacionesPrevias: [], fuentesPrevias: [], hoy: '2027-11-20', log,
    });
    expect(d1.juegos).toEqual([expect.objectContaining({ id: 'juego-f', provisional: true, orden: -1 })]);
    expect(d1.regulaciones).toEqual([expect.objectContaining({ id: 'f-a', juego: 'juego-f', limitless: 'F-A' })]);
    expect(d1.avisos[0]).toMatch(/Nuevo JUEGO/);

    // Día 2: VGCPastes abre «Wind and Waves F-A»: el juego recibe su nombre y la pestaña se lee.
    const formats2 = expandFormats({ juegos: [...entrada.juegos, ...d1.juegos], regulaciones: [...entrada.regulaciones, ...d1.regulaciones] }, '2027-11-21');
    const d2 = await discover({
      http: fakeHttp({ '/api/games': '[]', [`/d/${HOJA}/htmlview`]: htmlview([['Wind and Waves F-A', '900'], ['Wind and Waves F-A Featured Teams', '901']]) }),
      formats: formats2, fuentes, regulacionesPrevias: d1.regulaciones, juegosPrevios: d1.juegos, fuentesPrevias: [], hoy: '2027-11-21', log,
    });
    expect(d2.fuentes.map((x) => x.id)).toEqual(['vgcpastes-f-a', 'vgcpastes-f-a-destacados']);
    expect(d2.juegos).toEqual([expect.objectContaining({ id: 'juego-f', nombre: 'Pokémon Wind and Waves', corto: 'Wind and Waves' })]);
    expect(d2.avisos.filter((x) => /JUEGO/.test(x))).toEqual([]);
    expect(formats2.regulaciones.find((r) => r.actual)?.id).toBe('f-a');

    // Meses después: F-B llega por Limitless y cae en el mismo juego sin crear otro.
    const d3 = await discover({
      http: fakeHttp({ '/api/games': JSON.stringify([{ id: 'VGC', formats: { 'F-B': 'Regulation Set F-B' } }]), [`/d/${HOJA}/htmlview`]: htmlview([]) }),
      formats: formats2, fuentes, regulacionesPrevias: d1.regulaciones, juegosPrevios: d1.juegos, fuentesPrevias: [], hoy: '2028-03-01', log,
    });
    expect(d3.juegos).toHaveLength(1);
    expect(d3.regulaciones.map((r) => [r.id, r.juego])).toEqual([['f-a', 'juego-f'], ['f-b', 'juego-f']]);
  });

  it('toma el nombre del juego que publique Limitless', async () => {
    const d = await discover({
      http: fakeHttp({ '/api/games': JSON.stringify([{ id: 'VGC', formats: { 'F-A': 'Wind and Waves - Regulation F-A' } }]) }),
      formats, fuentes: fuentes.filter((f) => f.tipo === 'limitless'), regulacionesPrevias: [], fuentesPrevias: [], hoy: '2027-11-20', log,
    });
    expect(d.juegos).toEqual([expect.objectContaining({ id: 'wind-and-waves', nombre: 'Pokémon Wind and Waves', corto: 'Wind and Waves' })]);
  });

  it('no añade una pestaña rota o vacía («#REF!») hasta que tenga la tabla de equipos', async () => {
    const http = fakeHttp({
      '/api/games': '[]',
      [`/d/${HOJA}/htmlview`]: htmlview([['Champions M-C Featured Teams', '778']]),
      'export?format=csv&gid=778': '#REF!',
    });
    const d = await discover({ http, formats, fuentes, regulacionesPrevias: [], fuentesPrevias: [], hoy: '2026-12-14', log });
    expect(d.fuentes).toEqual([]);
    expect(d.avisos).toEqual([]);
  });
});
