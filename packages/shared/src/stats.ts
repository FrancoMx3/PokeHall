import type { EspecieStats, MetaStats, UsoItem } from './contract';
import type { Equipo } from './schemas';

function top(counter: Map<string, number>, n: number): UsoItem[] {
  return [...counter.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([k, c]) => ({ n: k, c }));
}

function inc(m: Map<string, number>, k: string | null | undefined) {
  if (!k) return;
  m.set(k, (m.get(k) ?? 0) + 1);
}

const round = (x: number) => Math.round(x * 1000) / 10;

/** Estadísticas de uso de una regulación (se precalculan en el recolector). */
export function computeMetaStats(regulacion: string, equipos: Equipo[], opts = { topEspecies: 60, topNucleos: 30 }): MetaStats {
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
    }
  >();
  const pares = new Map<string, number>();
  const porMes = new Map<string, { equipos: number; uso: Map<string, number> }>();

  for (const e of equipos) {
    const ids = [...new Set(e.pokemon.map((p) => p.especie_id))].sort();
    const mes = e.fecha.slice(0, 7);
    const m = porMes.get(mes) ?? { equipos: 0, uso: new Map() };
    m.equipos++;
    porMes.set(mes, m);
    for (const p of e.pokemon) {
      const s =
        acc.get(p.especie_id) ??
        {
          especie: p.especie,
          usos: 0,
          titulos: 0,
          objetos: new Map(),
          habilidades: new Map(),
          teratipos: new Map(),
          movimientos: new Map(),
          companeros: new Map(),
          formas: new Map(),
        };
      s.usos++;
      if (e.puesto === 1) s.titulos++;
      inc(s.objetos, p.objeto);
      inc(s.habilidades, p.habilidad);
      inc(s.teratipos, p.teratipo);
      inc(s.formas, p.especie);
      for (const mv of p.movimientos) inc(s.movimientos, mv);
      for (const other of ids) if (other !== p.especie_id) inc(s.companeros, other);
      acc.set(p.especie_id, s);
      inc(m.uso, p.especie_id);
    }
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) inc(pares, `${ids[i]}|${ids[j]}`);
  }

  const especies: EspecieStats[] = [...acc.entries()]
    .map(([id, s]) => ({
      id,
      // Nombre a mostrar: la forma más usada (p. ej. "Charizard-Mega-Y" si casi siempre lleva su piedra).
      especie: top(s.formas, 1)[0]?.n ?? s.especie,
      usos: s.usos,
      pct: total ? round(s.usos / total) : 0,
      titulos: s.titulos,
      objetos: top(s.objetos, 6),
      habilidades: top(s.habilidades, 4),
      teratipos: top(s.teratipos, 6),
      movimientos: top(s.movimientos, 10),
      companeros: top(s.companeros, 8),
    }))
    .sort((a, b) => b.usos - a.usos || a.id.localeCompare(b.id))
    .slice(0, opts.topEspecies);

  const nucleos = [...pares.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, opts.topNucleos)
    .map(([k, c]) => {
      const [a, b] = k.split('|') as [string, string];
      return { a, b, usos: c, pct: total ? round(c / total) : 0 };
    });

  const topIds = especies.slice(0, 12).map((s) => s.id);
  const timeline = [...porMes.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([mes, m]) => ({
      mes,
      equipos: m.equipos,
      uso: Object.fromEntries(topIds.map((id) => [id, m.equipos ? round((m.uso.get(id) ?? 0) / m.equipos) : 0])),
    }));

  return {
    regulacion,
    equipos: total,
    torneos: new Set(equipos.map((e) => e.torneo_id)).size,
    especies,
    nucleos,
    timeline,
  };
}

/** Especies más usadas por un jugador (para su placa de honor). */
export function topSpecies(equipos: Equipo[], n = 8): { especie: string; especie_id: string; usos: number }[] {
  const counts = new Map<string, { especie: string; usos: number }>();
  for (const e of equipos)
    for (const p of e.pokemon) {
      const c = counts.get(p.especie_id) ?? { especie: p.especie, usos: 0 };
      c.usos++;
      counts.set(p.especie_id, c);
    }
  return [...counts.entries()]
    .sort((a, b) => b[1].usos - a[1].usos || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([id, c]) => ({ especie: c.especie, especie_id: id, usos: c.usos }));
}

