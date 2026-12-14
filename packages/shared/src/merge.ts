import { dedupeKey, teamFingerprint, teamId } from './fingerprint';
import { canonicalTournamentName, cleanTournamentName, normalizePlayer, normalizeCountry, slugify, tournamentId, type AliasConfig } from './normalize';
import type { CandidatoEquipo, Equipo, FuenteRef, PokemonSet, Revision, Torneo } from './schemas';

/**
 * Prioridad de fuentes por campo (config/sources.json -> "prioridad").
 * La primera fuente de la lista que tenga un valor no nulo gana. Las fuentes no listadas
 * van al final, en orden alfabético para que el resultado sea determinista.
 */
export type PrioridadCampos = Partial<Record<CampoFusion, string[]>> & { default?: string[] };

export type CampoFusion =
  | 'sets'
  | 'fecha'
  | 'jugador_nombre'
  | 'pais'
  | 'torneo_nombre'
  | 'jugadores'
  | 'puesto'
  | 'pokepaste_url'
  | 'descripcion'
  | 'reporte_url'
  | 'codigo_alquiler';

function rank(prioridad: PrioridadCampos, campo: CampoFusion, fuente: string): number {
  const list = prioridad[campo] ?? prioridad.default ?? [];
  const i = list.indexOf(fuente);
  return i === -1 ? 1000 : i;
}

function byPriority<T extends { fuente: string }>(items: T[], prioridad: PrioridadCampos, campo: CampoFusion): T[] {
  return [...items].sort(
    (a, b) => rank(prioridad, campo, a.fuente) - rank(prioridad, campo, b.fuente) || a.fuente.localeCompare(b.fuente),
  );
}

function pick<T extends { fuente: string }, V>(
  items: T[],
  prioridad: PrioridadCampos,
  campo: CampoFusion,
  get: (item: T) => V | null | undefined,
): V | null {
  for (const item of byPriority(items, prioridad, campo)) {
    const v = get(item);
    if (v !== null && v !== undefined && v !== '') return v;
  }
  return null;
}

const SET_FIELDS = ['objeto', 'habilidad', 'teratipo', 'naturaleza', 'evs', 'ivs', 'nivel', 'apodo'] as const;

/**
 * Fusiona los sets de varias fuentes Pokémon a Pokémon (emparejados por especie_id).
 * Cada campo se toma de la fuente con más prioridad que lo tenga; nunca se pierde
 * información que solo trae una fuente secundaria.
 */
export function mergeSets(
  sources: { fuente: string; pokemon: PokemonSet[] }[],
  prioridad: PrioridadCampos,
): PokemonSet[] {
  const ordered = byPriority(sources, prioridad, 'sets');
  const base = ordered[0]!.pokemon;
  return base.map((baseSet) => {
    const variants = ordered
      .map((s) => ({ fuente: s.fuente, set: s.pokemon.find((p) => p.especie_id === baseSet.especie_id) }))
      .filter((v): v is { fuente: string; set: PokemonSet } => Boolean(v.set));
    const merged: PokemonSet = { ...baseSet };
    for (const field of SET_FIELDS) {
      const value = pick(variants, prioridad, 'sets', (v) => v.set[field]);
      (merged as Record<string, unknown>)[field] = value ?? null;
    }
    // Movimientos: la primera fuente con 4 movimientos; si ninguna tiene 4, la que tenga más.
    const withMoves = variants.filter((v) => v.set.movimientos.length > 0);
    const full = withMoves.find((v) => v.set.movimientos.length === 4);
    merged.movimientos = (full ?? [...withMoves].sort((a, b) => b.set.movimientos.length - a.set.movimientos.length)[0])
      ?.set.movimientos ?? [];
    // La forma a mostrar: preferimos la más específica (p. ej. "Charizard-Mega-Y" sobre "Charizard").
    const specific = variants.find((v) => v.set.forma && v.set.especie.length > merged.especie.length);
    if (specific) {
      merged.especie = specific.set.especie;
      merged.forma = specific.set.forma;
    }
    return merged;
  });
}

