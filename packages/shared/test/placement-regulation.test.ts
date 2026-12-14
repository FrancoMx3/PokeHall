import { describe, expect, it } from 'vitest';
import { detectRegulation, parsePlacement, regulationForDate, slugify, toId, tournamentId, type FormatsConfig } from '../src';

describe('parsePlacement', () => {
  it.each([
    ['Champion', 1],
    ['Runner Up', 2],
    ['3rd', 3],
    ['4th', 4],
    ['5th', 5],
    ['1st', 1],
    ['5º', 5],
    ['Campeón', 1],
  ])('%s -> %i', (raw, puesto) => {
    expect(parsePlacement(raw)?.puesto).toBe(puesto);
  });
  it('Top 4 se registra como 3º con etiqueta', () => {
    expect(parsePlacement('Top 4')).toEqual({ puesto: 3, etiqueta: 'Top 4', division: 'masters' });
  });
  it('detecta la división', () => {
    expect(parsePlacement('Champion (Seniors)')).toEqual({ puesto: 1, etiqueta: null, division: 'senior' });
    expect(parsePlacement('Runner Up (Juniors)')?.division).toBe('junior');
  });
  it.each(['6th', 'Top 8', 'Top 500', 'Peak 1st', '24th & 32nd', '', '-', null])('descarta %s', (raw) => {
    expect(parsePlacement(raw)).toBeNull();
  });
});

const cfg: FormatsConfig = {
  juegos: [
    { id: 'champions', nombre: 'Pokémon Champions', nombre_en: 'Pokémon Champions', corto: 'Champions', generacion: 9, orden: 0 },
    { id: 'sv', nombre: 'Pokémon Escarlata y Púrpura', nombre_en: 'Pokémon Scarlet & Violet', corto: 'Escarlata/Púrpura', generacion: 9, orden: 1 },
  ],
  regulaciones: [
    { id: 'm-c', formato: 'vgc', juego: 'champions', nombre: 'Regulación M-C', nombre_en: 'Regulation M-C', corto: 'M-C', alias: ['M-C', 'Reg M-C', 'Champions M-C', 'regmc'], limitless: 'M-C', desde: '2026-10-01', hasta: '2026-11-30' },
    { id: 'm-d', formato: 'vgc', juego: 'champions', nombre: 'Regulación M-D', nombre_en: 'Regulation M-D', corto: 'M-D', alias: ['M-D', 'Reg M-D'], limitless: 'M-D', desde: '2026-12-01' },
    { id: 'sv-d', formato: 'vgc', juego: 'sv', nombre: 'Regulación D', nombre_en: 'Regulation D', corto: 'Reg D', alias: ['Regulation D', 'Reg D'], limitless: 'VGC23', desde: '2023-04-01', hasta: '2023-09-30' },
    { id: 'sv-i', formato: 'vgc', juego: 'sv', nombre: 'Regulación I', nombre_en: 'Regulation I', corto: 'Reg I', alias: ['Regulation I', 'Reg I'], limitless: 'SVI' },
  ],
};

describe('detectRegulation', () => {
  it('por código exacto o alias', () => {
    expect(detectRegulation('M-C', cfg)?.id).toBe('m-c');
    expect(detectRegulation('SVI', cfg)?.id).toBe('sv-i');
    expect(detectRegulation('regmc', cfg)?.id).toBe('m-c');
  });
  it('dentro de un nombre de torneo', () => {
    expect(detectRegulation("Maddo's Cup #14 | 100€ | Reg M-D", cfg)?.id).toBe('m-d');
    expect(detectRegulation('VGCPastes Repository (Champions M-C)', cfg)?.id).toBe('m-c');
    expect(detectRegulation('Weekly Reg I Cup', cfg)?.id).toBe('sv-i');
    expect(detectRegulation('Torneo sin pistas', cfg)).toBeNull();
  });
  it('por fecha', () => {
    expect(regulationForDate('2026-12-10', 'vgc', cfg)?.id).toBe('m-d');
    expect(regulationForDate('2026-10-10', 'vgc', cfg)?.id).toBe('m-c');
  });
});

describe('nombres con letras decorativas o sin letras latinas', () => {
  const negrita = ' 𝗡𝗲𝗺𝗲 𝗪𝗲𝗲𝗸𝗹𝘆 𝗥𝗘𝗚 𝗗. 𝗧𝗼𝘂𝗿 🏆#𝟯𝟮';

  it('normaliza las letras «negrita» de Unicode', () => {
    expect(toId('𝗡𝗲𝗺𝗲')).toBe('neme');
    expect(slugify('ＲＥＧ Ｄ')).toBe('reg-d');
    expect(tournamentId(negrita)).toBe('neme-weekly-reg-d-tour-32');
  });

  it('un nombre sin letras latinas no coincide con ninguna regulación ni da un id vacío', () => {
    expect(detectRegulation('ポケモン大会', cfg)).toBeNull();
    expect(tournamentId('ポケモン大会')).toMatch(/^torneo-[0-9a-f]{10}$/);
  });

  it('no asigna una regulación a un torneo anterior a su existencia', () => {
    expect(detectRegulation(negrita, cfg, '2023-06-14')?.id).toBe('sv-d');
    expect(detectRegulation('Weekly Reg M-D', cfg, '2023-06-14')).toBeNull();
    // Unos días antes del inicio oficial sí se admite (torneos de prueba o fechas aproximadas).
    expect(detectRegulation('Weekly Reg M-D', cfg, '2026-11-25')?.id).toBe('m-d');
  });
});

describe('alias escritos de otras formas', () => {
  it.each([
    ['Prep Frankfurt Circuito VGC #8 REG MC', 'm-c'],
    ['VGC Trainer School; champions M/C #1', 'm-c'],
    ['Sitrus-Series|Champions-MC|$50 to First|#75', 'm-c'],
    ['Weekly (Reg. M-D)', 'm-d'],
  ])('«%s» → %s', (nombre, id) => {
    expect(detectRegulation(nombre, cfg, '2026-12-05')?.id).toBe(id);
  });

  it('un «MC» o «MD» suelto no es una regulación', () => {
    expect(detectRegulation('MC Battle Cup', cfg, '2026-12-05')).toBeNull();
    expect(detectRegulation('Torneo MD #3', cfg, '2026-12-05')).toBeNull();
  });
});
