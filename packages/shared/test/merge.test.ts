import { describe, expect, it } from 'vitest';
import { compileAlias, mergeCandidates, type PrioridadCampos } from '../src';
import { candidato, mon, SIX } from './helpers';

const prioridad: PrioridadCampos = {
  default: ['limitless', 'pokepaste', 'sheets'],
  sets: ['pokepaste', 'limitless', 'sheets'],
  fecha: ['limitless', 'sheets'],
};
const alias = compileAlias({});

describe('mergeCandidates', () => {
  it('fusiona el mismo equipo de dos fuentes sin perder campos', () => {
    const sheet = candidato({
      fuente: 'sheets',
      codigo_alquiler: 'ABC123',
      pokemon: SIX.map((s, i) => mon(s, i === 0 ? { objeto: 'Safety Goggles' } : {})),
    });
    const lim = candidato({
      fuente: 'limitless',
      jugador: 'ash ketchum',
      torneo: { ...sheet.torneo, fecha: '2026-10-30', jugadores: 512, url: 'https://play.limitlesstcg.com/tournament/x' },
      pokemon: SIX.map((s) => mon(s, { movimientos: ['Protect', 'Fake Out', 'Tailwind', 'Taunt'], naturaleza: 'Jolly' })),
    });
    const { equipos, torneos, revisar } = mergeCandidates({ candidatos: [sheet, lim], alias, prioridad });
    expect(revisar).toEqual([]);
    expect(equipos).toHaveLength(1);
    const e = equipos[0]!;
    expect(e.fuentes.map((f) => f.fuente)).toEqual(['limitless', 'sheets']);
    expect(e.codigo_alquiler).toBe('ABC123'); // solo lo trae la fuente secundaria
    expect(e.pokemon[0]!.objeto).toBe('Safety Goggles');
    expect(e.pokemon[0]!.movimientos).toHaveLength(4);
    expect(e.pokemon[0]!.naturaleza).toBe('Jolly');
    expect(e.fecha).toBe('2026-10-30'); // fecha: manda limitless
    expect(torneos[0]!.jugadores).toBe(512);
  });

  it('respeta la prioridad por campo cuando ambas fuentes tienen valor', () => {
    const a = candidato({ fuente: 'sheets', pokemon: SIX.map((s) => mon(s, { objeto: 'Sitrus Berry' })) });
    const b = candidato({ fuente: 'pokepaste', pokemon: SIX.map((s) => mon(s, { objeto: 'Leftovers' })) });
    const { equipos } = mergeCandidates({ candidatos: [a, b], alias, prioridad });
    expect(equipos[0]!.pokemon.every((p) => p.objeto === 'Leftovers')).toBe(true);
  });

  it('mismo jugador con equipo distinto va a revisar y no se fusiona', () => {
    const a = candidato({ fuente: 'pokepaste' });
    const b = candidato({ fuente: 'sheets', especies: [...SIX.slice(0, 5), 'Gholdengo'] });
    const { equipos, revisar } = mergeCandidates({ candidatos: [a, b], alias, prioridad });
    expect(equipos).toHaveLength(1);
    expect(equipos[0]!.fuentes[0]!.fuente).toBe('pokepaste');
    expect(revisar).toHaveLength(1);
    expect(revisar[0]!.tipo).toBe('equipo_distinto_mismo_jugador');
  });

  it('mismo equipo y puesto con otro nombre sugiere alias', () => {
    const a = candidato({ fuente: 'limitless', jugador: 'ashk' });
    const b = candidato({ fuente: 'sheets', jugador: 'Ash Ketchum' });
    const { equipos, revisar } = mergeCandidates({ candidatos: [a, b], alias, prioridad });
    expect(equipos).toHaveLength(1);
    expect(revisar[0]!.tipo).toBe('posible_alias');
  });

  it('con alias configurado se fusionan', () => {
    const conAlias = compileAlias({ jugadores: { 'Ash Ketchum': 'ashk' } });
    const a = candidato({ fuente: 'limitless', jugador: 'ashk' });
    const b = candidato({ fuente: 'sheets', jugador: 'Ash Ketchum' });
    const { equipos, revisar } = mergeCandidates({ candidatos: [a, b], alias: conAlias, prioridad });
    expect(revisar).toEqual([]);
    expect(equipos[0]!.fuentes).toHaveLength(2);
    expect(equipos[0]!.jugador_id).toBe('ashk');
  });

  it('separa divisiones aunque coincida el nombre', () => {
    const a = candidato({ division: 'masters' });
    const b = candidato({ division: 'senior', especies: [...SIX.slice(0, 5), 'Gholdengo'] });
    const { equipos, revisar } = mergeCandidates({ candidatos: [a, b], alias, prioridad });
    expect(equipos).toHaveLength(2);
    expect(revisar).toEqual([]);
  });

  it('detecta dos campeones en el mismo torneo', () => {
    const a = candidato({ jugador: 'A' });
    const b = candidato({ jugador: 'B', especies: [...SIX.slice(0, 5), 'Gholdengo'] });
    const { revisar } = mergeCandidates({ candidatos: [a, b], alias, prioridad });
    expect(revisar.map((r) => r.tipo)).toContain('puesto_duplicado');
  });

  it('Mega por piedra y Mega escrita dan el mismo equipo', () => {
    const a = candidato({ fuente: 'sheets', especies: ['Charizard-Mega-Y', ...SIX.slice(1)] });
    const b = candidato({ fuente: 'limitless', pokemon: [mon('Charizard', { objeto: 'Charizardite Y' }), ...SIX.slice(1).map((s) => mon(s))] });
    const { equipos } = mergeCandidates({ candidatos: [a, b], alias, prioridad });
    expect(equipos).toHaveLength(1);
    expect(equipos[0]!.pokemon[0]!.especie).toBe('Charizard-Mega-Y');
  });
});

describe('assignTournamentIds', () => {
  it('separa eventos genéricos por fecha y mantiene juntos los numerados', () => {
    const local = (fecha: string) => candidato({ torneo: { ...candidato().torneo, nombre: 'Local Tour', fecha } });
    const ids = (cs: ReturnType<typeof candidato>[]) => mergeCandidates({ candidatos: cs, alias, prioridad }).torneos.map((t) => t.id).sort();
    expect(ids([local('2026-10-01'), local('2026-10-02')])).toEqual(['local-tour']);
    expect(ids([local('2026-10-01'), local('2026-10-20')])).toEqual(['local-tour-2026-10-01', 'local-tour-2026-10-20']);
    const worlds = (fecha: string) => candidato({ torneo: { ...candidato().torneo, nombre: 'Worlds 2026', fecha } });
    expect(ids([worlds('2026-08-28'), worlds('2026-09-15')])).toEqual(['pokemon-world-championships-2026']);
  });
});
