import { describe, expect, it } from 'vitest';
import {
  compileAlias,
  mergeWithAutoAlias,
  nameRank,
  nonLatinPlayerId,
  normalizePlayer,
  type CandidatoEquipo,
  type PrioridadCampos,
} from '../src';
import { candidato, mon } from './helpers';

const prioridad: PrioridadCampos = {
  default: ['limitless', 'pokedata', 'pokepaste', 'vgcpastes'],
  sets: ['pokepaste', 'pokedata', 'limitless', 'vgcpastes'],
  evento: ['pokedata', 'limitless', 'vgcpastes'],
};

const EQUIPO_A = ['Incineroar', 'Ursaluna', 'Kingambit', 'Whimsicott', 'Typhlosion-Hisui', 'Farigiraf'];
const EQUIPO_B = ['Miraidon', 'Whimsicott', 'Urshifu-Rapid-Strike', 'Ogerpon-Hearthflame', 'Farigiraf', 'Iron Hands'];

const res = (
  fuente: string,
  torneo: string,
  fecha: string,
  jugador: string,
  especies: string[],
  puesto = 1,
  id_externo: string | null = null,
): CandidatoEquipo =>
  candidato({
    fuente,
    jugador,
    puesto,
    torneo: { nombre: torneo, fecha, formato: 'vgc', regulacion: 'm-c', url: null, jugadores: null, id_externo },
    pokemon: especies.map((s) => mon(s)),
  });

const merge = (candidatos: CandidatoEquipo[], aliasRaw = {}) =>
  mergeWithAutoAlias({ candidatos, alias: compileAlias(aliasRaw), prioridad });

describe('alias de jugador automáticos', () => {
  it('une los perfiles en todo el histórico y usa el nombre más completo', () => {
    const out = merge([
      // Prueba: mismo equipo y puesto en el mismo torneo, cada fuente con un nombre.
      res('pokedata', 'Frankfurt Regional 2027', '2026-10-10', 'Yvar Vlieger', EQUIPO_A, 1, 'f'),
      res('vgcpastes', 'Frankfurt Regional', '2026-10-11', 'yvarvgc', EQUIPO_A),
      // Otro torneo donde solo aparece el usuario: debe ir al mismo perfil.
      res('limitless', 'Alpensee Tour #90', '2026-11-01', 'yvarvgc', EQUIPO_B, 2, 'a90'),
    ]);
    expect(out.aliasDetectados).toEqual([
      expect.objectContaining({ variante: 'yvarvgc', canonico: 'Yvar Vlieger' }),
    ]);
    expect(out.equipos.map((e) => [e.jugador_id, e.jugador_nombre])).toEqual([
      ['yvarvlieger', 'Yvar Vlieger'],
      ['yvarvlieger', 'Yvar Vlieger'],
    ]);
    expect(out.revisar.map((r) => r.tipo)).toEqual(['alias_automatico']);
  });

  it('respeta config/alias.json: un alias manual de un nombre a sí mismo impide la unión', () => {
    const out = merge(
      [
        res('pokedata', 'Frankfurt Regional 2027', '2026-10-10', 'Yvar Vlieger', EQUIPO_A, 1, 'f'),
        res('vgcpastes', 'Frankfurt Regional', '2026-10-11', 'yvarvgc', EQUIPO_A),
        res('limitless', 'Alpensee Tour #90', '2026-11-01', 'yvarvgc', EQUIPO_B, 2, 'a90'),
      ],
      { jugadores: { yvarvgc: 'yvarvgc' } },
    );
    expect(out.aliasDetectados).toEqual([]);
    expect(new Set(out.equipos.map((e) => e.jugador_id))).toEqual(new Set(['yvarvlieger', 'yvarvgc']));
  });

  it('no une globalmente un nombre de pila compartido («Luca»): solo ese resultado va al perfil específico', () => {
    const out = merge([
      res('limitless', "Maddo's Cup #12", '2026-10-01', 'Luca', EQUIPO_A, 1, 'm12'),
      res('vgcpastes', "Maddo's Cup #12", '2026-10-01', 'vgcluca', EQUIPO_A),
      // Hay varios «Luca X», así que «Luca» a secas es ambiguo.
      res('limitless', 'Otro torneo', '2026-10-05', 'Luca Ceribelli', EQUIPO_B, 1, 'o'),
      res('limitless', 'Tercer torneo', '2026-10-06', 'Luca Rossi', EQUIPO_B, 1, 't'),
      res('limitless', 'Cuarto torneo', '2026-10-07', 'Luca', EQUIPO_B, 1, 'c'),
    ]);
    expect(out.aliasDetectados).toEqual([]);
    const maddo = out.equipos.filter((e) => e.torneo_id.startsWith('maddo'));
    expect(maddo.map((e) => e.jugador_id)).toEqual(['vgcluca']);
    expect(out.equipos.find((e) => e.torneo_id === 'cuarto-torneo')?.jugador_id).toBe('luca');
  });
});

describe('nombres de jugador', () => {
  it('los nombres sin letras latinas tienen ids distintos y estables', () => {
    const a = normalizePlayer('智也 小.');
    const b = normalizePlayer('慧祐 古.');
    expect(a).toMatch(/^u[0-9a-f]{10}$/);
    expect(a).not.toBe(b);
    expect(normalizePlayer('智也 小.')).toBe(a);
    expect(nonLatinPlayerId('...')).toBe('');
  });

  it('prefiere el nombre completo y real para el perfil', () => {
    const orden = ['javivarela56', 'Kevin H.', 'Evan Scott & Jon-LukeVGC', 'Kevin Han'].sort(
      (x, y) => nameRank(x) - nameRank(y),
    );
    expect(orden[0]).toBe('Kevin Han');
    expect(orden.at(-1)).toBe('Evan Scott & Jon-LukeVGC');
  });

  it('un perfil se muestra con un único nombre (tildes y mayúsculas primero)', () => {
    const out = merge([
      res('limitless', 'Torneo A', '2026-10-01', 'David Rodriguez', EQUIPO_A, 1, 'a'),
      res('vgcpastes', 'Torneo B', '2026-10-20', 'David Rodríguez', EQUIPO_B, 1),
    ]);
    expect(new Set(out.equipos.map((e) => e.jugador_nombre))).toEqual(new Set(['David Rodríguez']));
  });
});
