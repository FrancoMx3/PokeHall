import { expandFormats, type FormatsEntrada } from '@pokehall/shared';
import { describe, expect, it } from 'vitest';
import type { Fuente } from '../src/config';
import { discover, exactRegulation, parseSheetTabs } from '../src/discovery';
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
      const r = Object.entries(rutas).find(([k]) => url.includes(k));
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
        url: `https://docs.google.com/spreadsheets/d/${HOJA}/edit?gid=555`,
      }),
    ]);
    expect(d.avisos).toHaveLength(2);
  });

  it('no repite avisos de lo ya detectado y sobrevive a una fuente caída', async () => {
    const http = fakeHttp({ '/api/games': '[{"id":"VGC","formats":{"M-E":"x"}}]' });
    const previa = { id: 'm-e', juego: 'champions', desde: '2027-03-05', limitless: 'M-E' };
    const d = await discover({ http, formats, fuentes, regulacionesPrevias: [previa], fuentesPrevias: [], hoy: '2027-03-06', log });
    expect(d.avisos).toEqual([]);
    expect(d.regulaciones).toEqual([previa]);
  });
});
