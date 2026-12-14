import { describe, expect, it } from 'vitest';
import {
  cleanTournamentName,
  compileAlias,
  normalizePlayer,
  normalizeSpecies,
  splitDivisionFromName,
  slugify,
  toId,
  tournamentId,
  type DexLite,
} from '../src';

const alias = compileAlias({
  pokemon: { 'Lando-T': 'Landorus-Therian', 'Urshifu-R': 'Urshifu-Rapid-Strike' },
  jugadores: { 'Wolfey Glick': 'wolfe' },
  torneos: { 'NAIC 2026': 'North America International Championships 2026' },
});

const dex: DexLite = {
  species: {
    charizard: { name: 'Charizard' },
    charizardmegay: { name: 'Charizard-Mega-Y', baseSpecies: 'Charizard', forme: 'Mega-Y', requiredItem: 'Charizardite Y' },
    tatsugiri: { name: 'Tatsugiri' },
    tatsugiricurly: { name: 'Tatsugiri-Curly', baseSpecies: 'Tatsugiri', forme: 'Curly', cosmeticOf: 'Tatsugiri' },
    tatsugiricurlymega: { name: 'Tatsugiri-Curly-Mega', baseSpecies: 'Tatsugiri', forme: 'Curly-Mega', requiredItem: 'Tatsugirinite' },
    palafin: { name: 'Palafin' },
    palafinhero: { name: 'Palafin-Hero', baseSpecies: 'Palafin', forme: 'Hero', battleOnly: 'Palafin' },
    urshifurapidstrike: { name: 'Urshifu-Rapid-Strike', baseSpecies: 'Urshifu', forme: 'Rapid-Strike' },
  },
  megaStones: { charizarditey: 'Charizard-Mega-Y' },
};

describe('toId / slugify', () => {
  it('quita tildes, mayúsculas y signos', () => {
    expect(toId('Pokémon Ñandú-Rápido')).toBe('pokemonnandurapido');
    expect(toId(null)).toBe('');
    expect(slugify('Stuttgart Regional 2027!')).toBe('stuttgart-regional-2027');
  });
});

describe('normalizeSpecies', () => {
  it('aplica alias', () => {
    expect(normalizeSpecies('Lando-T', { alias }).id).toBe('landorustherian');
  });
  it('unifica Megas con su especie base para la huella', () => {
    expect(normalizeSpecies('Charizard-Mega-Y').id).toBe('charizard');
    expect(normalizeSpecies('Mega Charizard Y').display).toBe('Charizard-Mega-Y');
    expect(normalizeSpecies('Charizard-Mega-Y', { dex }).id).toBe('charizard');
  });
  it('deduce la Mega por la megapiedra cuando hay dex', () => {
    const n = normalizeSpecies('Charizard', { dex, item: 'Charizardite Y' });
    expect(n.display).toBe('Charizard-Mega-Y');
    expect(n.id).toBe('charizard');
  });
  it('unifica formas cosméticas y de combate', () => {
    expect(normalizeSpecies('Tatsugiri-Curly-Mega', { dex }).id).toBe('tatsugiri');
    expect(normalizeSpecies('Palafin-Hero', { dex }).id).toBe('palafin');
  });
  it('mantiene formas reales distintas', () => {
    expect(normalizeSpecies('Urshifu-Rapid-Strike', { dex }).id).toBe('urshifurapidstrike');
    expect(normalizeSpecies('Urshifu-R', { alias }).id).toBe('urshifurapidstrike');
  });
});

describe('normalizePlayer', () => {
  it('ignora etiquetas y usa alias', () => {
    expect(normalizePlayer('[TR] Ash Ketchum')).toBe('ashketchum');
    expect(normalizePlayer('Wolfey Glick', alias)).toBe('wolfe');
    expect(normalizePlayer('José Pérez (ES)')).toBe('joseperez');
  });
});

describe('torneos', () => {
  it('limpia la regulación y los premios del nombre', () => {
    expect(cleanTournamentName('Alpensee Tour (Reg M-C) #85')).toBe('Alpensee Tour #85');
    expect(cleanTournamentName("Maddo's Cup #14 | 100€ for the Winner | Reg M-D")).toBe("Maddo's Cup #14");
    expect(cleanTournamentName('⛩️Chadweezy95 VGC Tourny Ep 37!⛩️')).toBe('Chadweezy95 VGC Tourny Ep 37!');
  });
  it('genera ids estables y respeta alias de torneo', () => {
    expect(tournamentId('Alpensee Tour (Reg M-C) #85')).toBe(tournamentId('Alpensee Tour #85'));
    expect(tournamentId('NAIC 2026', alias)).toBe('north-america-international-championships-2026');
  });
});

describe('formas regionales escritas con gentilicio', () => {
  it.each([
    ['Paldean Tauros', 'Tauros-Paldea-Combat'],
    ['Paldean Tauros Aqua Breed', 'Tauros-Paldea-Aqua'],
    ['Paldean Tauros Blaze Breed', 'Tauros-Paldea-Blaze'],
    ['Alolan Ninetales', 'Ninetales-Alola'],
    ['Galarian Moltres', 'Moltres-Galar'],
    ['Hisuian Arcanine', 'Arcanine-Hisui'],
  ])('%s -> %s', (entrada, esperado) => {
    expect(normalizeSpecies(entrada).display).toBe(esperado);
  });
});

describe('división escrita en el nombre del torneo', () => {
  it.each([
    ['Orlando Regionals Senior', 'Orlando Regionals', 'senior'],
    ['Orlando Regionals Seniors', 'Orlando Regionals', 'senior'],
    ['Hartford Regional (Juniors)', 'Hartford Regional', 'junior'],
    ['Stuttgart Regional - Junior Division', 'Stuttgart Regional', 'junior'],
    ['Orlando Regionals', 'Orlando Regionals', null],
  ])('%s', (entrada, nombre, division) => {
    expect(splitDivisionFromName(entrada)).toEqual({ nombre, division });
  });
});
