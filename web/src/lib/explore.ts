import {
  filtersFromParams,
  toId,
  type Registro,
  type MetaStats,
  type Ladder,
} from '@pokehall/shared';

export const modos = ['general', 'ampliado', 'alquiler', 'japon'] as const;
export type Modo = (typeof modos)[number];

export function clave(s: string) {
  return s
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]/gu, '');
}
const normalizadas = new Map<string, string>();
const texto = new WeakMap<Record<string, string>, string>();
function id(name: string) {
  if (!normalizadas.has(name)) normalizadas.set(name, toId(name));
  return normalizadas.get(name)!;
}
export function filtrarListas(rows: Registro[], params: URLSearchParams) {
  const query = clave(params.get('q') ?? '');
  const f = filtersFromParams(params);
  const jugador = clave(f.jugador ?? '');
  const especie = toId(f.set.especie);
  const exclusion = [...f.excluir, ...(params.get('excluir') ?? '').split(',').filter(Boolean)];
  const mode = params.get('vista'),
    exacto = params.get('evento');
  const top = Number(params.get('top') || 0);
  const criterios = [
    ['item', f.set.objeto ?? params.get('objeto')],
    ['ability', f.set.habilidad ?? params.get('habilidad')],
    ['nature', params.get('nat')],
    ['tera', f.set.teratipo],
    ...f.set.movimientos.map((m) => ['moves', m]),
  ].flatMap(([key, value]) => (key && value ? [{ key, value: clave(value) }] : []));
  const matches = new WeakMap<Record<string, string>, boolean>();
  function build(d: Record<string, string>) {
    if (!matches.has(d))
      matches.set(
        d,
        criterios.every(({ key, value }) =>
          [d[key], d[key + 'En']].some((s) =>
            s?.split(/\s*[/→]\s*/).some((x) => clave(x) === value),
          ),
        ),
      );
    return matches.get(d);
  }
  const results = rows.filter((r) => {
    if (mode === 'general' && r.origen !== 'top5') return false;
    if (mode === 'alquiler' && !r.alquiler) return false;
    if (mode === 'japon' && r.origen !== 'liberty') return false;
    if (mode === 'ampliado' && r.clase !== 'resultado') return false;
    if (params.has('sets') && !r.detalle && !r.datos?.some((d) => Object.values(d).some(Boolean)))
      return false;
    if (f.regulaciones.length && !f.regulaciones.includes(r.reg ?? 'otros')) return false;
    if ((f.torneo && r.torneo !== f.torneo) || (f.division && r.division !== f.division))
      return false;
    if (f.puestos.length && (!r.puesto || !f.puestos.includes(r.puesto))) return false;
    if (
      (f.desde && (!r.fechaPublicacion || r.fechaPublicacion < f.desde)) ||
      (f.hasta && (!r.fechaPublicacion || r.fechaPublicacion > f.hasta))
    )
      return false;
    if (
      jugador &&
      !clave(r.autor).includes(jugador) &&
      !r.aliasAutor?.some((a) => clave(a).includes(jugador))
    )
      return false;
    if (exacto && r.titulo !== exacto) return false;
    if (top && (r.puesto === null || r.puesto > top)) return false;
    if (!f.pokemon.every((k) => r.pokemon.some((p) => id(p) === k))) return false;
    if (exclusion.some((k) => r.pokemon.some((p) => id(p) === k))) return false;
    if (especie && !r.pokemon.some((p) => id(p) === especie)) return false;
    if (
      criterios.length &&
      !(r.datos ?? r.busqueda)?.some(
        (d, i) => (!especie || id(r.pokemon[i]!) === especie) && build(d),
      )
    )
      return false;
    return (
      !query ||
      clave(r.autor).includes(query) ||
      r.aliasAutor?.some((a) => clave(a).includes(query)) ||
      clave(r.titulo).includes(query) ||
      r.codigo?.toLowerCase().includes(query) ||
      r.pokemon.some((n) => id(n).includes(query)) ||
      (r.datos ?? r.busqueda)?.some((d) => {
        if (!texto.has(d)) texto.set(d, Object.values(d).map(clave).join('|'));
        return texto.get(d)!.includes(query);
      })
    );
  });
  return results.sort((a, b) => {
    const place = (a.puesto ?? Infinity) - (b.puesto ?? Infinity);
    if (f.orden === 'puesto' && place) return place;
    if (!a.fechaPublicacion || !b.fechaPublicacion)
      return Number(!!b.fechaPublicacion) - Number(!!a.fechaPublicacion) || place;
    return (
      a.fechaPublicacion.localeCompare(b.fechaPublicacion) * (f.orden === 'antiguo' ? 1 : -1) ||
      place
    );
  });
}

export type Metric = {
  id: string;
  name: string;
  usage: number | null;
  detail?: string;
  winsText?: string;
  wins: number | null;
  local: number | null;
  delta: number | null;
  sortUsage?: number;
  differences?: string;
};

// Comparar con la misma regulación sin atribuir a una mega el uso agregado de su especie.
export function combinarLadder(
  infos: Ladder[],
  meta: MetaStats | null,
  ambiguas: Set<string>,
): Metric[] {
  const ids = new Map<string, string>();
  for (const info of infos) for (const f of info.filas) ids.set(toId(f.nombre), f.nombre);
  return [...ids].map(([id, name]) => {
    const modos = infos.flatMap((info) =>
      info.filas.filter((f) => toId(f.nombre) === id).map((f) => ({ modo: info.modo, ...f })),
    );
    const usage = modos.every((m) => m.uso === modos[0]!.uso)
      ? Math.round(modos[0]!.uso * 10) / 10
      : null;
    const local =
      meta &&
      infos.every((i) => i.reg === meta.regulacion) &&
      !ambiguas.has(id) &&
      !/mega[xyz]?$|primal$/.test(id)
        ? (meta.uso[id] ?? null)
        : null;
    return {
      id,
      name,
      usage,
      local,
      delta: local === null || usage === null ? null : Math.round((local - usage) * 10) / 10,
      wins: null,
      detail: modos.map((m) => m.modo.toUpperCase() + ' ' + m.uso.toFixed(1) + '%').join(' · '),
      sortUsage: Math.max(...modos.map((m) => m.uso)),
      differences:
        local === null
          ? undefined
          : modos.map((m) => m.modo.toUpperCase() + ' ' + (local - m.uso).toFixed(1)).join(' · '),
      winsText: modos.some((m) => m.victorias !== null)
        ? modos
            .map(
              (m) =>
                m.modo.toUpperCase() +
                ' ' +
                (m.victorias === null ? '—' : m.victorias.toFixed(1) + '%'),
            )
            .join(' · ')
        : undefined,
    };
  });
}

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
