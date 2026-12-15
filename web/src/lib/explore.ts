import { toId, type Registro, type MetaStats, type Ladder } from '@pokehall/shared';

export const modos = ['general', 'ampliado', 'alquiler', 'japon'] as const;
export type Modo = (typeof modos)[number];

export function clave(s: string) {
  return s
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]/gu, '');
}
export function filtrarListas(rows: Registro[], params: URLSearchParams) {
  const query = clave(params.get('q') ?? '');
  const seleccion = (params.get('pk') ?? '').split(',').filter(Boolean);
  const reg = params.get('reg'),
    mode = params.get('vista'),
    exacto = params.get('evento');
  const top = Number(params.get('top') || 0);
  return rows.filter((r) => {
    if (mode === 'alquiler' && !r.codigo) return false;
    if (mode === 'japon' && r.origen !== 'liberty') return false;
    if (mode === 'ampliado' && r.clase !== 'resultado') return false;
    if (params.has('sets') && !r.datos && !r.detalle) return false;
    if (reg && reg !== (r.reg ?? 'otros')) return false;
    if (exacto && r.titulo !== exacto) return false;
    if (top && (r.puesto === null || r.puesto > top)) return false;
    if (!seleccion.every((k) => r.pokemon.some((p) => toId(p) === k))) return false;
    return (
      !query ||
      [
        r.autor,
        r.titulo,
        r.codigo ?? '',
        ...r.pokemon,
        ...(r.datos ?? []).flatMap((d) => Object.values(d)),
      ].some((v) => clave(v).includes(query))
    );
  });
}

export type Metric = {
  id: string;
  name: string;
  usage: number;
  wins: number | null;
  local: number | null;
  delta: number | null;
};

// Comparar con la misma regulación sin atribuir a una mega el uso agregado de su especie.
export function metricas(info: Ladder, meta: MetaStats | null, ambiguas: Set<string>): Metric[] {
  return info.filas.map((row) => {
    const id = toId(row.nombre);
    const local =
      meta?.regulacion === info.reg && !ambiguas.has(id) && !/mega[xyz]?$|primal$/.test(id)
        ? (meta.uso[id] ?? null)
        : null;
    const usage = Math.round(row.uso * 10) / 10;
    return {
      id,
      name: row.nombre,
      usage,
      wins: row.victorias,
      local,
      delta: local === null ? null : Math.round((local - usage) * 10) / 10,
    };
  });
}