export interface MergeInput {
  candidatos: CandidatoEquipo[];
  alias: AliasConfig;
  prioridad: PrioridadCampos;
  /** Días máximos entre registros del mismo nombre de torneo para considerarlos el mismo evento. */
  diasMismoTorneo?: number;
}

const DAY_MS = 86_400_000;

/**
 * Asigna el id de torneo a cada candidato. Los nombres genéricos que se repiten en fechas
 * distintas ("Local Tour", "Weekly Cup") se separan en eventos: se agrupan por cercanía de fecha
 * (huecos de más de `dias` días abren un evento nuevo) y, si hay varios, se añade la fecha al id.
 */
export function assignTournamentIds(candidatos: CandidatoEquipo[], alias: AliasConfig, dias = 3): string[] {
  const base = candidatos.map((c) => tournamentId(c.torneo.nombre, alias));
  const byBase = new Map<string, number[]>();
  base.forEach((id, i) => byBase.set(id, [...(byBase.get(id) ?? []), i]));
  const result = [...base];
  for (const [id, idxs] of byBase) {
    // Los nombres con números ("Alpensee Tour #85", "Worlds 2026") ya identifican un evento único.
    if (/\d/.test(cleanTournamentName(candidatos[idxs[0]!]!.torneo.nombre))) continue;
    const sorted = [...idxs].sort((a, b) => candidatos[a]!.torneo.fecha.localeCompare(candidatos[b]!.torneo.fecha));
    const clusters: number[][] = [];
    let last = -Infinity;
    for (const i of sorted) {
      const t = Date.parse(candidatos[i]!.torneo.fecha);
      if (t - last > dias * DAY_MS) clusters.push([]);
      clusters[clusters.length - 1]!.push(i);
      last = t;
    }
    if (clusters.length < 2) continue;
    for (const cl of clusters) {
      const fecha = candidatos[cl[0]!]!.torneo.fecha;
      for (const i of cl) result[i] = `${id}-${fecha}`;
    }
  }
  return result;
}

export interface MergeOutput {
  torneos: Torneo[];
  equipos: Equipo[];
  revisar: Revision[];
}

interface Grupo {
  key: string;
  torneoId: string;
  jugadorNorm: string;
  huella: string;
  items: CandidatoEquipo[];
}

/**
 * Deduplica y fusiona candidatos de todas las fuentes.
 *
 * 1. Clave = torneo + formato + jugador normalizado + huella. Mismo equipo en varias fuentes => se
 *    FUSIONA campo a campo y se registran todas las fuentes.
 * 2. Mismo torneo + jugador pero distinta huella => caso dudoso: se publica el de mayor prioridad y
 *    el otro va a revisar.json.
 * 3. Mismo torneo + misma huella + mismo puesto pero distinto nombre de jugador => posible alias:
 *    se publica el de mayor prioridad y se sugiere añadir el alias.
 */
