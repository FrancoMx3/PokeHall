import { describe, expect, it, vi } from 'vitest';
import { compileAlias, type CandidatoEquipo, type DexLite } from '@pokehall/shared';
import { applySpeciesAliases, closestSpecies } from '../src/pipeline';
import { sheetCsvUrl } from '../src/config';
import { parseDateLoose } from '../src/dates';
import { isAllowed, parseRobots } from '../src/robots';
import { sendAlert } from '../src/alerts';
import { analyzeSprite } from '../src/sprite-meta';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createLogger } from '../src/log';

describe('sheetCsvUrl', () => {
  it('convierte URLs de edición a exportación CSV', () => {
    expect(sheetCsvUrl('https://docs.google.com/spreadsheets/d/ABC/edit?gid=123#gid=123')).toBe(
      'https://docs.google.com/spreadsheets/d/ABC/export?format=csv&gid=123',
    );
    expect(sheetCsvUrl('https://docs.google.com/spreadsheets/d/ABC/edit#gid=9')).toBe(
      'https://docs.google.com/spreadsheets/d/ABC/export?format=csv&gid=9',
    );
    expect(sheetCsvUrl('https://docs.google.com/spreadsheets/d/e/XYZ/pubhtml?gid=5')).toBe(
      'https://docs.google.com/spreadsheets/d/e/XYZ/pub?gid=5&output=csv',
    );
    expect(sheetCsvUrl('https://example.com/a.csv')).toBe('https://example.com/a.csv');
  });
});

describe('parseDateLoose', () => {
  it.each([
    ['12 Dec 2026', '2026-12-12'],
    ['2 Nov 2026', '2026-11-02'],
    ['Dec 5, 2026', '2026-12-05'],
    ['2026-12-01T10:00:00Z', '2026-12-01'],
    ['31/01/2026', '2026-01-31'],
    ['31/02/2026', null],
    ['ayer', null],
  ])('%s', (raw, iso) => expect(parseDateLoose(raw)).toBe(iso));
});

describe('robots.txt', () => {
  const google = parseRobots(
    'User-agent: *\nCrawl-delay: 1\nAllow: /spreadsheet\nDisallow: /\n',
    'PokeHall/1.0',
  );
  it('permite la exportación de Sheets y bloquea el resto', () => {
    expect(isAllowed(google, '/spreadsheets/d/ABC/export?format=csv&gid=1')).toBe(true);
    expect(isAllowed(google, '/document/d/ABC')).toBe(false);
  });
  it('usa el grupo específico del agente y comodines', () => {
    const r = parseRobots(
      'User-agent: pokehall\nDisallow: /privado*.json$\n\nUser-agent: *\nDisallow: /',
      'PokeHall/1.0 (+x)',
    );
    expect(isAllowed(r, '/publico')).toBe(true);
    expect(isAllowed(r, '/privado-1.json')).toBe(false);
    expect(isAllowed(parseRobots('', 'x'), '/lo-que-sea')).toBe(true);
  });
});

describe('applySpeciesAliases', () => {
  it('aplica a lo ya guardado un alias de especie añadido después («Shadow Rider Calyrex»)', () => {
    const dex = {
      species: {
        calyrexshadow: { name: 'Calyrex-Shadow', forme: 'Shadow', baseSpecies: 'Calyrex' },
        incineroar: { name: 'Incineroar' },
      },
      megaStones: {},
    } as unknown as DexLite;
    const c = {
      pokemon: [
        {
          especie: 'Shadow Rider Calyrex',
          especie_id: 'shadowridercalyrex',
          forma: null,
          objeto: null,
        },
        { especie: 'Incineroar', especie_id: 'incineroar', forma: null, objeto: null },
      ],
    } as unknown as CandidatoEquipo;
    const alias = compileAlias({ pokemon: { 'Shadow Rider Calyrex': 'Calyrex-Shadow' } });
    expect(applySpeciesAliases([c], alias, dex)).toBe(1);
    expect(c.pokemon[0]).toMatchObject({
      especie: 'Calyrex-Shadow',
      especie_id: 'calyrexshadow',
      forma: 'Shadow',
    });
  });
});

describe('closestSpecies (erratas de las fuentes)', () => {
  const dex = {
    species: Object.fromEntries(
      ['Pelipper', 'Incineroar', 'Kingambit', 'Mew', 'Mewtwo', 'Porygon2', 'Porygon-Z'].map((n) => [n.toLowerCase().replace(/[^a-z0-9]/g, ''), { name: n }]),
    ),
    megaStones: {},
  } as unknown as DexLite;

  it.each([
    ['Pellipper', 'Pelipper'],
    ['Incinaroar', 'Incineroar'],
    ['Kingambitt', 'Kingambit'],
  ])('%s -> %s', (errata, esperado) => {
    expect(closestSpecies(errata, dex)).toBe(esperado);
  });

  it('no adivina con nombres cortos, lejanos o con empate', () => {
    expect(closestSpecies('Mex', dex)).toBeNull();
    expect(closestSpecies('Garchomp', dex)).toBeNull();
    expect(closestSpecies('Porygon', dex)).toBeNull(); // a 1 de Porygon2 y de PorygonZ
  });
});

describe('alertas sin repetir', () => {
  const log = createLogger('test', true);
  const fuente = (errores: string[]) => ({ fuente: 'vgcpastes-sv-f-destacados', ok: !errores.length, omitida: false, revisados: 0, nuevos: 0, errores, avisos: [] });
  it('avisa de un error nuevo de una fuente pero no lo repite en la siguiente ejecución', async () => {
    const base = { webhook: undefined, nuevosRevisar: [], totalRevisar: 0, siteUrl: 'https://x.y', repoUrl: 'https://x.y', log };
    const err = 'No se encontró la fila de cabecera "Team ID"';
    const warn = vi.spyOn(log, 'warn');
    await sendAlert({ ...base, fuentes: [fuente([err])], fuentesPrevias: [] });
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockClear();
    await sendAlert({ ...base, fuentes: [fuente([err])], fuentesPrevias: [fuente([err])] });
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('geometría de sprites (caja visible y fotogramas)', () => {
  const sprite = (rel: string) => readFileSync(resolve(__dirname, '..', '..', 'web', 'public', 'sprites', rel));
  // Valores comprobados contra la decodificación de Chrome (canvas getImageData).
  it('detecta un GIF estático (mega nueva sin animar) y su caja exacta', () => {
    expect(analyzeSprite(sprite('ani/raichu-megay.gif'), 'x.gif')).toEqual({ ancho: 89, alto: 90, caja: [0, 9, 87, 79], fotogramas: 1 });
  });
  it('cuenta los fotogramas de un GIF animado', () => {
    const m = analyzeSprite(sprite('ani/raichu.gif'), 'x.gif')!;
    expect(m.fotogramas).toBe(29);
    expect(m.caja).toEqual([0, 0, 69, 103]);
  });
  it('lee la caja de un PNG con paleta y transparencia', () => {
    expect(analyzeSprite(sprite('gen5/raichu.png'), 'x.png')).toEqual({ ancho: 96, alto: 96, caja: [10, 16, 63, 61], fotogramas: 1 });
  });
  it('no adivina con archivos que no son imágenes', () => {
    expect(analyzeSprite(new Uint8Array([1, 2, 3]), 'x.gif')).toBeNull();
    expect(analyzeSprite(new Uint8Array([1, 2, 3]), 'x.png')).toBeNull();
  });
});
