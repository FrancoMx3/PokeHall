import { toId } from './normalize';
import type { EspecieStats, MetaStats, Muestras, UsoItem } from './contract';
import type { Equipo } from './schemas';

function top(counter: Map<string, number>, n: number): UsoItem[] {
  return [...counter.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([k, c]) => ({ n: k, c }));
}

function inc(m: Map<string, number>, k: string | null | undefined, ignoreCase = false) {
  if (!k) return;
  // Las fuentes discrepan en el uso de mayúsculas. Conservar la primera grafía observada.
  if (ignoreCase && !m.has(k))
    k = [...m.keys()].find((key) => key.toLowerCase() === k!.toLowerCase()) ?? k;
  m.set(k, (m.get(k) ?? 0) + 1);
}

const round = (x: number) => Math.round(x * 1000) / 10;

/** Un periodo de la evolución necesita al menos este número de equipos… */
export const MIN_EQUIPOS_PERIODO = 10;
/** …y al menos esta fracción de los equipos de la regulación (los restos tras un cambio de regulación no cuentan). */
export const MIN_FRACCION_PERIODO = 0.05;

/** Lunes (UTC) de la semana de una fecha YYYY-MM-DD. */
function lunes(fecha: string): string {
  const d = new Date(`${fecha.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

function masDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function finDeMes(mes: string): string {
  const [y, m] = mes.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

interface Periodo {
  desde: string;
  hasta: string;
  equipos: number;
  uso: Map<string, number>;
}

/**
 * Evolución del uso. Elige la granularidad más fina que sea honesta: por meses si hay 3 o más meses con
 * datos suficientes; si no (una regulación recién empezada), por semanas si hay 2 o más; si no, por
 * meses si hay 2; y si tampoco, ninguna (la web lo explica en lugar de dibujar un punto suelto).
 */
export function computeTrend(equipos: Equipo[], ids: string[]): MetaStats['tendencia'] {
  const minimo = Math.max(MIN_EQUIPOS_PERIODO, equipos.length * MIN_FRACCION_PERIODO);
  const agrupar = (clave: (fecha: string) => string, fin: (desde: string) => string) => {
    const m = new Map<string, Periodo>();
    for (const e of equipos) {
      const k = clave(e.fecha);
      const p = m.get(k) ?? { desde: k, hasta: fin(k), equipos: 0, uso: new Map() };
      p.equipos++;
      for (const id of new Set(e.pokemon.map((x) => toId(x.especie)))) inc(p.uso, id);
      m.set(k, p);
    }
    return [...m.values()]
      .filter((p) => p.equipos >= minimo)
      .sort((a, b) => a.desde.localeCompare(b.desde));
  };
  const meses = agrupar(
    (f) => `${f.slice(0, 7)}-01`,
    (d) => finDeMes(d.slice(0, 7)),
  );
  const semanas = meses.length >= 3 ? [] : agrupar(lunes, (d) => masDias(d, 6));
  const [unidad, elegidos]: ['mes' | 'semana', Periodo[]] =
    meses.length >= 3
      ? ['mes', meses]
      : semanas.length >= 2
        ? ['semana', semanas]
        : meses.length >= 2
          ? ['mes', meses]
          : ['mes', []];
  return {
    unidad,
    puntos: elegidos.map((p) => ({
      desde: p.desde,
      hasta: p.hasta,
      equipos: p.equipos,
      uso: Object.fromEntries(ids.map((id) => [id, round((p.uso.get(id) ?? 0) / p.equipos)])),
    })),
  };
}

/** Estadísticas de uso de una regulación (se precalculan en el recolector). */
export function computeMetaStats(
  regulacion: string,
  equipos: Equipo[],
  opts = { topEspecies: Infinity, topNucleos: 30 },
): MetaStats {
  const total = equipos.length;
  const acc = new Map<
    string,
    {
      especie: string;
      usos: number;
      titulos: number;
      objetos: Map<string, number>;
      habilidades: Map<string, number>;
      teratipos: Map<string, number>;
      movimientos: Map<string, number>;
      companeros: Map<string, number>;
      formas: Map<string, number>;
      muestras: Muestras;
    }
  >();
  const pares = new Map<string, number>();
  const cobertura: Muestras = { objetos: 0, habilidades: 0, teratipos: 0, movimientos: 0 };
  let pokemon = 0;

  for (const e of equipos) {
    const ids = [...new Set(e.pokemon.map((p) => toId(p.especie)))].sort();
    const vistos = new Set<string>();
    for (const p of e.pokemon) {
      // Una especie cuenta una vez por equipo, aunque una fuente la repita por error.
      if (vistos.has(toId(p.especie))) continue;
      vistos.add(toId(p.especie));
      const s = acc.get(toId(p.especie)) ?? {
        especie: p.especie,
        usos: 0,
        titulos: 0,
        objetos: new Map(),
        habilidades: new Map(),
        teratipos: new Map(),
        movimientos: new Map(),
        companeros: new Map(),
        formas: new Map(),
        muestras: { objetos: 0, habilidades: 0, teratipos: 0, movimientos: 0 },
      };
      s.usos++;
      pokemon++;
      if (e.puesto === 1) s.titulos++;
      inc(s.formas, p.especie);
      const datos: [keyof Muestras, boolean][] = [
        ['objetos', Boolean(p.objeto)],
        ['habilidades', Boolean(p.habilidad)],
        ['teratipos', Boolean(p.teratipo)],
        ['movimientos', p.movimientos.length > 0],
      ];
      for (const [k, hay] of datos)
        if (hay) {
          s.muestras[k]++;
          cobertura[k]++;
        }
      inc(s.objetos, p.objeto, true);
      inc(s.habilidades, p.habilidad, true);
      inc(s.teratipos, p.teratipo, true);
      for (const mv of new Map(p.movimientos.map((m) => [m.toLowerCase(), m])).values())
        inc(s.movimientos, mv, true);
      for (const other of ids) if (other !== toId(p.especie)) inc(s.companeros, other);
      acc.set(toId(p.especie), s);
    }
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) inc(pares, `${ids[i]}|${ids[j]}`);
  }

  const ordenadas = [...acc.entries()].sort(
    (a, b) => b[1].usos - a[1].usos || a[0].localeCompare(b[0]),
  );
  const especies: EspecieStats[] = ordenadas.slice(0, opts.topEspecies).map(([id, s]) => ({
    id,
    // La clave de análisis incluye la forma exacta. La huella de identidad sigue siendo independiente.
    especie: top(s.formas, 1)[0]?.n ?? s.especie,
    usos: s.usos,
    pct: total ? round(s.usos / total) : 0,
    titulos: s.titulos,
    objetos: top(s.objetos, 6),
    habilidades: top(s.habilidades, 4),
    teratipos: top(s.teratipos, 6),
    movimientos: top(s.movimientos, 10),
    companeros: top(s.companeros, 8),
    muestras: s.muestras,
  }));

  const nucleos = [...pares.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, opts.topNucleos)
    .map(([k, c]) => {
      const [a, b] = k.split('|') as [string, string];
      return { a, b, usos: c, pct: total ? round(c / total) : 0 };
    });

  const fraccion = (n: number) => (pokemon ? Math.round((n / pokemon) * 1000) / 1000 : 0);
  return {
    regulacion,
    equipos: total,
    torneos: new Set(equipos.map((e) => e.torneo_id)).size,
    campeones: equipos.filter((e) => e.puesto === 1).length,
    especies,
    nucleos,
    uso: Object.fromEntries(ordenadas.map(([id, s]) => [id, total ? round(s.usos / total) : 0])),
    cobertura: {
      objetos: fraccion(cobertura.objetos),
      habilidades: fraccion(cobertura.habilidades),
      teratipos: fraccion(cobertura.teratipos),
      movimientos: fraccion(cobertura.movimientos),
    },
    tendencia: computeTrend(
      equipos,
      especies.map((e) => e.id),
    ),
  };
}

/** Especies más usadas por un jugador (para su placa de honor). */
export function topSpecies(
  equipos: Equipo[],
  n = 8,
): { especie: string; especie_id: string; usos: number }[] {
  const counts = new Map<string, { especie: string; usos: number }>();
  for (const e of equipos)
    for (const p of e.pokemon) {
      const c = counts.get(toId(p.especie)) ?? { especie: p.especie, usos: 0 };
      c.usos++;
      counts.set(toId(p.especie), c);
    }
  return [...counts.entries()]
    .sort((a, b) => b[1].usos - a[1].usos || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([id, c]) => ({ especie: c.especie, especie_id: id, usos: c.usos }));
}
