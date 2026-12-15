import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  type Biblioteca,
  expandir,
  type IndiceEquipos,
  sha1,
  RegistroSchema,
  LadderSchema,
  type DexData,
  type MetaStats,
  DATA_VERSION,
  detectRegulation,
  parseOfficialEvent,
  toId,
  type Equipo,
  type FormatsConfig,
  type Torneo,
} from '@pokehall/shared';

/**
 * Invariantes sobre los datos YA publicados (data/db). Si el recolector publicara un resultado
 * repetido, `npm run check` fallaría antes de desplegar.
 */
const db = resolve(__dirname, '..', '..', 'data', 'db');
const equipos = JSON.parse(readFileSync(resolve(db, 'equipos.json'), 'utf8')) as Equipo[];
const torneos = JSON.parse(readFileSync(resolve(db, 'torneos.json'), 'utf8')) as Torneo[];
/** Regulaciones con su fecha de inicio (config + detectadas), para comprobar que las fechas cuadran. */
const inicio = new Map<string, string>(
  [
    ...(
      JSON.parse(readFileSync(resolve(db, '..', '..', 'config', 'formats.json'), 'utf8')) as {
        regulaciones: { id: string; desde?: string }[];
      }
    ).regulaciones,
    ...(existsSync(resolve(db, '..', 'regulaciones-detectadas.json'))
      ? (JSON.parse(readFileSync(resolve(db, '..', 'regulaciones-detectadas.json'), 'utf8')) as {
          id: string;
          desde?: string;
        }[])
      : []),
  ].flatMap((r) => (r.desde ? [[r.id, r.desde] as [string, string]] : [])),
);
const formats = JSON.parse(
  readFileSync(resolve(db, '..', '..', 'config', 'formats.json'), 'utf8'),
) as FormatsConfig;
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

  it('ningún torneo queda partido en dos (mismo resultado en dos torneos homónimos de fechas cercanas)', () => {
    // Lo contrario de mezclar: si un mismo jugador, con el mismo equipo y puesto, aparece en dos torneos
    // del mismo nombre separados por menos de 4 días, es el mismo torneo que se ha separado por error.
    const nombreBase = (id: string) =>
      id.replace(/-(\d{4}-\d{2}-\d{2}|\d{4})(-\d+)?$/, '').replace(/-\d$/, '');
    const vistos = new Map<string, Equipo[]>();
    for (const e of equipos) {
      const huella = e.pokemon
        .map((p) => p.especie_id.split('-')[0])
        .sort()
        .join('.');
      const k = [nombreBase(e.torneo_id), e.jugador_id, e.puesto, e.division, huella].join('|');
      vistos.set(k, [...(vistos.get(k) ?? []), e]);
    }
    const partidos = [...vistos.values()].filter((v) => {
      if (new Set(v.map((e) => e.torneo_id)).size < 2) return false;
      const f = v.map((e) => Date.parse(e.fecha)).sort((x, y) => x - y);
      return f[f.length - 1]! - f[0]! <= 3 * 86_400_000;
    });
    expect(partidos.map((v) => [...new Set(v.map((e) => e.torneo_id))].join(' / '))).toEqual([]);
  });

  it('cada evento oficial único de una temporada (Mundial, Internacional, Nacionales, Global Challenge) es un solo torneo', () => {
    const unicos = new Map<string, string[]>();
    for (const t of torneos) {
      const ev = t.online === true ? null : parseOfficialEvent(t.nombre, t.fecha);
      const g = parseOfficialEvent(t.nombre, t.fecha);
      const e = ev ?? (g?.tipo === 'global' ? g : null);
      if (!e || !['worlds', 'international', 'nationals', 'global'].includes(e.tipo)) continue;
      const k = `${e.tipo}|${e.lugarId}|${e.temporada}`;
      unicos.set(k, [...(unicos.get(k) ?? []), t.id]);
    }
    expect(
      [...unicos].filter(([, ids]) => ids.length > 1).map(([k, ids]) => `${k}: ${ids.join(', ')}`),
    ).toEqual([]);
  });

  it('todos los torneos y equipos tienen identificador', () => {
    expect(torneos.filter((t) => !t.id).map((t) => t.nombre)).toEqual([]);
    expect(
      equipos.filter((e) => !e.torneo_id || !e.id).map((e) => `${e.jugador_nombre} ${e.fecha}`),
    ).toEqual([]);
  });

  it('si el nombre del torneo dice su regulación, sus equipos están en ella', () => {
    // «Prep Frankfurt REG MC» marcado como M-B en Limitless: manda el nombre (ver applyRegulationFromName).
    const malos = torneos.filter((t) => {
      const reg = detectRegulation(t.nombre, formats, t.fecha);
      return reg && reg.id !== t.regulacion;
    });
    expect(malos.map((t) => `${t.nombre} (${t.regulacion})`)).toEqual([]);
  });

  it('ningún equipo es anterior a su regulación (margen de 30 días)', () => {
    // Un «Reg D» de 2023 asignado a M-D (2026) falsearía las estadísticas mensuales del meta.
    const malos = equipos.filter((e) => {
      const desde = inicio.get(e.regulacion);
      return desde && Date.parse(e.fecha) < Date.parse(desde) - 30 * 86_400_000;
    });
    expect(malos.map((e) => `${e.regulacion} ${e.fecha} ${e.torneo_id}`)).toEqual([]);
  });

  it('ningún torneo mezcla dos eventos de una misma fuente', () => {
    // Limitless y pokedata nunca publican un evento dos veces: dos ids suyos = dos torneos distintos.
    const eventoDe = (f: Equipo['fuentes'][number]) =>
      f.fuente === 'pokedata'
        ? f.id_externo?.split(':').slice(0, 2).join(':')
        : f.fuente === 'limitless'
          ? /\/tournament\/([^/]+)/.exec(f.url ?? '')?.[1]
          : undefined;
    const eventos = new Map<string, Set<string>>();
    for (const e of equipos)
      for (const f of e.fuentes) {
        const ev = eventoDe(f);
        if (!ev) continue;
        const k = `${e.torneo_id}|${f.fuente}`;
        eventos.set(k, (eventos.get(k) ?? new Set()).add(ev));
      }
    expect(
      [...eventos].filter(([, s]) => s.size > 1).map(([k, s]) => `${k}: ${[...s].join(' / ')}`),
    ).toEqual([]);
  });

  it('ningún torneo mezcla un torneo de Limitless con un evento oficial de pokedata', () => {
    const fuentes = new Map<string, Set<string>>();
    for (const e of equipos)
      for (const f of e.fuentes)
        fuentes.set(e.torneo_id, (fuentes.get(e.torneo_id) ?? new Set()).add(f.fuente));
    expect(
      [...fuentes].filter(([, s]) => s.has('limitless') && s.has('pokedata')).map(([k]) => k),
    ).toEqual([]);
  });

  it('cada torneo tiene como mucho un campeón por división', () => {
    // Dos campeones delatan dos torneos distintos fusionados o dos clasificaciones contradictorias.
    const campeones = new Map<string, string[]>();
    for (const e of equipos.filter((x) => x.puesto === 1)) {
      const k = `${e.torneo_id}|${e.division}`;
      campeones.set(k, [...(campeones.get(k) ?? []), e.jugador_nombre]);
    }
    expect(
      [...campeones].filter(([, js]) => js.length > 1).map(([k, js]) => `${k}: ${js.join(' / ')}`),
    ).toEqual([]);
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

  it('solo permite especies nuevas identificadas con evidencia y sin tipos inventados', () => {
    const publico = leer<DexData>('dex');
    const desconocidas = new Set(
      equipos
        .flatMap((e) => e.pokemon.map((p) => toId(p.especie)))
        .filter((id) => !dex.species[id]),
    );
    for (const id of desconocidas) {
      const apariciones = equipos.filter((e) => e.pokemon.some((p) => toId(p.especie) === id));
      expect(new Set(apariciones.map((e) => e.torneo_id)).size).toBeGreaterThanOrEqual(2);
      expect(new Set(apariciones.map((e) => e.jugador_id)).size).toBeGreaterThanOrEqual(2);
      expect(publico.species[id]).toMatchObject({ p: 1, t: [] });
    }
  });

  it('cada perfil tiene un id válido y un único nombre visible', () => {
    // Antes, los nombres en japonés o chino quedaban con id vacío y caían todos en el mismo perfil.
    expect(
      equipos.filter((e) => !/^[a-z0-9]+$/.test(e.jugador_id)).map((e) => e.jugador_nombre),
    ).toEqual([]);
    const nombres = new Map<string, Set<string>>();
    for (const e of equipos)
      nombres.set(e.jugador_id, (nombres.get(e.jugador_id) ?? new Set()).add(e.jugador_nombre));
    expect(
      [...nombres].filter(([, n]) => n.size > 1).map(([id, n]) => `${id}: ${[...n].join(' | ')}`),
    ).toEqual([]);
  });

  it('ids únicos y referencias válidas', () => {
    expect(new Set(equipos.map((e) => e.id)).size).toBe(equipos.length);
    expect(new Set(torneos.map((t) => t.id)).size).toBe(torneos.length);
    const ids = new Set(torneos.map((t) => t.id));
    expect(equipos.filter((e) => !ids.has(e.torneo_id)).map((e) => e.id)).toEqual([]);
  });
});