export function mergeCandidates({ candidatos, alias, prioridad, diasMismoTorneo = 3 }: MergeInput): MergeOutput {
  const revisar: Revision[] = [];
  const grupos = new Map<string, Grupo>();

  const torneoIds = assignTournamentIds(candidatos, alias, diasMismoTorneo);
  candidatos.forEach((c, idx) => {
    const torneoId = torneoIds[idx]!;
    const jugadorNorm = normalizePlayer(c.jugador, alias);
    const huella = teamFingerprint(c.pokemon.map((p) => p.especie_id));
    const key = dedupeKey(torneoId, c.torneo.formato, `${c.division}:${jugadorNorm}`, huella);
    const g = grupos.get(key);
    if (g) g.items.push(c);
    else grupos.set(key, { key, torneoId, jugadorNorm, huella, items: [c] });
  });

  // --- Detección de casos dudosos entre grupos ---
  const descartados = new Set<string>();
  const porTorneoJugador = new Map<string, Grupo[]>();
  const porTorneoHuellaPuesto = new Map<string, Grupo[]>();
  for (const g of grupos.values()) {
    const division = g.items[0]!.division;
    const a = `${g.torneoId}::${division}::${g.jugadorNorm}`;
    porTorneoJugador.set(a, [...(porTorneoJugador.get(a) ?? []), g]);
    const puesto = Math.min(...g.items.map((i) => i.puesto));
    const b = `${g.torneoId}::${division}::${g.huella}::${puesto}`;
    porTorneoHuellaPuesto.set(b, [...(porTorneoHuellaPuesto.get(b) ?? []), g]);
  }
  const bestGroup = (gs: Grupo[]) =>
    [...gs].sort(
      (x, y) =>
        Math.min(...x.items.map((i) => rank(prioridad, 'sets', i.fuente))) -
          Math.min(...y.items.map((i) => rank(prioridad, 'sets', i.fuente))) ||
        y.items.length - x.items.length ||
        x.key.localeCompare(y.key),
    )[0]!;

  for (const gs of porTorneoJugador.values()) {
    if (gs.length < 2) continue;
    const keep = bestGroup(gs);
    for (const g of gs) {
      if (g === keep) continue;
      descartados.add(g.key);
      revisar.push({
        tipo: 'equipo_distinto_mismo_jugador',
        mensaje: `"${g.items[0]!.jugador}" tiene dos equipos distintos en ${g.items[0]!.torneo.nombre}. Se publicó el de ${keep.items.map((i) => i.fuente).join(', ')}.`,
        torneo_id: g.torneoId,
        jugador: g.items[0]!.jugador,
        fuentes: [...new Set([...keep.items, ...g.items].map((i) => i.fuente))],
        detalle: {
          publicado: keep.items[0]!.pokemon.map((p) => p.especie),
          descartado: g.items[0]!.pokemon.map((p) => p.especie),
        },
      });
    }
  }
  for (const gs of porTorneoHuellaPuesto.values()) {
    const vivos = gs.filter((g) => !descartados.has(g.key));
    if (vivos.length < 2) continue;
    const keep = bestGroup(vivos);
    for (const g of vivos) {
      if (g === keep) continue;
      descartados.add(g.key);
      revisar.push({
        tipo: 'posible_alias',
        mensaje: `Mismo equipo y puesto en ${g.items[0]!.torneo.nombre} con nombres distintos: "${g.items[0]!.jugador}" y "${keep.items[0]!.jugador}". Si son la misma persona, añade el alias en config/alias.json.`,
        torneo_id: g.torneoId,
        jugador: g.items[0]!.jugador,
        fuentes: [...new Set([...keep.items, ...g.items].map((i) => i.fuente))],
        detalle: { sugerencia: { [g.items[0]!.jugador]: keep.jugadorNorm } },
      });
    }
  }

  // --- Fusión de cada grupo superviviente ---
  const equipos: Equipo[] = [];
  const torneoParts = new Map<string, CandidatoEquipo[]>();
  for (const g of grupos.values()) {
    if (descartados.has(g.key)) continue;
    const items = g.items;
    torneoParts.set(g.torneoId, [...(torneoParts.get(g.torneoId) ?? []), ...items]);
    const fuentes = dedupeFuentes(
      items.map((i) => ({ fuente: i.fuente, url: i.url ?? null, id_externo: i.id_externo ?? null })),
    );
    const first = byPriority(items, prioridad, 'puesto')[0]!;
    equipos.push({
      id: teamId(g.key),
      torneo_id: g.torneoId,
      puesto: pick(items, prioridad, 'puesto', (i) => i.puesto) ?? first.puesto,
      etiqueta_puesto: pick(items, prioridad, 'puesto', (i) => i.etiqueta_puesto),
      division: first.division,
      jugador_id: slugify(g.jugadorNorm) || g.jugadorNorm,
      jugador_nombre: pick(items, prioridad, 'jugador_nombre', (i) => i.jugador.trim()) ?? first.jugador,
      pais: normalizeCountry(pick(items, prioridad, 'pais', (i) => i.pais)),
      huella: g.huella,
      formato: first.torneo.formato,
      regulacion: first.torneo.regulacion,
      fecha: pick(items, prioridad, 'fecha', (i) => i.torneo.fecha) ?? first.torneo.fecha,
      fuentes,
      pokepaste_url: pick(items, prioridad, 'pokepaste_url', (i) => i.pokepaste_url),
      descripcion: pick(items, prioridad, 'descripcion', (i) => i.descripcion),
      reporte_url: pick(items, prioridad, 'reporte_url', (i) => i.reporte_url),
      codigo_alquiler: pick(items, prioridad, 'codigo_alquiler', (i) => i.codigo_alquiler),
      pokemon: mergeSets(items, prioridad),
    });
  }

  // --- Torneos: se fusionan igual, campo a campo ---
  const torneos: Torneo[] = [];
  for (const [id, items] of torneoParts) {
    const first = items[0]!;
    torneos.push({
      id,
      nombre: displayTournamentName(pick(items, prioridad, 'torneo_nombre', (i) => i.torneo.nombre) ?? first.torneo.nombre),
      fecha: pick(items, prioridad, 'fecha', (i) => i.torneo.fecha) ?? first.torneo.fecha,
      formato: first.torneo.formato,
      regulacion: mostCommon(items.map((i) => i.torneo.regulacion)),
      fuente_url: pick(items, prioridad, 'torneo_nombre', (i) => i.torneo.url),
      jugadores: pick(items, prioridad, 'jugadores', (i) => i.torneo.jugadores),
      fuentes: dedupeFuentes(
        items.map((i) => ({ fuente: i.fuente, url: i.torneo.url, id_externo: i.torneo.id_externo ?? null })),
      ),
      organizador: pick(items, prioridad, 'torneo_nombre', (i) => i.torneo.organizador),
      online: pick(items, prioridad, 'torneo_nombre', (i) => i.torneo.online),
    });
    // Todos los equipos de un torneo comparten la fecha y la regulación fusionadas del torneo.
    const { fecha, regulacion } = torneos[torneos.length - 1]!;
    for (const e of equipos) if (e.torneo_id === id) Object.assign(e, { fecha, regulacion });
  }

  // --- Puestos repetidos dentro de un torneo (p. ej. dos "Champion") ---
  const porPuesto = new Map<string, Equipo[]>();
  for (const e of equipos) {
    if (e.etiqueta_puesto) continue; // "Top 4" admite dos equipos en el mismo puesto
    const k = `${e.torneo_id}::${e.division}::${e.puesto}`;
    porPuesto.set(k, [...(porPuesto.get(k) ?? []), e]);
  }
  for (const [k, es] of porPuesto) {
    if (es.length < 2) continue;
    revisar.push({
      tipo: 'puesto_duplicado',
      mensaje: `Hay ${es.length} equipos con el puesto ${es[0]!.puesto} en ${k.split('::')[0]}: ${es.map((e) => e.jugador_nombre).join(', ')}.`,
      torneo_id: es[0]!.torneo_id,
      jugador: null,
      fuentes: [...new Set(es.flatMap((e) => e.fuentes.map((f) => f.fuente)))],
      detalle: { equipos: es.map((e) => e.id) },
    });
  }

  torneos.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id));
  equipos.sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || a.torneo_id.localeCompare(b.torneo_id) || a.puesto - b.puesto || a.id.localeCompare(b.id),
  );
  return { torneos, equipos, revisar };
}

/** Los eventos oficiales se muestran con su nombre canónico ("LAIC 2027" → "Latin America International 2027"). */
function displayTournamentName(nombre: string): string {
  return canonicalTournamentName(nombre) ?? cleanTournamentName(nombre);
}

/** Valor más repetido (a igualdad, el primero en aparecer). */
function mostCommon(values: string[]): string {
  const count = new Map<string, number>();
  for (const v of values) count.set(v, (count.get(v) ?? 0) + 1);
  return [...count].sort((a, b) => b[1] - a[1])[0]![0];
}

function dedupeFuentes(refs: FuenteRef[]): FuenteRef[] {
  const seen = new Map<string, FuenteRef>();
  for (const r of refs) {
    const k = `${r.fuente}::${r.url ?? ''}::${r.id_externo ?? ''}`;
    if (!seen.has(k)) seen.set(k, r);
  }
  return [...seen.values()].sort((a, b) => a.fuente.localeCompare(b.fuente));
}
