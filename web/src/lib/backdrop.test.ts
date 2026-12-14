import { describe, expect, it } from 'vitest';
import { sceneFor, silhouettePool, silhouettesFor } from './backdrop';

describe('fondo decorativo por sección', () => {
  it('cada ficha comparte escena con su listado y lo desconocido cae en la portada', () => {
    expect(sceneFor('/').clave).toBe('inicio');
    expect(sceneFor('/jugador/abc').clave).toBe('jugadores');
    expect(sceneFor('/torneo/x').clave).toBe('torneos');
    expect(sceneFor('/meta/m-d').clave).toBe('meta');
    expect(sceneFor('/no-existe').clave).toBe('inicio');
  });

  it('secciones distintas colocan la Poké Ball en sitios distintos', () => {
    const posiciones = ['/', '/buscar', '/torneos', '/jugadores', '/meta', '/acerca'].map((p) =>
      JSON.stringify(sceneFor(p).bola),
    );
    expect(new Set(posiciones).size).toBe(posiciones.length);
  });

  it('toma los Pokémon del meta vigente y los emblemas, sin repetir', () => {
    const pool = silhouettePool({
      regulaciones: [
        { actual: true, equipos: 10, top: ['Rillaboom', 'Incineroar', 'Raichu-Mega-Y'] },
        { actual: false, equipos: 900, top: ['Kyogre'] },
      ],
      juegos: [{ emblema: 'Incineroar' }, { emblema: 'Flutter Mane' }, { emblema: null }],
    } as never);
    expect(pool).toEqual(['Rillaboom', 'Incineroar', 'Raichu-Mega-Y', 'Flutter Mane']);
  });

  it('rota las especies entre secciones y nunca repite la misma en una escena', () => {
    const pool = ['A', 'B', 'C'];
    expect(silhouettesFor('inicio', pool)).toEqual(['A', 'B']);
    expect(silhouettesFor('buscar', pool)).toEqual(['C', 'A']);
    expect(silhouettesFor('inicio', ['A'])).toEqual(['A', null]);
    expect(silhouettesFor('inicio', [])).toEqual([null, null]);
  });
});