function leer<T>(archivo: string): T {
  return JSON.parse(
    readFileSync(resolve(db, '../../web/public/data', archivo + '.json'), 'utf8'),
  ) as T;
}
it('recuenta cada forma desde los equipos publicados, sin reutilizar el agregador', () => {
  const manifest = leer<{ version: number; regulaciones: { id: string; equipos: number }[] }>(
    'manifest',
  );
  expect(manifest.version).toBe(DATA_VERSION);
  expect(manifest.regulaciones.reduce((n, r) => n + r.equipos, 0)).toBe(equipos.length);
  const pct = (a: number, b: number) => Math.round((a * 1000) / b) / 10;
  for (const { id, equipos: total } of manifest.regulaciones) {
    if (!total) continue;
    const lista = leer<Equipo[]>('equipos/' + id);
    const m = leer<MetaStats>('meta/' + id);
    expect(lista.map((e) => e.id).sort()).toEqual(
      equipos
        .filter((e) => e.regulacion === id)
        .map((e) => e.id)
        .sort(),
    );
    expect(m.equipos).toBe(total);
    expect(m.campeones).toBe(lista.filter((e) => e.puesto === 1).length);
    expect(m.torneos).toBe(new Set(lista.map((e) => e.torneo_id)).size);
    const sets = lista.map((e) => new Map(e.pokemon.map((p) => [toId(p.especie), p])));
    const ids = new Set(sets.flatMap((s) => [...s.keys()]));
    expect(new Set(m.especies.map((x) => x.id))).toEqual(ids);
    for (const x of m.especies) {
      expect(toId(x.especie)).toBe(x.id);
      const usos = sets.flatMap((s) => s.get(x.id) ?? []);
      expect(x.usos).toBe(usos.length);
      expect(x.pct).toBe(pct(usos.length, total));
      expect(m.uso[x.id]).toBe(x.pct);
      expect(x.titulos).toBe(lista.filter((e, i) => e.puesto === 1 && sets[i]!.has(x.id)).length);
      expect(x.muestras).toEqual({
        objetos: usos.filter((p) => p.objeto).length,
        habilidades: usos.filter((p) => p.habilidad).length,
        teratipos: usos.filter((p) => p.teratipo).length,
        movimientos: usos.filter((p) => p.movimientos.length).length,
      });
    }
    for (const n of m.nucleos) {
      const count = sets.filter((s) => s.has(n.a) && s.has(n.b)).length;
      expect(n.usos).toBe(count);
      expect(n.pct).toBe(pct(count, total));
    }
    for (const p of m.tendencia.puntos) {
      const local = sets.filter((_, i) => lista[i]!.fecha >= p.desde && lista[i]!.fecha <= p.hasta);
      expect(local.length).toBe(p.equipos);
      for (const k of ids)
        expect(p.uso[k]).toBe(pct(local.filter((s) => s.has(k)).length, local.length));
    }
  }
}, 30000);

