import type { Equipo } from '@pokehall/shared';
import { toId } from '@pokehall/shared';

export interface OptionCounts {
  especies: { value: string; label: string; count: number }[];
  objetos: { value: string; label: string; count: number }[];
  habilidades: { value: string; label: string; count: number }[];
  teratipos: { value: string; label: string; count: number }[];
  movimientos: { value: string; label: string; count: number }[];
  torneos: { value: string; count: number; fecha: string }[];
}

function counter() {
  const m = new Map<string, { label: string; count: number }>();
  return {
    add(label: string | null | undefined, key = toId(label)) {
      if (!label || !key) return;
      const c = m.get(key);
      if (c) c.count++;
      else m.set(key, { label, count: 1 });
    },
    list() {
      return [...m.entries()]
        .map(([value, { label, count }]) => ({ value, label, count }))
        .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    },
  };
}

/** Opciones de autocompletado derivadas de los equipos cargados, ordenadas por uso. */
export function buildOptions(equipos: Equipo[]): OptionCounts {
  const especies = counter();
  const objetos = counter();
  const habilidades = counter();
  const teratipos = counter();
  const movimientos = counter();
  const torneos = new Map<string, { count: number; fecha: string }>();
  for (const e of equipos) {
    const t = torneos.get(e.torneo_id) ?? { count: 0, fecha: e.fecha };
    t.count++;
    torneos.set(e.torneo_id, t);
    for (const p of e.pokemon) {
      // Para el filtro de especie usamos el id base (agrupa formas Mega con su especie).
      especies.add(p.especie.replace(/-(Mega(-[XYZ])?|Primal)$/i, ''), p.especie_id);
      objetos.add(p.objeto);
      habilidades.add(p.habilidad);
      teratipos.add(p.teratipo);
      for (const m of p.movimientos) movimientos.add(m);
    }
  }
  return {
    especies: especies.list(),
    objetos: objetos.list(),
    habilidades: habilidades.list(),
    teratipos: teratipos.list(),
    movimientos: movimientos.list(),
    torneos: [...torneos.entries()]
      .map(([value, v]) => ({ value, ...v }))
      .sort((a, b) => b.fecha.localeCompare(a.fecha)),
  };
}
