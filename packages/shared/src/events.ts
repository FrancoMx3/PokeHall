/**
 * Resolución de eventos: decide qué registros de torneo de distintas fuentes son el MISMO evento.
 *
 * Las fuentes describen un mismo torneo de formas muy distintas:
 *   pokedata.ovh  → "Stuttgart Regional 2026" (año de temporada, fecha del primer día)
 *   VGCPastes     → "Stuttgart Regional"      (sin año, fecha del último día)
 *   VGCPastes     → "Monterry Regional 2025", "Turin SPE 2026", "Toronto Regionals"
 *   Limitless     → "CHAMPIONS REG. M-B |CROWN FIGHT Bo3 TOUR #74" frente a "Crown Fight Tour"
 * Si cada nombre generase su propio torneo, el mismo equipo del mismo jugador saldría repetido.
 *
 * Se resuelve en dos capas:
 * 1. Eventos oficiales de Play! Pokémon: se identifican por tipo + lugar + temporada, no por el texto.
 * 2. Evidencia de resultados: si dos torneos cercanos en fecha comparten resultados idénticos
 *    (mismo jugador y mismas especies base) y ninguna fuente prueba que son distintos,
 *    se fusionan.
 */
import { identityFingerprint } from './fingerprint';
import {
  cleanTournamentName,
  normalizePlayer,
  slugify,
  stripAccents,
  toId,
  type AliasConfig,
} from './normalize';
import type { CandidatoEquipo } from './schemas';

const DAY_MS = 86_400_000;
/** Margen entre fuentes para un mismo Regional o Special Event (fecha del evento frente a fecha en que se compartió el equipo). */
const DIAS_OFICIAL = 45;

/**
 * Eventos que dan Championship Points: Mundial, Internacionales, Nacionales (hasta 2019 y en Asia),
 * Regionales, Special Events y Global Challenges (online, pero oficiales).
 */
export type TipoEventoOficial = 'worlds' | 'international' | 'nationals' | 'regional' | 'special' | 'global';

export interface EventoOficial {
  tipo: TipoEventoOficial;
  /** Lugar tal y como se mostrará ("Stuttgart", "Latin America"); vacío en los Mundiales. */
  lugar: string;
  /** Lugar normalizado para comparar ("stuttgart"). */
  lugarId: string;
  /** Temporada de Play! Pokémon: de septiembre a agosto, con el año en que termina. */
  temporada: number;
}

/** Temporada de Play! a la que pertenece una fecha: septiembre de 2025 ya es la temporada 2026. */
export function seasonOf(fecha: string): number {
  const [y, m] = fecha.split('-').map(Number) as [number, number];
  return m >= 9 ? y + 1 : y;
}

const REGIONES: Record<string, string> = {
  naic: 'North America',
  northamerica: 'North America',
  northamerican: 'North America',
  euic: 'Europe',
  europe: 'Europe',
  european: 'Europe',
  laic: 'Latin America',
  latinamerica: 'Latin America',
  latinamerican: 'Latin America',
  ocic: 'Oceania',
  oceania: 'Oceania',
};

/** Palabras que delatan un evento comunitario aunque el nombre mencione "Regional" o "Worlds". */
const NO_OFICIAL =
  /\b(prep|practice|road to|warm ?up|mock|side ?event|lcq|last chance|league|grassroots|cup|tour|weekly|online|qualifiers?|qualification|invitational|ladder|report|celebration|watch|party|after|post|pre|challenge|series|arena|club|showdown|bo3|bo1|swiss)\b/;

/** El nombre declara un evento comunitario (prep, liga, tour, LCQ…). */
export const isCommunityName = (nombre: string) =>
  NO_OFICIAL.test(stripAccents(nombre).toLowerCase());

/** Palabras de relleno que no forman parte del lugar. */
const RELLENO = new Set([
  'pokemon',
  'vgc',
  'vg',
  'video',
  'game',
  'games',
  'championship',
  'championships',
  'the',
  'of',
  'day',
  'masters',
  'seniors',
  'senior',
  'juniors',
  'junior',
  'regional',
  'regionals',
  'international',
  'internationals',
  'special',
  'event',
  'events',
  'spe',
  'world',
  'worlds',
  'ic',
  'naic',
  'euic',
  'laic',
  'ocic',
  'and',
  'y',
  'national',
  'nationals',
  'nats',
  'pjcs',
  'main',
  'stage',
  'final',
  'finals',
]);

