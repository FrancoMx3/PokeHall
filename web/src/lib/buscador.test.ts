import { describe, expect, it } from 'vitest';
import type { IndiceEspecie, IndiceJugador, Manifest } from '@pokehall/shared';
import { groupRegs, juegoName, regName } from './regs';
import { sugerencias } from './sugerencias';

const ESPECIES: IndiceEspecie[] = [
  ['incineroar', 'Incineroar', 120],
  ['lucario', 'Lucario', 8],
  ['ludicolo', 'Ludicolo', 30],
];
const JUGADORES: IndiceJugador[] = [
  ['lucaceribelli', 'Luca Ceribelli', 1, 3, 9, 'IT'],
  ['paulolucas', 'Paulo Lucas', 0, 0, 1, 'BR'],
  ['lucasbarros', 'Lucas Barros', 0, 1, 2, null],
  ['wolfeglick', 'Wolfe Glick', 1, 2, 12, 'US'],
];

describe('sugerencias del buscador principal', () => {
  it('sugiere jugadores mientras se escribe su nombre ("Luca" → Luca Ceribelli)', () => {
    const r = sugerencias('Luca', ESPECIES, JUGADORES);
    const jugadores = r.filter((s) => s.tipo === 'jugador').map((s) => s.nombre);
    // Primero quien empieza por lo escrito (desempate por títulos), luego quien lo tiene en otra palabra.
    expect(jugadores).toEqual(['Luca Ceribelli', 'Lucas Barros', 'Paulo Lucas']);
    expect(r.filter((s) => s.tipo === 'pokemon').map((s) => s.nombre)).toEqual(['Lucario']);
  });

  it('agrupa Pokémon antes que jugadores e ignora tildes y mayúsculas', () => {
    const r = sugerencias('LÚ', ESPECIES, JUGADORES);
    expect(r.map((s) => s.tipo)).toEqual(['pokemon', 'pokemon', 'jugador', 'jugador', 'jugador']);
    // Entre Pokémon, a igual coincidencia gana el más usado.
    expect(r.slice(0, 2).map((s) => s.nombre)).toEqual(['Ludicolo', 'Lucario']);
  });

  it('no sugiere nada con menos de dos letras', () => {
    expect(sugerencias('l', ESPECIES, JUGADORES)).toEqual([]);
  });

  it('conserva el país y si el jugador tiene perfil', () => {
    const [luca] = sugerencias('ceribelli', ESPECIES, JUGADORES);
    expect(luca).toMatchObject({ tipo: 'jugador', id: 'lucaceribelli', perfil: true, pais: 'IT', titulos: 3 });
  });
});

describe('regulaciones agrupadas por juego', () => {
  const manifest = {
    juegos: [
      { id: 'champions', nombre: 'Pokémon Champions', nombre_en: 'Pokémon Champions', corto: 'Champions' },
      { id: 'sv', nombre: 'Escarlata y Púrpura', nombre_en: 'Scarlet & Violet', corto: 'EP' },
      { id: 'xy', nombre: 'X e Y', nombre_en: 'X & Y', corto: 'XY' },
    ],
    regulaciones: [
      { id: 'm-d', juego: 'champions', equipos: 10, nombre: 'Regulación M-D', nombre_en: 'Regulation M-D' },
      { id: 'sv-i', juego: 'sv', equipos: 5, nombre: 'Regulación I', nombre_en: 'Regulation I' },
      { id: 'sv-a', juego: 'sv', equipos: 0, nombre: 'Regulación A', nombre_en: 'Regulation A' },
      { id: 'vgc14', juego: 'xy', equipos: 0, nombre: 'VGC 2014', nombre_en: 'VGC 2014' },
    ],
  } as unknown as Manifest;

  it('mantiene el orden del manifest y omite regulaciones y juegos sin equipos', () => {
    expect(groupRegs(manifest).map((g) => [g.juego.id, g.regs.map((r) => r.id)])).toEqual([
      ['champions', ['m-d']],
      ['sv', ['sv-i']],
    ]);
    expect(groupRegs(null)).toEqual([]);
  });

  it('nombra juegos y regulaciones en el idioma elegido', () => {
    expect(juegoName(manifest.juegos[1]!, 'en')).toBe('Scarlet & Violet');
    expect(regName(manifest.regulaciones[1]!, 'es')).toBe('Regulación I');
  });
});