describe('Muestras externas publicadas', () => {
  const dir = resolve(db, '../../web/public/data/biblioteca');
  const json = (name: string): unknown =>
    JSON.parse(readFileSync(resolve(dir, name + '.json'), 'utf8'));
  const doc = json('index') as Biblioteca;
  it('admite solo tablas de uso válidas, únicas por regulación y modalidad', () => {
    const claves = new Set<string>();
    for (const table of doc.ladder) {
      const item = LadderSchema.parse(table);
      const key = item.reg + item.modo;
      expect(claves.has(key)).toBe(false);
      claves.add(key);
      expect(new Set(item.filas.map((r) => toId(r.nombre))).size).toBe(item.filas.length);
      expect(Number.isFinite(Date.parse(table.fecha))).toBe(true);
    }
  });
  it(
    'comprueba cada archivo y reconstruye las tasas de Japón sin contar informes sueltos',
    { timeout: 30000 },
    () => {
      const internos: string[] = [];
      const porTorneo=new Map(torneos.map(t=>[t.id,t.regulacion]));
      for (const g of doc.grupos) {
        const todos = RegistroSchema.array().parse(
          expandir(json(g.reg + '-todos') as IndiceEquipos),
        );
        expect(todos).toHaveLength(g.total);
        expect(todos.filter(r=>r.torneo&&porTorneo.get(r.torneo)!==r.reg)).toHaveLength(0);
        const codigos = new Map(todos.filter((r) => r.interno).map((r) => [r.interno, r.codigo]));
        if (codigos.size) {
          const lista = leer<Equipo[]>('equipos/' + g.reg);
          for (const e of lista)
            if (e.codigo_alquiler && codigos.get(`equipo/${g.reg}/${e.id}`) !== e.codigo_alquiler)
              throw Error('Código de alquiler inconsistente en el Top 5: ' + e.id);
        }
        expect(
          todos.filter((r) => r.origen !== 'top5' && /\b(?:juniors?|seniors?)\b/i.test(r.titulo)),
        ).toHaveLength(0);
        expect(
          todos.filter((r) => r.division && r.division !== 'masters' && (r.paste || r.codigo)),
        ).toHaveLength(0);
        for (const r of todos) if (r.interno) internos.push(r.interno);
        for (const [mode, total] of Object.entries(g.modos)) {
          const rows = todos.filter(
            (r) =>
              mode === 'todos' ||
              (mode === 'ampliado'
                ? r.clase === 'resultado'
                : mode === 'alquiler'
                  ? r.alquiler
                  : r.origen === 'liberty'),
          );
          const loaded = new Map<string, unknown[]>();
          for (const r of rows) {
            if (mode !== 'todos' || !r.detalle) continue;
            const [name, i] = r.detalle;
            if (!loaded.has(name)) {
              const data = json(name) as unknown[];
              expect('sets-' + sha1(JSON.stringify(data)).slice(0, 16)).toBe(name);
              loaded.set(name, data);
            }
            const sets = loaded.get(name)?.[i];
            if (!sets) throw Error('Datos de sets ausentes en ' + name);
            const datos = RegistroSchema.parse({ ...r, datos: sets }).datos!;
            for (const [idx, d] of r.busqueda!.entries())
              for (const [k, v] of Object.entries(d))
                if (datos[idx]?.[k] !== v)
                  throw Error('El índice de build no corresponde al detalle: ' + name);
          }
          expect(rows.length).toBe(total);
          expect(rows.every((r) => (r.reg ?? 'otros') === g.reg)).toBe(true);
          if (mode === 'ampliado')
            expect(rows.every((r) => r.clase === 'resultado' && r.puesto !== null)).toBe(true);
          if (mode === 'alquiler') {
            expect(rows.every((r) => r.codigo !== null)).toBe(true);
            expect(new Set(rows.map((r) => r.codigo)).size).toBe(rows.length);
          }
          if (mode !== 'japon') continue;
          expect(rows.every((r) => r.origen === 'liberty')).toBe(true);
          expect(
            rows.every((r) => !/[ぁ-んァ-ヶ一-龯]/.test(JSON.stringify([r.titulo, r.datos]))),
          ).toBe(true);
          const listas = rows.filter((r) => r.clase === 'ladder');
          expect(g.japon.muestra).toBe(listas.length);
          const counts: Record<string, number> = {};
          for (const row of listas)
            for (const name of row.pokemon) counts[name] = (counts[name] ?? 0) + 1;
          expect(counts).toEqual(g.japon.usos);
        }
      }
      expect(internos.sort()).toEqual(
        equipos.map((e) => 'equipo/' + e.regulacion + '/' + e.id).sort(),
      );
    },
  );
});
