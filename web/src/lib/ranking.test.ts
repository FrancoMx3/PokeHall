import type { JugadorResumen } from '@pokehall/shared';
import { describe, expect, it } from 'vitest';
import { rankPlayers, type FiltroJugadores } from './ranking';

const j = (id: string, pais: string | null, por_reg: JugadorResumen['por_reg'], division: JugadorResumen['division'] = 'masters'): JugadorResumen => {
  const v = Object.values(por_reg);
  return {
    id,
    nombre: id,
    pais,
    division,
    perfil: true,
    titulos: v.reduce((s, x) => s + x[0], 0),
    podios: v.reduce((s, x) => s + x[1], 0),
    top5: v.reduce((s, x) => s + x[2], 0),
    mejor: 1,
    regulaciones: Object.keys(por_reg),
    ultimo: '2026-01-01',
    especies_top: [],
    por_reg,
  };
};

const jugadores = [
  // Muchos títulos, pero casi todos en Escarlata y Púrpura.
  j('veterano', 'ES', { 'reg-h': [6, 7, 9], 'm-b': [1, 1, 2] }),
  // Ganó en tres regulaciones distintas de Champions.
  j('versatil', 'ES', { 'm-b': [1, 1, 1], 'm-c': [1, 1, 2], 'm-d': [1, 2, 3] }),
  // Más títulos en Champions que nadie, pero todos en una sola regulación.
  j('especialista', 'ES', { 'm-d': [4, 4, 4] }),
  j('extranjero', 'IT', { 'm-b': [9, 9, 9] }),
  j('senior', 'ES', { 'm-c': [9, 9, 9] }, 'senior'),
];
const base: FiltroJugadores = { regs: [], paises: [], division: 'masters', q: '', orden: 'titulos' };

describe('ranking de jugadores', () => {
  it('pondera puestos excluyentes sin duplicar regulaciones ni leer propiedades heredadas', () => {
    const rows = rankPlayers([j('a', null, {sv:[1,2,3]}),j('b',null,{sv:[0,4,4]})],
      {...base, orden:'prestigio', regs:['sv','sv','constructor','__proto__']});
    expect(rows.map(r=>[r.j.id,r.prestigio])).toEqual([['b',12],['a',9]]);
  });
  it('por defecto ordena por títulos en todo el archivo', () => {
    expect(rankPlayers(jugadores, base).map((f) => f.j.id)).toEqual(['extranjero', 'veterano', 'especialista', 'versatil']);
  });

  it('español con más regulaciones ganadas de M-B a M-D', () => {
    const r = rankPlayers(jugadores, { ...base, paises: ['ES'], regs: ['m-b', 'm-c', 'm-d'], orden: 'regs' });
    expect(r[0]?.j.id).toBe('versatil');
    expect(r[0]?.ganadas).toEqual(['m-b', 'm-c', 'm-d']);
    // Solo cuenta lo conseguido en esas regulaciones.
    expect(r.find((f) => f.j.id === 'veterano')?.titulos).toBe(1);
  });

  it('por títulos dentro de las regulaciones elegidas', () => {
    const r = rankPlayers(jugadores, { ...base, paises: ['ES'], regs: ['m-b', 'm-c', 'm-d'] });
    expect(r.map((f) => f.j.id)).toEqual(['especialista', 'versatil', 'veterano']);
  });

  it('descarta a quien no tiene top 5 en las regulaciones elegidas y respeta la división', () => {
    expect(rankPlayers(jugadores, { ...base, regs: ['reg-h'] }).map((f) => f.j.id)).toEqual(['veterano']);
    expect(rankPlayers(jugadores, { ...base, division: '' }).map((f) => f.j.id)).toContain('senior');
    expect(rankPlayers(jugadores, base).map((f) => f.j.id)).not.toContain('senior');
  });

  it('busca por nombre sin tildes ni mayúsculas', () => {
    expect(rankPlayers(jugadores, { ...base, q: 'VERSÁTIL' }).map((f) => f.j.id)).toEqual(['versatil']);
  });
});
