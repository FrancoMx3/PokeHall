import { resolveEvents, provenDistinct } from './events';
import { dedupeKey, identityFingerprint, teamId } from './fingerprint';
import {
  canonicalTournamentName,
  cleanTournamentName,
  normalizeCountry,
  normalizePlayer,
  slugify,
  tournamentId,
  type AliasConfig,
} from './normalize';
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
  /** Fuente que fija la división cuando las fuentes discrepan (las oficiales la conocen siempre). */
  | 'division'
  /** Fuente que fija la regulación de un torneo cuando las fuentes discrepan. */
  | 'regulacion'
  /** Fuente más fiable para la grafía del lugar de un evento oficial. */
  | 'evento'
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

function byPriority<T extends { fuente: string }>(
  items: T[],
  prioridad: PrioridadCampos,
  campo: CampoFusion,
): T[] {
  return [...items].sort(
    (a, b) =>
      rank(prioridad, campo, a.fuente) - rank(prioridad, campo, b.fuente) ||
      a.fuente.localeCompare(b.fuente),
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

const SET_FIELDS = [
  'objeto',
  'habilidad',
  'teratipo',
  'naturaleza',
  'evs',
  'ivs',
  'nivel',
  'apodo',
] as const;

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
      .map((s) => ({
        fuente: s.fuente,
        set: s.pokemon.find((p) => p.especie_id === baseSet.especie_id),
      }))
      .filter((v): v is { fuente: string; set: PokemonSet } => Boolean(v.set));
    const merged: PokemonSet = { ...baseSet };
    for (const field of SET_FIELDS) {
      const value = pick(variants, prioridad, 'sets', (v) => v.set[field]);
      (merged as Record<string, unknown>)[field] = value ?? null;
    }
    // Movimientos: la primera fuente con 4 movimientos; si ninguna tiene 4, la que tenga más.
    const withMoves = variants.filter((v) => v.set.movimientos.length > 0);
    const full = withMoves.find((v) => v.set.movimientos.length === 4);
    merged.movimientos =
      (
        full ??
        [...withMoves].sort((a, b) => b.set.movimientos.length - a.set.movimientos.length)[0]
      )?.set.movimientos ?? [];
    // La forma a mostrar: preferimos la más específica (p. ej. "Charizard-Mega-Y" sobre "Charizard").
    const specific = variants.find(
      (v) => v.set.forma && v.set.especie.length > merged.especie.length,
    );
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
/** Ventana (días) para separar ediciones de un torneo con nombre numerado que se repite. */
const DIAS_EDICION_NUMERADA = 30;

export function assignTournamentIds(
  candidatos: CandidatoEquipo[],
  alias: AliasConfig,
  dias = 3,
): string[] {
  const base = candidatos.map((c) => tournamentId(c.torneo.nombre, alias));
  const byBase = new Map<string, number[]>();
  base.forEach((id, i) => byBase.set(id, [...(byBase.get(id) ?? []), i]));
  const result = [...base];
  for (const [id, idxs] of byBase) {
    // Un nombre con número ("Alpensee Tour #85") casi siempre es único, pero hay series que repiten
    // numeración cada año ("VR September Challenge #2" en 2024, 2025 y 2026): se separan por fecha
    // con una ventana amplia, porque las fuentes pueden fechar la misma edición con días de diferencia.
    const numerado = /\d/.test(cleanTournamentName(candidatos[idxs[0]!]!.torneo.nombre));
    const ventana = numerado ? DIAS_EDICION_NUMERADA : dias;
    const sorted = [...idxs].sort((a, b) =>
      candidatos[a]!.torneo.fecha.localeCompare(candidatos[b]!.torneo.fecha),
    );
    const clusters: number[][] = [];
    let last = -Infinity;
    for (const i of sorted) {
      const t = Date.parse(candidatos[i]!.torneo.fecha);
      if (t - last > ventana * DAY_MS) clusters.push([]);
      clusters[clusters.length - 1]!.push(i);
      last = t;
    }
    if (clusters.length < 2) continue;
    const anios = clusters.map((cl) => candidatos[cl[0]!]!.torneo.fecha.slice(0, 4));
    const porAnio = numerado && new Set(anios).size === anios.length;
    clusters.forEach((cl, n) => {
      const sufijo = porAnio ? anios[n]! : candidatos[cl[0]!]!.torneo.fecha;
      for (const i of cl) result[i] = `${id}-${sufijo}`;
    });
  }
  return result;
}

export interface MergeOutput {
  torneos: Torneo[];
  equipos: Equipo[];
  revisar: Revision[];
  /** Torneos unidos por ser el mismo evento (auditoría). */
  fusiones: { de: string; en: string; resultados: number }[];
}

interface Grupo {
  key: string;
  torneoId: string;
  jugadorNorm: string;
  huella: string;
  items: CandidatoEquipo[];
}

/**
 * Deduplica y fusiona candidatos de todas las fuentes. Garantía: un mismo resultado (persona + torneo +
 * equipo) se publica UNA sola vez, aunque las fuentes difieran en nombre del torneo, fecha, división,
 * grafía del jugador o formas de los Pokémon.
 *
 * 0. Resolución de eventos (events.ts): las variantes de un mismo torneo comparten id.
 * 1. Clave = torneo + formato + jugador normalizado + huella de identidad (especies base). La división
 *    no forma parte de la clave: se toma de la fuente más fiable. Mismo equipo en varias fuentes => se
 *    FUSIONA campo a campo y se registran todas las fuentes.
 * 2. Mismo torneo + misma huella + mismo puesto con distinto nombre ("Kevin H." / "Kevin Han",
 *    "javivarela56" / "Javier Varela") => es el mismo resultado: se FUSIONA y se sugiere el alias.
 *    Si alguna fuente lista a los dos nombres, son dos personas con el mismo equipo y no se tocan.
 * 3. Mismo torneo + jugador pero distinto equipo => caso dudoso: se publica el de mayor prioridad y
 *    el otro va a revisar.json.
 * 4. Red de seguridad final: mismo jugador + mismo equipo + misma fecha en torneos distintos => uno solo,
 *    salvo que una misma fuente demuestre que son dos torneos distintos.
 */
export function mergeCandidates({
  candidatos,
  alias,
  prioridad,
  diasMismoTorneo = 3,
}: MergeInput): MergeOutput {
  const revisar: Revision[] = [];
  const grupos = new Map<string, Grupo>();

  // Ids por nombre y luego resolución de eventos: variantes de un mismo torneo en distintas fuentes
  // ("Stuttgart Regional 2026" / "Stuttgart Regional") pasan a ser un único torneo.
  const resolucion = resolveEvents(candidatos, {
    alias,
    baseIds: assignTournamentIds(candidatos, alias, diasMismoTorneo),
    rankFuente: (f) => rank(prioridad, 'evento', f),
    dias: diasMismoTorneo,
  });
  const torneoIds = resolucion.ids;
  candidatos.forEach((c, idx) => {
    const torneoId = torneoIds[idx]!;
    const jugadorNorm = normalizePlayer(c.jugador, alias);
    const huella = identityFingerprint(c.pokemon);
    // Nadie juega dos divisiones en un mismo evento: la división no forma parte de la identidad.
    const key = dedupeKey(torneoId, c.torneo.formato, jugadorNorm, huella);
    const g = grupos.get(key);
    if (g) g.items.push(c);
    else grupos.set(key, { key, torneoId, jugadorNorm, huella, items: [c] });
  });

  const bestGroup = (gs: Grupo[]) =>
    [...gs].sort(
      (x, y) =>
        Math.min(...x.items.map((i) => rank(prioridad, 'sets', i.fuente))) -
          Math.min(...y.items.map((i) => rank(prioridad, 'sets', i.fuente))) ||
        y.items.length - x.items.length ||
        x.key.localeCompare(y.key),
    )[0]!;
  const divisionOf = (g: Grupo) =>
    pick(g.items, prioridad, 'division', (i) => i.division) ?? g.items[0]!.division;
  const descartados = new Set<string>();
  const nombreTorneo = (g: Grupo) =>
    resolucion.nombres.get(g.torneoId) ?? displayTournamentName(g.items[0]!.torneo.nombre);

  // --- Mismo resultado con distinto nombre de jugador: se fusiona ---
  // Jugadores que cada fuente lista en cada torneo: si una fuente conoce a los dos, son dos personas.
  const listados = new Map<string, Set<string>>();
  for (const g of grupos.values())
    for (const i of g.items) {
      const k = `${g.torneoId}|${i.fuente}`;
      listados.set(k, (listados.get(k) ?? new Set()).add(g.jugadorNorm));
    }
  const complementarios = (x: Grupo, y: Grupo) =>
    [...new Set(x.items.map((i) => i.fuente))].every(
      (f) => !listados.get(`${x.torneoId}|${f}`)?.has(y.jugadorNorm),
    ) &&
    [...new Set(y.items.map((i) => i.fuente))].every(
      (f) => !listados.get(`${y.torneoId}|${f}`)?.has(x.jugadorNorm),
    );
  const porTorneoHuellaPuesto = new Map<string, Grupo[]>();
  for (const g of grupos.values()) {
    const puesto = Math.min(...g.items.map((i) => i.puesto));
    // Con nombres distintos la división sí cuenta: los campeones Junior y Masters pueden llevar el mismo equipo.
    const b = `${g.torneoId}::${divisionOf(g)}::${g.huella}::${puesto}`;
    porTorneoHuellaPuesto.set(b, [...(porTorneoHuellaPuesto.get(b) ?? []), g]);
  }
  for (const gs of porTorneoHuellaPuesto.values()) {
    if (gs.length < 2) continue;
    const keep = bestGroup(gs);
    for (const g of gs) {
      if (g === keep) continue;
      const nombreA = g.items[0]!.jugador;
      const nombreB = keep.items[0]!.jugador;
      // Puede ser un equipo espejo de dos personas: solo se fusiona si ninguna fuente lista a ambas
      // (nombre real en una, usuario o abreviatura en otra). Si una lista a los dos, son dos personas.
      if (!complementarios(g, keep)) continue;
      keep.items.push(...g.items);
      descartados.add(g.key);
      revisar.push({
        tipo: 'posible_alias',
        mensaje: `Mismo equipo y puesto en ${nombreTorneo(g)} con nombres distintos: "${nombreA}" y "${nombreB}". Se publicó como un único resultado; si son la misma persona, añade el alias en config/alias.json para unir también sus perfiles.`,
        torneo_id: g.torneoId,
        jugador: nombreA,
        fuentes: [...new Set(keep.items.map((i) => i.fuente))],
        detalle: { sugerencia: { [nombreA]: keep.jugadorNorm } },
      });
    }
  }

  // --- Mismo jugador con equipos distintos en un torneo: se publica el más fiable ---
  const porTorneoJugador = new Map<string, Grupo[]>();
  for (const g of grupos.values()) {
    if (descartados.has(g.key)) continue;
    const k = `${g.torneoId}::${divisionOf(g)}::${g.jugadorNorm}`;
    porTorneoJugador.set(k, [...(porTorneoJugador.get(k) ?? []), g]);
  }
  for (const gs of porTorneoJugador.values()) {
    if (gs.length < 2) continue;
    const keep = bestGroup(gs);
    for (const g of gs) {
      if (g === keep) continue;
      descartados.add(g.key);
      revisar.push({
        tipo: 'equipo_distinto_mismo_jugador',
        mensaje: `"${g.items[0]!.jugador}" tiene dos equipos distintos en ${nombreTorneo(g)}. Se publicó el de ${[...new Set(keep.items.map((i) => i.fuente))].join(', ')}.`,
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

  // --- Fusión de cada grupo superviviente ---
  const equipos: Equipo[] = [];
  const torneoParts = new Map<string, CandidatoEquipo[]>();
  for (const g of grupos.values()) {
    if (descartados.has(g.key)) continue;
    const items = g.items;
    torneoParts.set(g.torneoId, [...(torneoParts.get(g.torneoId) ?? []), ...items]);
    const fuentes = dedupeFuentes(
      items.map((i) => ({
        fuente: i.fuente,
        url: i.url ?? null,
        id_externo: i.id_externo ?? null,
      })),
    );
    const first = byPriority(items, prioridad, 'puesto')[0]!;
    equipos.push({
      id: teamId(g.key),
      torneo_id: g.torneoId,
      puesto: pick(items, prioridad, 'puesto', (i) => i.puesto) ?? first.puesto,
      etiqueta_puesto: pick(items, prioridad, 'puesto', (i) => i.etiqueta_puesto),
      division: divisionOf(g),
      jugador_id: slugify(g.jugadorNorm) || g.jugadorNorm,
      // El nombre visible debe ser el del perfil (jugador_id), no el de un alias fusionado.
      jugador_nombre:
        pick(
          items.filter((i) => normalizePlayer(i.jugador, alias) === g.jugadorNorm),
          prioridad,
          'jugador_nombre',
          (i) => i.jugador.trim(),
        ) ?? first.jugador,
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
      nombre:
        resolucion.nombres.get(id) ??
        displayTournamentName(
          pick(items, prioridad, 'torneo_nombre', (i) => i.torneo.nombre) ?? first.torneo.nombre,
        ),
      fecha: pick(items, prioridad, 'fecha', (i) => i.torneo.fecha) ?? first.torneo.fecha,
      formato: first.torneo.formato,
      regulacion: tournamentRegulation(items, prioridad),
      fuente_url: pick(items, prioridad, 'torneo_nombre', (i) => i.torneo.url),
      jugadores: pick(items, prioridad, 'jugadores', (i) => i.torneo.jugadores),
      fuentes: dedupeFuentes(
        items.map((i) => ({
          fuente: i.fuente,
          url: i.torneo.url,
          id_externo: i.torneo.id_externo ?? null,
        })),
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

  // --- Red de seguridad: mismo jugador, mismas especies y misma fecha = un resultado ---
  // Solo se conservan los dos si una misma fuente prueba que son torneos distintos (p. ej. dos torneos
  // de Limitless el mismo día ganados con el mismo equipo).
  const idsExternos = new Map(
    torneos.map((t) => {
      const m = new Map<string, Set<string>>();
      for (const f of t.fuentes)
        if (f.id_externo) m.set(f.fuente, new Set([...(m.get(f.fuente) ?? []), f.id_externo]));
      return [t.id, m] as const;
    }),
  );
  const mismoResultado = new Map<string, Equipo[]>();
  for (const e of equipos) {
    const k = `${e.jugador_id}|${e.huella}|${e.fecha}`;
    mismoResultado.set(k, [...(mismoResultado.get(k) ?? []), e]);
  }
  const sobran = new Set<Equipo>();
  for (const es of mismoResultado.values()) {
    if (es.length < 2) continue;
    const orden = [...es].sort(
      (a, b) =>
        Math.min(...a.fuentes.map((f) => rank(prioridad, 'sets', f.fuente))) -
          Math.min(...b.fuentes.map((f) => rank(prioridad, 'sets', f.fuente))) ||
        b.fuentes.length - a.fuentes.length ||
        a.id.localeCompare(b.id),
    );
    const conservados: Equipo[] = [];
    for (const e of orden) {
      const dup = conservados.find(
        (k) =>
          k.torneo_id === e.torneo_id ||
          !provenDistinct(idsExternos.get(k.torneo_id)!, idsExternos.get(e.torneo_id)!),
      );
      if (!dup) {
        conservados.push(e);
        continue;
      }
      sobran.add(e);
      revisar.push({
        tipo: 'resultado_duplicado',
        mensaje: `"${e.jugador_nombre}" aparece con el mismo equipo el ${e.fecha} en dos torneos (${e.torneo_id} y ${dup.torneo_id}). Se publicó solo el de ${dup.torneo_id}; si son el mismo torneo, añade un alias en config/alias.json.`,
        torneo_id: e.torneo_id,
        jugador: e.jugador_nombre,
        fuentes: [...new Set([...e.fuentes, ...dup.fuentes].map((f) => f.fuente))],
        detalle: { publicado: dup.id, descartado: e.id },
      });
    }
  }
  const equiposFinales = equipos.filter((e) => !sobran.has(e));
  const conEquipos = new Set(equiposFinales.map((e) => e.torneo_id));
  const torneosFinales = torneos.filter((t) => conEquipos.has(t.id));

  torneosFinales.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id));
  equiposFinales.sort(
    (a, b) =>
      b.fecha.localeCompare(a.fecha) ||
      a.torneo_id.localeCompare(b.torneo_id) ||
      a.puesto - b.puesto ||
      a.id.localeCompare(b.id),
  );
  return {
    torneos: torneosFinales,
    equipos: equiposFinales,
    revisar,
    fusiones: resolucion.fusiones,
  };
}

/** Los eventos oficiales se muestran con su nombre canónico ("LAIC 2027" → "Latin America International 2027"). */
function displayTournamentName(nombre: string): string {
  return canonicalTournamentName(nombre) ?? cleanTournamentName(nombre);
}

/**
 * Regulación de un torneo cuando las fuentes discrepan: manda la fuente más fiable para la regulación
 * (las que la indican explícitamente van antes que las que la deducen por fecha) y, dentro de ella,
 * la más repetida.
 */
function tournamentRegulation(items: CandidatoEquipo[], prioridad: PrioridadCampos): string {
  const mejor = byPriority(items, prioridad, 'regulacion')[0]!.fuente;
  return mostCommon(items.filter((i) => i.fuente === mejor).map((i) => i.torneo.regulacion));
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
