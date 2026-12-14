import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseOfficialEvent, toId, type Equipo, type Torneo } from '@pokehall/shared';

/**
 * Invariantes sobre los datos YA publicados (data/db). Si el recolector publicara un resultado
 * repetido, `npm run check` fallaría antes de desplegar.
 */
const db = resolve(__dirname, '..', '..', 'data', 'db');
const equipos = JSON.parse(readFileSync(resolve(db, 'equipos.json'), 'utf8')) as Equipo[];
const torneos = JSON.parse(readFileSync(resolve(db, 'torneos.json'), 'utf8')) as Torneo[];
const dex = JSON.parse(readFileSync(resolve(db, '..', 'cache', 'showdown-dex.json'), 'utf8')) as {
  species: Record<string, unknown>;
};

/** Dos resultados vienen de torneos distintos si una misma fuente les da ids externos distintos. */
function probadamenteDistintos(a: Equipo, b: Equipo): boolean {
  return a.fuentes.some((fa) =>
    b.fuentes.some(
      (fb) =>
        fa.fuente === fb.fuente &&
        !!fa.id_externo &&
        !!fb.id_externo &&
        fa.id_externo !== fb.id_externo,
    ),
  );
}

describe('datos publicados', () => {
  it('ninguna persona aparece dos veces en un mismo torneo', () => {
    const vistos = new Map<string, string>();
    const repetidos: string[] = [];
    for (const e of equipos) {
      const k = `${e.torneo_id}|${e.division}|${e.jugador_id}`;
      if (vistos.has(k)) repetidos.push(`${k} (${vistos.get(k)} / ${e.id})`);
      else vistos.set(k, e.id);
    }
    expect(repetidos).toEqual([]);
  });

  it('cada torneo tiene como mucho un campeón por división', () => {
    // Dos campeones delatan dos torneos distintos fusionados o dos clasificaciones contradictorias.
    const campeones = new Map<string, string[]>();
    for (const e of equipos.filter((x) => x.puesto === 1)) {
      const k = `${e.torneo_id}|${e.division}`;
      campeones.set(k, [...(campeones.get(k) ?? []), e.jugador_nombre]);
    }
    expect([...campeones].filter(([, js]) => js.length > 1).map(([k, js]) => `${k}: ${js.join(' / ')}`)).toEqual([]);
  });

  it('el mismo equipo de la misma persona en la misma fecha se publica una sola vez', () => {
    const grupos = new Map<string, Equipo[]>();
    for (const e of equipos) {
      const k = `${e.jugador_id}|${e.huella}|${e.fecha}`;
      grupos.set(k, [...(grupos.get(k) ?? []), e]);
    }
    const repetidos: string[] = [];
    for (const [k, gs] of grupos)
      for (let i = 0; i < gs.length; i++)
        for (let j = i + 1; j < gs.length; j++)
          if (!probadamenteDistintos(gs[i]!, gs[j]!))
            repetidos.push(`${k}: ${gs[i]!.torneo_id} / ${gs[j]!.torneo_id}`);
    expect(repetidos).toEqual([]);
  });

  it('el mismo equipo de la misma persona no aparece en dos eventos oficiales del mismo fin de semana', () => {
    // Caso real: "Stuttgart Regional 2026" (pokedata, 29 nov) y "Stuttgart Regional" (VGCPastes, 30 nov).
    const nombre = new Map(torneos.map((t) => [t.id, t.nombre]));
    const oficiales = equipos.filter((e) =>
      parseOfficialEvent(nombre.get(e.torneo_id) ?? '', e.fecha),
    );
    const porJugador = new Map<string, Equipo[]>();
    for (const e of oficiales)
      porJugador.set(`${e.jugador_id}|${e.huella}`, [
        ...(porJugador.get(`${e.jugador_id}|${e.huella}`) ?? []),
        e,
      ]);
    const repetidos: string[] = [];
    for (const gs of porJugador.values())
      for (let i = 0; i < gs.length; i++)
        for (let j = i + 1; j < gs.length; j++) {
          const dias = Math.abs(Date.parse(gs[i]!.fecha) - Date.parse(gs[j]!.fecha)) / 86_400_000;
          if (dias <= 3)
            repetidos.push(`${gs[i]!.jugador_nombre}: ${gs[i]!.torneo_id} / ${gs[j]!.torneo_id}`);
        }
    expect(repetidos).toEqual([]);
  });

  it('toda especie publicada existe en la Pokédex (si no, la huella de identidad no casa entre fuentes)', () => {
    const desconocidas = new Set(
      equipos.flatMap((e) => e.pokemon.map((p) => p.especie)).filter((n) => !dex.species[toId(n)]),
    );
    expect([...desconocidas]).toEqual([]);
  });

  it('cada perfil tiene un id válido y un único nombre visible', () => {
    // Antes, los nombres en japonés o chino quedaban con id vacío y caían todos en el mismo perfil.
    expect(equipos.filter((e) => !/^[a-z0-9]+$/.test(e.jugador_id)).map((e) => e.jugador_nombre)).toEqual([]);
    const nombres = new Map<string, Set<string>>();
    for (const e of equipos) nombres.set(e.jugador_id, (nombres.get(e.jugador_id) ?? new Set()).add(e.jugador_nombre));
    expect([...nombres].filter(([, n]) => n.size > 1).map(([id, n]) => `${id}: ${[...n].join(' | ')}`)).toEqual([]);
  });

  it('ids únicos y referencias válidas', () => {
    expect(new Set(equipos.map((e) => e.id)).size).toBe(equipos.length);
    expect(new Set(torneos.map((t) => t.id)).size).toBe(torneos.length);
    const ids = new Set(torneos.map((t) => t.id));
    expect(equipos.filter((e) => !ids.has(e.torneo_id)).map((e) => e.id)).toEqual([]);
  });
});