const ROMANOS: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8 };
const aRomano = (n: number) => Object.entries(ROMANOS).find(([, v]) => v === n)?.[0].toUpperCase() ?? String(n);

/**
 * Reconoce un evento oficial de Play! Pokémon a partir de su nombre y fecha.
 * Devuelve null si el nombre no es claramente un evento oficial (ante la duda, no se agrupa).
 */
export function parseOfficialEvent(nombre: string, fecha: string): EventoOficial | null {
  const limpio = cleanTournamentName(nombre);
  const bajo = stripAccents(limpio).toLowerCase();

  // Global Challenge: online por naturaleza, así que va antes del filtro de nombres comunitarios
  // («challenge», «online»). Se identifica por su número dentro de la temporada.
  const gc = /\bglobal\s+challenge\b\s*(?:#\s*(\d+)|\b(\d+)\b(?!\d)|\b(i{1,3}|iv|v|vi{0,3})\b)?/.exec(bajo);
  if (gc && !/\b(prep|practice|mock|road to|warm ?up|lcq|last chance)\b/.test(bajo)) {
    const anios = [...bajo.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => Number(m[0]));
    if (anios.some((a) => a !== seasonOf(fecha) && a !== Number(fecha.slice(0, 4)))) return null;
    const num = gc[1] ?? (gc[2] && !/^(19|20)\d{2}$/.test(gc[2]) ? gc[2] : undefined);
    const n = num ? Number(num) : gc[3] ? ROMANOS[gc[3]]! : 0;
    return { tipo: 'global', lugar: n ? aRomano(n) : '', lugarId: String(n), temporada: seasonOf(fecha) };
  }
  if (NO_OFICIAL.test(bajo)) return null;

  let tipo: TipoEventoOficial | null = null;
  if (/\bworld\s*championships?\b|\bworlds\b/.test(bajo)) tipo = 'worlds';
  else if (/\b(naic|euic|laic|ocic)\b|\binternationals?\b/.test(bajo)) tipo = 'international';
  else if (/\bnationals?\b|\bnational\s+championships?\b|\bnats\b|\bpjcs\b|\bjapan\s+championships?\b/.test(bajo)) tipo = 'nationals';
  else if (/\bregionals?\b/.test(bajo)) tipo = 'regional';
  else if (/\bspecial\s+(?:events?|championships?)\b|\bspe\b|\bspecial\s*(?:\d{4})?\s*$/.test(bajo))
    tipo = 'special';
  if (!tipo) return null;

  // Un año explícito en el nombre debe cuadrar con la fecha (año natural o de temporada).
  const anios = [...bajo.matchAll(/\b(19|20)\d{2}\b/g)].map((m) => Number(m[0]));
  const anioNatural = Number(fecha.slice(0, 4));
  if (anios.some((a) => a !== seasonOf(fecha) && a !== anioNatural)) return null;
  // Los Mundiales cierran la temporada y llevan el año en que se juegan: manda el del nombre.
  const temporada = tipo === 'worlds' ? (anios[0] ?? anioNatural) : seasonOf(fecha);

  // Lugar: lo que queda al quitar relleno, años y números de día.
  const palabras = limpio
    .replace(/[|()[\]{}:,·•–—_/\\]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => {
      const n = stripAccents(w)
        .toLowerCase()
        .replace(/[^a-z0-9'-]/g, '');
      return n && !RELLENO.has(n) && !/^\d+$/.test(n) && !/^(19|20)\d{2}$/.test(n);
    });

  if (tipo === 'worlds') {
    // "Worlds 2023 Yokohama": se admite la ciudad, pero no un nombre largo de evento comunitario.
    return palabras.length <= 3 ? { tipo, lugar: '', lugarId: '', temporada } : null;
  }
  if (tipo === 'international') {
    const codigo = /\b(naic|euic|laic|ocic)\b/.exec(bajo)?.[1];
    const region = REGIONES[codigo ?? toId(palabras.join(' '))];
    return region ? { tipo, lugar: region, lugarId: toId(region), temporada } : null;
  }
  // «PJCS» y «Japan Championships» son los Nacionales de Japón.
  if (tipo === 'nationals' && /\bpjcs\b/.test(bajo) && !palabras.length) return { tipo, lugar: 'Japan', lugarId: 'japan', temporada };
  if (palabras.length === 0 || palabras.length > 4) return null;
  const lugar = palabras
    .map((w, i) =>
      i > 0 && CONECTORES.has(w.toLowerCase())
        ? w.toLowerCase()
        : w === w.toLowerCase() || w === w.toUpperCase()
          ? capitalize(w)
          : w,
    )
    .join(' ');
  return { tipo, lugar, lugarId: toId(lugar), temporada };
}

/** Conectores que van en minúscula dentro de un topónimo ("Rio de Janeiro"). */
const CONECTORES = new Set(['de', 'da', 'do', 'dos', 'das', 'del', 'la', 'el', 'of', 'am', 'upon']);

const capitalize = (w: string) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase();

/** Nombre canónico de un evento oficial resuelto. */
export function officialEventName(ev: Pick<EventoOficial, 'tipo' | 'lugar' | 'temporada'>): string {
  switch (ev.tipo) {
    case 'worlds':
      return `Pokémon World Championships ${ev.temporada}`;
    case 'international':
      return `${ev.lugar} International ${ev.temporada}`;
    case 'nationals':
      return `${ev.lugar} Nationals ${ev.temporada}`;
    case 'global':
      return `Global Challenge${ev.lugar ? ` ${ev.lugar}` : ''} ${ev.temporada}`;
    case 'regional':
      return `${ev.lugar} Regional ${ev.temporada}`;
    case 'special':
      return `${ev.lugar} Special Event ${ev.temporada}`;
  }
}

/** Distancia de edición (Levenshtein) acotada: suficiente para erratas como "Monterry"/"Monterrey". */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

/**
 * Dos lugares son el mismo si coinciden o difieren en una errata (1 letra; 2 si el nombre es largo).
 * Los nombres cortos («US»/«UK», «Lima»/«Lyon», números de Global Challenge) deben coincidir exactos.
 */
export function samePlace(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5) return false;
  const max = Math.min(a.length, b.length) >= 8 ? 2 : 1;
  return Math.abs(a.length - b.length) <= max && editDistance(a, b) <= max;
}

/** Palabras que no distinguen un torneo de otro (se ignoran al comparar nombres). */
const PALABRAS_COMUNES = new Set([
  ...RELLENO,
  'champions',
  'tour',
  'tournament',
  'cup',
  'weekly',
  'series',
  'reg',
  'regulation',
  'prize',
  'prizes',
  'usd',
  'eur',
  'pool',
  'cash',
  'shiny',
  'for',
  'to',
  'st',
  'nd',
  'rd',
  'th',
  'bo3',
  'bo1',
  'de',
  'la',
  'el',
  'del',
  'en',
  'con',
  'first',
  '1st',
  'winner',
  'legendary',
  'open',
  'battle',
  'battles',
  'doubles',
  'ma',
  'mb',
  'mc',
  'md',
  'sv',
  'svi',
  'svh',
  'svg',
  'svf',
  'sve',
]);

/** Palabras distintivas de un nombre de torneo ("crown", "fight", "talons"…). */
export function significantTokens(nombre: string): Set<string> {
  const words = stripAccents(nombre)
    .toLowerCase()
    .replace(/[^a-z0-9#\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !/^#?\d+$/.test(w) && !PALABRAS_COMUNES.has(w));
  return new Set(words);
}

/** Números de edición ("#74", "Tour 25") presentes en un nombre de torneo. */
export function editionNumbers(nombre: string): Set<number> {
  const out = new Set<number>();
  for (const m of nombre.matchAll(
    /#\s*(\d{1,4})\b|\b(?:tour|cup|weekly|series|challenge|night|club|arena|league)\s+(\d{1,4})\b/gi,
  )) {
    out.add(Number(m[1] ?? m[2]));
  }
  return out;
}

/** Dos nombres pueden ser el mismo torneo: comparten una palabra distintiva y no tienen ediciones distintas. */
export function namesCompatible(a: string, b: string): boolean {
  const na = editionNumbers(a);
  const nb = editionNumbers(b);
  if (na.size && nb.size && ![...na].some((n) => nb.has(n))) return false;
  const ta = significantTokens(a);
  for (const t of significantTokens(b)) if (ta.has(t)) return true;
  return false;
}

/**
 * Dos torneos están PROBADAMENTE separados si una misma fuente los lista con identificadores
 * externos distintos (Limitless o pokedata nunca publican un mismo evento dos veces).
 */
export function provenDistinct(a: Map<string, Set<string>>, b: Map<string, Set<string>>): boolean {
  for (const [fuente, idsA] of a) {
    const idsB = b.get(fuente);
    if (!idsB || idsA.size === 0 || idsB.size === 0) continue;
    if (![...idsA].some((id) => idsB.has(id))) return true;
  }
  return false;
}

export interface ResolucionEventos {
  /** Id de torneo final de cada candidato (mismo orden que la entrada). */
  ids: string[];
  /** Nombre a mostrar de los torneos resueltos (eventos oficiales y torneos fusionados). */
  nombres: Map<string, string>;
  /** Pares de torneos fusionados por evidencia de resultados (para auditoría). */
  fusiones: { de: string; en: string; resultados: number }[];
}

export interface ResolveOptions {
  alias: AliasConfig;
  /** Ids iniciales (p. ej. de assignTournamentIds) para los torneos que no son oficiales. */
  baseIds: string[];
  /** Orden de confianza de las fuentes para elegir la grafía del lugar de un evento oficial. */
  rankFuente: (fuente: string) => number;
  /** Días de margen entre fuentes para el mismo evento (primer día frente a último día). */
  dias?: number;
}

/**
 * Asigna a cada candidato el id de su evento real, uniendo las variantes de un mismo torneo.
 */
export function resolveEvents(
  candidatos: CandidatoEquipo[],
  opts: ResolveOptions,
): ResolucionEventos {
  const dias = opts.dias ?? 3;
  const ids = [...opts.baseIds];
  const nombres = new Map<string, string>();

  // --- 1) Eventos oficiales: tipo + lugar (con erratas) + temporada + cercanía de fechas ---
  // Un torneo marcado como online nunca es un evento oficial presencial, aunque se llame
  // «VGC 2024: Pittsburgh Regionals!» (simulacros y torneos de práctica con el nombre del Regional).
  // Los Global Challenges sí son oficiales y online.
  const oficiales = candidatos.map((c) => {
    if (opts.alias.torneos[toId(cleanTournamentName(c.torneo.nombre))] || opts.alias.torneos[toId(c.torneo.nombre)]) return null;
    const ev = parseOfficialEvent(c.torneo.nombre, c.torneo.fecha);
    return ev && (c.torneo.online !== true || ev.tipo === 'global') ? ev : null;
  });
  const porTipo = new Map<string, number[]>();
  oficiales.forEach((ev, i) => {
    if (!ev) return;
    const k = `${ev.tipo}|${ev.temporada}`;
    porTipo.set(k, [...(porTipo.get(k) ?? []), i]);
  });
  const usados = new Set<string>();
  for (const idxs of porTipo.values()) {
    const tipo = oficiales[idxs[0]!]!.tipo;
    // Agrupamiento por enlace simple. Hay UN Mundial por temporada (ni lugar ni fecha cuentan) y un
    // Internacional por región, unos Nacionales por país y un Global Challenge por número (la fecha no
    // cuenta: VGCPastes fecha los equipos el día que se comparten, a veces semanas después). Regionales y
    // Special Events: misma ciudad (o errata) y fechas a ≤ 45 días; dos eventos de la misma ciudad que
    // una fuente publica con ids distintos nunca se unen.
    const porTemporada = tipo === 'international' || tipo === 'nationals' || tipo === 'global';
    const clusters: number[][] = [];
    for (const i of [...idxs].sort((a, b) =>
      candidatos[a]!.torneo.fecha.localeCompare(candidatos[b]!.torneo.fecha),
    )) {
      const ev = oficiales[i]!;
      const t = Date.parse(candidatos[i]!.torneo.fecha);
      const c = candidatos[i]!;
      // Una misma fuente nunca publica un evento dos veces: dos ids externos suyos son dos eventos
      // distintos (dos Regionales o Special Events del mismo fin de semana en la misma ciudad, un torneo
      // online y uno presencial…). En los Mundiales, uno por temporada, lo resuelve la fusión de listas.
      const distinto = (j: number) =>
        tipo !== 'worlds' &&
        candidatos[j]!.fuente === c.fuente &&
        !!c.torneo.id_externo &&
        !!candidatos[j]!.torneo.id_externo &&
        candidatos[j]!.torneo.id_externo !== c.torneo.id_externo;
      const hit = clusters.find(
        (cl) =>
          !cl.some(distinto) &&
          cl.some(
            (j) =>
              tipo === 'worlds' ||
              (porTemporada
                ? samePlace(oficiales[j]!.lugarId, ev.lugarId)
                : samePlace(oficiales[j]!.lugarId, ev.lugarId) && Math.abs(Date.parse(candidatos[j]!.torneo.fecha) - t) <= DIAS_OFICIAL * DAY_MS),
          ),
      );
      if (hit) hit.push(i);
      else clusters.push([i]);
    }
    for (const cl of clusters) {
      // Grafía del lugar: la de la fuente más fiable; a igualdad, la más repetida.
      const votos = new Map<string, { n: number; rank: number }>();
      for (const i of cl) {
        const l = oficiales[i]!.lugar;
        const v = votos.get(l) ?? { n: 0, rank: Infinity };
        votos.set(l, {
          n: v.n + 1,
          rank: Math.min(v.rank, opts.rankFuente(candidatos[i]!.fuente)),
        });
      }
      const elegido = [...votos].sort(
        (a, b) => a[1].rank - b[1].rank || b[1].n - a[1].n || a[0].localeCompare(b[0]),
      )[0]![0];
      // Si otra fuente escribe el mismo lugar con tildes ("Gdańsk" frente a "Gdansk"), se prefiere esa grafía.
      const lugar =
        [...votos.keys()].find((l) => l !== elegido && stripAccents(l) === elegido) ?? elegido;
      const nombre = officialEventName({ tipo, lugar, temporada: oficiales[cl[0]!]!.temporada });
      let id = slugify(nombre);
      // La misma ciudad puede repetir evento en una temporada: se distingue por fecha.
      if (usados.has(id)) id = `${id}-${candidatos[cl[0]!]!.torneo.fecha}`;
      usados.add(id);
      nombres.set(id, nombre);
      for (const i of cl) ids[i] = id;
    }
  }

  // --- 2) Evidencia de resultados compartidos entre torneos cercanos ---
  interface InfoTorneo {
    idsExternos: Map<string, Set<string>>;
    nombre: string;
    oficial: boolean;
    conIdExterno: boolean;
    /** Modalidades declaradas por las fuentes (true = online, false = presencial). */
    modalidad: Set<boolean>;
    n: number;
  }
  const info = new Map<string, InfoTorneo>();
  candidatos.forEach((c, i) => {
    const id = ids[i]!;
    const inf = info.get(id) ?? {
      idsExternos: new Map(),
      nombre: c.torneo.nombre,
      oficial: nombres.has(id),
      conIdExterno: false,
      modalidad: new Set<boolean>(),
      n: 0,
    };
    if (typeof c.torneo.online === 'boolean') inf.modalidad.add(c.torneo.online);
    if (c.torneo.id_externo) {
      inf.idsExternos.set(
        c.fuente,
        new Set([...(inf.idsExternos.get(c.fuente) ?? []), c.torneo.id_externo]),
      );
      inf.conIdExterno = true;
    }
    inf.n++;
    info.set(id, inf);
  });

  const resultados = new Map<string, { id: string; t: number }[]>();
  candidatos.forEach((c, i) => {
    // La división no cuenta: algunas fuentes no la indican y nadie juega dos divisiones a la vez.
    const k = `${normalizePlayer(c.jugador, opts.alias)}|${identityFingerprint(c.pokemon)}`;
    const list = resultados.get(k) ?? [];
    if (!list.some((r) => r.id === ids[i]))
      list.push({ id: ids[i]!, t: Date.parse(c.torneo.fecha) });
    resultados.set(k, list);
  });
  const evidencia = new Map<string, number>();
  for (const list of resultados.values()) {
    if (list.length < 2) continue;
    for (let a = 0; a < list.length; a++)
      for (let b = a + 1; b < list.length; b++) {
        const x = list[a]!;
        const y = list[b]!;
        if (Math.abs(x.t - y.t) > dias * DAY_MS) continue;
        const [p, q] = [x.id, y.id].sort() as [string, string];
        evidencia.set(`${p}\n${q}`, (evidencia.get(`${p}\n${q}`) ?? 0) + 1);
      }
  }

  // Union-find de torneos con evidencia suficiente.
  const padre = new Map<string, string>();
  const raiz = (x: string): string => {
    let r = x;
    while (padre.has(r)) r = padre.get(r)!;
    return r;
  };
  // Un torneo "ancla" da su id y nombre al grupo: oficial > con id externo > más equipos > id.
  const mejor = (a: string, b: string) => {
    const ia = info.get(a)!;
    const ib = info.get(b)!;
    const score = (x: InfoTorneo) => (x.oficial ? 4 : 0) + (x.conIdExterno ? 2 : 0);
    return score(ia) - score(ib) || ia.n - ib.n || b.localeCompare(a);
  };
  const fusiones: ResolucionEventos['fusiones'] = [];
  for (const [par, n] of [...evidencia].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) {
    const [p, q] = par.split('\n') as [string, string];
    const rp = raiz(p);
    const rq = raiz(q);
    if (rp === rq) continue;
    const ip = info.get(rp)!;
    const iq = info.get(rq)!;
    // Dos eventos oficiales distintos nunca se unen por evidencia (p. ej. dos Regionales seguidas), y un
    // evento comunitario explícito ("Stuttgart Regional Prep") nunca se absorbe en uno oficial.
    if (ip.oficial && iq.oficial) continue;
    if ((ip.oficial || iq.oficial) && isCommunityName(ip.oficial ? iq.nombre : ip.nombre)) continue;
    if (provenDistinct(ip.idsExternos, iq.idsExternos)) continue;
    // Un torneo online y uno presencial nunca son el mismo evento.
    const modalidades = new Set([...ip.modalidad, ...iq.modalidad]);
    if (modalidades.size > 1 && ip.modalidad.size > 0 && iq.modalidad.size > 0) continue;
    if (!(
      n >= 2 ||
      namesCompatible(ip.nombre, iq.nombre) ||
      namesCompatible(info.get(p)!.nombre, info.get(q)!.nombre)
    ))
      continue;
    const [ancla, otro] = mejor(rp, rq) >= 0 ? [rp, rq] : [rq, rp];
    padre.set(otro, ancla);
    // El ancla hereda las pruebas de identidad del grupo.
    const ia = info.get(ancla)!;
    const io = info.get(otro)!;
    for (const [f, s] of io.idsExternos)
      ia.idsExternos.set(f, new Set([...(ia.idsExternos.get(f) ?? []), ...s]));
    ia.n += io.n;
    for (const m of io.modalidad) ia.modalidad.add(m);
    fusiones.push({ de: otro, en: ancla, resultados: n });
  }
  for (let i = 0; i < ids.length; i++) ids[i] = raiz(ids[i]!);
  for (const { en } of fusiones) {
    const r = raiz(en);
    if (!nombres.has(r)) nombres.set(r, info.get(r)!.nombre);
  }
  return { ids, nombres, fusiones };
}
