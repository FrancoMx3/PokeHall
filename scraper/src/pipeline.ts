import { resolveCompetitiveForms } from './competitive';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  CandidatoEquipoSchema,
  compileAlias,
  detectRegulation,
  editDistance,
  mergeWithAutoAlias,
  normalizeSpecies,
  toId,
  type AliasConfig,
  type CandidatoEquipo,
  type JuegoEntrada,
  type RegulacionEntrada,
  type DexLite,
  type Equipo,
  type FormatsConfig,
  type Jugador,
  type Revision,
  type Status,
  type StatusFuente,
  type Torneo,
} from '@pokehall/shared';
import { loadConfig, type Fuente, type LoadedConfig, type SheetFuente } from './config';
import { discover } from './discovery';
import { buildDexData, loadDex, toDexLite } from './dex';
import { readJson, writeJson, writeText } from './fsutil';
import { PoliteHttp, type FixtureRoute } from './http';
import { publishIndices } from './indices';
import { createLogger } from './log';
import { loadState, saveState, sourceState, type State } from './state';
import { syncSprites, SPRITES_CREDITS } from './sprites';
import { sendAlert } from './alerts';
import { loadPlayers } from './adapters/players';
import { runGoogleSheet } from './adapters/google-sheets-csv';
import { runLimitless } from './adapters/limitless';
import { runPokepaste } from './adapters/pokepaste';
import { runPokedata } from './adapters/pokedata';
import { runBulbapedia } from './adapters/bulbapedia';
import type { AdapterContext, AdapterResult } from './adapters/types';

export interface PipelineOptions {
  rootDir: string;
  /** Carpeta de config (alias, formatos, sitio). */
  configDir: string;
  sourcesFile?: string;
  dataDir: string;
  publicDataDir: string;
  spritesDir: string;
  fixtures?: { dir: string; routes: FixtureRoute[] } | null;
  downloadSprites?: boolean;
  env?: Record<string, string | undefined>;
  silent?: boolean;
  now?: () => Date;
}

export interface SourceStore {
  fuente: string;
  grupo: string;
  actualizado: string;
  candidatos: CandidatoEquipo[];
}

type Runner = (fuente: Fuente, ctx: AdapterContext) => Promise<AdapterResult>;

/** Registro de adaptadores por tipo. Añadir una fuente nueva = añadir aquí su función. */
export const ADAPTERS: Record<Fuente['tipo'], Runner> = {
  'google-sheets-csv': (f, ctx) =>
    runGoogleSheet(f as Extract<Fuente, { tipo: 'google-sheets-csv' }>, ctx),
  limitless: (f, ctx) => runLimitless(f as Extract<Fuente, { tipo: 'limitless' }>, ctx, ctx.now),
  pokedata: (f, ctx) => runPokedata(f as Extract<Fuente, { tipo: 'pokedata' }>, ctx),
  'bulbapedia-worlds': (f, ctx) =>
    runBulbapedia(f as Extract<Fuente, { tipo: 'bulbapedia-worlds' }>, ctx),
  pokepaste: (f, ctx) => runPokepaste(f as Extract<Fuente, { tipo: 'pokepaste' }>, ctx),
};

/**
 * Orden de ejecución: primero las fuentes primarias; Limitless antes que pokedata y Bulbapedia porque
 * alimenta el calendario de regulaciones que estas usan; al final los enriquecedores (PokéPaste).
 */
const ORDER: Record<Fuente['tipo'], number> = {
  'google-sheets-csv': 0,
  limitless: 1,
  pokedata: 2,
  'bulbapedia-worlds': 3,
  pokepaste: 4,
};

function candidateKey(c: CandidatoEquipo): string {
  return `${c.fuente}::${c.id_externo ?? ''}::${toId(c.torneo.nombre)}::${toId(c.jugador)}::${c.puesto}`;
}

/** Escribe un array JSON con un elemento por línea: diffs de Git legibles y archivos razonables. */
async function writeJsonLines(path: string, items: unknown[]) {
  await writeText(
    path,
    items.length ? `[\n${items.map((i) => JSON.stringify(i)).join(',\n')}\n]\n` : '[]\n',
  );
}

function validate(raw: unknown[]): { ok: CandidatoEquipo[]; invalid: string[] } {
  const ok: CandidatoEquipo[] = [];
  const invalid: string[] = [];
  for (const item of raw) {
    const r = CandidatoEquipoSchema.safeParse(item);
    if (r.success) ok.push(r.data);
    else {
      const issue = r.error.issues[0];
      const ref =
        (item as { id_externo?: string; jugador?: string })?.id_externo ??
        (item as { jugador?: string })?.jugador ??
        '?';
      invalid.push(`${ref}: ${issue?.path.join('.')} ${issue?.message}`);
    }
  }
  return { ok, invalid };
}

export async function runPipeline(opts: PipelineOptions) {
  const started = Date.now();
  const now = opts.now?.() ?? new Date();
  const log = createLogger('pokehall', opts.silent);
  const env = opts.env ?? process.env;
  const hoy = now.toISOString().slice(0, 10);
  // Regulaciones y pestañas registradas por el autodescubrimiento en ejecuciones anteriores.
  const detectadasPath = {
    regulaciones: join(opts.dataDir, 'regulaciones-detectadas.json'),
    fuentes: join(opts.dataDir, 'fuentes-detectadas.json'),
    juegos: join(opts.dataDir, 'juegos-detectados.json'),
  };
  const regulacionesDetectadas = await readJson<RegulacionEntrada[]>(
    detectadasPath.regulaciones,
    [],
  );
  const fuentesDetectadas = await readJson<SheetFuente[]>(detectadasPath.fuentes, []);
  const juegosDetectados = await readJson<JuegoEntrada[]>(detectadasPath.juegos, []);
  let config = await loadConfig(opts.configDir, opts.sourcesFile, {
    regulacionesDetectadas,
    juegosDetectados,
    fuentesDetectadas,
    hoy,
  });
  const paths = {
    state: join(opts.dataDir, 'state.json'),
    revisar: join(opts.dataDir, 'revisar.json'),
    fuentes: join(opts.dataDir, 'fuentes'),
    db: join(opts.dataDir, 'db'),
    dexCache: join(opts.dataDir, 'cache', 'showdown-dex.json'),
  };
  const state: State = await loadState(paths.state);
  const prevTorneos = await readJson<Torneo[]>(join(paths.db, 'torneos.json'), []);
  const prevEquipos = await readJson<Equipo[]>(join(paths.db, 'equipos.json'), []);
  const prevRevisar = await readJson<Revision[]>(paths.revisar, []);
  const prevStatus = await readJson<{ fuentes?: StatusFuente[] }>(
    join(opts.dataDir, 'status.json'),
    {},
  );

  const http = new PoliteHttp({
    userAgent: config.sources.userAgent,
    pausaMs: config.sources.pausaMs,
    log,
    fixtures: opts.fixtures,
  });
  const spriteHttp = new PoliteHttp({
    userAgent: config.sources.userAgent,
    pausaMs: 250,
    log,
    fixtures: opts.fixtures,
  });

  // 1) Pokédex de Showdown (formas, megapiedras, tipos) con caché de respaldo.
  const dexCache = await loadDex(http, paths.dexCache, log.child('dex'));
  const dex = dexCache ? toDexLite(dexCache) : null;

  // 1b) Autodescubrimiento: regulaciones nuevas en Limitless y pestañas nuevas en VGCPastes.
  const avisosDescubrimiento: string[] = [];
  let regsDetectadas = regulacionesDetectadas;
  if (config.sources.descubrimiento) {
    const d = await discover({
      http,
      formats: config.formats,
      fuentes: config.sources.fuentes,
      regulacionesPrevias: regulacionesDetectadas,
      juegosPrevios: juegosDetectados,
      fuentesPrevias: fuentesDetectadas,
      hoy,
      log: log.child('descubrimiento'),
    });
    if (d.avisos.length) {
      for (const a of d.avisos) log.info(a);
      avisosDescubrimiento.push(...d.avisos);
      await writeJson(detectadasPath.regulaciones, d.regulaciones, true);
      await writeJson(detectadasPath.fuentes, d.fuentes, true);
      if (d.juegos.length) await writeJson(detectadasPath.juegos, d.juegos, true);
      regsDetectadas = d.regulaciones;
      config = await loadConfig(opts.configDir, opts.sourcesFile, {
        regulacionesDetectadas: d.regulaciones,
        juegosDetectados: d.juegos,
        fuentesDetectadas: d.fuentes,
        hoy,
      });
    }
  }

  // 2) Perfiles de jugador: sus alias se suman a config/alias.json antes de fusionar.
  const statusFuentes: StatusFuente[] = [];
  let jugadoresSheet: Jugador[];
  try {
    const players = await loadPlayers(config, http, opts.rootDir, log.child('jugadores'));
    jugadoresSheet = players.jugadores;
    statusFuentes.push({
      fuente: 'jugadores',
      ok: true,
      omitida: false,
      revisados: jugadoresSheet.length,
      nuevos: 0,
      errores: [],
      avisos: players.avisos,
    });
  } catch (err) {
    // Si falla, se conservan los perfiles publicados en la ejecución anterior.
    jugadoresSheet = (await readJson<Jugador[]>(join(paths.db, 'jugadores.json'), [])).filter(
      (j) => !j.automatico,
    );
    statusFuentes.push({
      fuente: 'jugadores',
      ok: false,
      omitida: false,
      revisados: 0,
      nuevos: 0,
      errores: [(err as Error).message],
      avisos: ['Se conservan los perfiles anteriores'],
    });
  }
  const aliasJugadores = { ...(config.aliasRaw.jugadores ?? {}) };
  for (const j of jugadoresSheet) {
    aliasJugadores[j.nombre] ??= j.id;
    for (const a of j.alias) aliasJugadores[a] ??= j.id;
  }
  const alias = compileAlias({ ...config.aliasRaw, jugadores: aliasJugadores });
  const configConAlias: LoadedConfig = { ...config, alias };

  // 3) Fuentes de equipos. Cada una es independiente: si falla, se conserva su último dato bueno.
  const activas = config.sources.fuentes
    .filter((f) => f.activa)
    .sort((a, b) => ORDER[a.tipo] - ORDER[b.tipo]);
  const stores = new Map<string, SourceStore>();
  let torneosRevisados = 0;
  for (const fuente of activas) {
    const storePath = join(paths.fuentes, `${fuente.id}.json`);
    const prev = await readJson<SourceStore | null>(storePath, null);
    const st: StatusFuente = {
      fuente: fuente.id,
      ok: true,
      omitida: false,
      revisados: 0,
      nuevos: 0,
      errores: [],
      avisos: [],
    };
    statusFuentes.push(st);
    const runner = ADAPTERS[fuente.tipo];
    const flog = log.child(fuente.id);
    if (!runner) {
      st.omitida = true;
      st.avisos.push(`Adaptador "${fuente.tipo}" no disponible`);
      if (prev) stores.set(fuente.id, prev);
      continue;
    }
    try {
      const ctx: AdapterContext = {
        http,
        config: configConAlias,
        dex,
        log: flog,
        state,
        env,
        cacheDir: join(opts.dataDir, 'cache'),
        now,
        candidatosPrevios: [...stores.values()].flatMap((s) => s.candidatos),
      };
      const result = await runner(fuente, ctx);
      st.revisados = result.revisados;
      st.avisos.push(...result.avisos);
      torneosRevisados += result.torneosRevisados;
      if (result.omitida) {
        st.omitida = true;
        if (prev) stores.set(fuente.id, prev);
        flog.warn(result.avisos.join(' · ') || 'omitida');
        continue;
      }
      const { ok, invalid } = validate(result.candidatos);
      if (invalid.length)
        st.avisos.push(
          `${invalid.length} registro(s) inválido(s): ${invalid.slice(0, 5).join(' | ')}`,
        );
      if (result.candidatos.length > 0 && ok.length < result.candidatos.length * 0.5) {
        throw new Error(
          `Validación fallida: ${invalid.length}/${result.candidatos.length} registros inválidos`,
        );
      }
      const prevKeys = new Set((prev?.candidatos ?? []).map(candidateKey));
      const merged =
        result.modo === 'reemplazar'
          ? ok
          : [
              ...new Map(
                [...(prev?.candidatos ?? []), ...ok].map((c) => [candidateKey(c), c]),
              ).values(),
            ];
      st.nuevos = merged.filter((c) => !prevKeys.has(candidateKey(c))).length;
      const store: SourceStore = {
        fuente: fuente.id,
        grupo: fuente.grupo,
        actualizado: now.toISOString(),
        candidatos: merged,
      };
      stores.set(fuente.id, store);
      await writeJson(storePath, store, false);
      const sst = sourceState(state, fuente.id);
      for (const id of result.procesados ?? []) sst.procesados[id] = now.toISOString().slice(0, 10);
      if (result.cursores) sst.cursores = { ...sst.cursores, ...result.cursores };
      sst.actualizado = now.toISOString();
      flog.info(
        `${ok.length} equipos válidos (${st.nuevos} nuevos) de ${result.revisados} registros`,
      );
    } catch (err) {
      st.ok = false;
      st.errores.push((err as Error).message);
      flog.error(`${(err as Error).message} — se conserva el último dato bueno`);
      if (prev) stores.set(fuente.id, prev);
    }
  }

  // 4) Deduplicación y fusión de todas las fuentes.
  const candidatos = [...stores.values()].flatMap((s) => s.candidatos);
  const corregidos = applyRegulationFromName(candidatos, config.formats);
  if (corregidos)
    log.info(`${corregidos} equipo(s) con la regulación corregida según el nombre del torneo`);
  const especiesCorregidas = dex ? applySpeciesAliases(candidatos, alias, dex) : 0;
  if (especiesCorregidas)
    log.info(`${especiesCorregidas} Pokémon renombrado(s) con alias de config/alias.json`);
  // Una regulación detectada «empieza» el día en que se detectó; si las fuentes que la declaran
  // explícitamente (Limitless, pestañas de VGCPastes) tienen torneos anteriores, se adelanta a esa fecha
  // para que los eventos oficiales (que se asignan por fecha) caigan en ella desde la próxima ejecución.
  const adelantadas = adjustDetectedStart(regsDetectadas, candidatos, config.sources.fuentes);
  if (adelantadas.length) {
    for (const a of adelantadas) log.info(a);
    await writeJson(detectadasPath.regulaciones, regsDetectadas, true);
  }
  // Fusión con alias de jugador detectados automáticamente (mismo resultado con dos nombres).
  const merged = mergeWithAutoAlias({ candidatos, alias, prioridad: config.prioridad });
  if (merged.aliasDetectados.length)
    log.info(
      `${merged.aliasDetectados.length} alias de jugador detectados y aplicados automáticamente`,
    );
  await writeJson(join(opts.dataDir, 'alias-detectados.json'), merged.aliasDetectados, true);
  const revisar = [...merged.revisar];
  for (const aviso of avisosDescubrimiento)
    revisar.push({
      tipo: 'regulacion_nueva',
      mensaje: `${aviso} Se recolecta ya; si quieres ajustar su nombre o fechas, escríbela en config/formats.json (ver docs/AÑADIR-FORMATOS.md).`,
      torneo_id: null,
      jugador: null,
      fuentes: [],
      detalle: {},
    });

  // Especies que no reconoce la Pokédex: o un Pokémon recién lanzado que Showdown aún no incluye, o una
  // errata de la fuente. Lo nuevo se publica como provisional (ver provisionalSpecies); lo demás se aparta.
  const provisionales = new Map<string, string>();
  if (dex) {
    resolveCompetitiveForms(merged.equipos, dex);
    const conocida = (especie: string) => Boolean(dex.species[toId(especie)]);
    for (const [id, nombre] of provisionalSpecies(merged.equipos, conocida))
      provisionales.set(id, nombre);
    const unknown = new Map<string, string[]>();
    for (const e of merged.equipos)
      for (const p of e.pokemon)
        if (!conocida(p.especie) && !provisionales.has(toId(p.especie)))
          unknown.set(p.especie, [...(unknown.get(p.especie) ?? []), e.torneo_id]);
    // Esos equipos no se publican (romperían búsquedas y estadísticas), pero el resto sí: una errata de
    // una fuente no debe bloquear la actualización de todo el sitio.
    if (unknown.size) {
      const antes = merged.equipos.length;
      merged.equipos = merged.equipos.filter((e) =>
        e.pokemon.every((p) => conocida(p.especie) || provisionales.has(toId(p.especie))),
      );
      log.warn(
        `${antes - merged.equipos.length} equipo(s) apartado(s) por especies desconocidas: ${[...unknown.keys()].join(', ')}`,
      );
    }
    const activos = new Set(merged.equipos.map((e) => e.torneo_id));
    merged.torneos = merged.torneos.filter((t) => activos.has(t.id));
    for (const [id, nombre] of provisionales) {
      const es = merged.equipos.filter((e) => e.pokemon.some((p) => toId(p.especie) === id));
      log.info(
        `Especie nueva aún sin datos en Showdown, publicada como provisional: ${nombre} (${es.length} equipos)`,
      );
      revisar.push({
        tipo: 'especie_nueva',
        mensaje: `Pokémon nuevo «${nombre}»: aparece en ${es.length} equipos pero Pokémon Showdown aún no lo tiene. Se publica ya (sin tipos ni sprite propio) y se completa solo cuando Showdown lo añada. Si fuera una errata, añade el alias en config/alias.json → pokemon.`,
        torneo_id: es[0]?.torneo_id ?? null,
        jugador: null,
        fuentes: [],
        detalle: { especie: nombre, torneos: [...new Set(es.map((e) => e.torneo_id))].slice(0, 5) },
      });
    }
    for (const [especie, torneos] of unknown)
      revisar.push({
        tipo: 'especie_desconocida',
        mensaje: `Especie desconocida "${especie}" (${torneos.length} equipo/s, no publicados). Si es una errata, añade el alias en config/alias.json → pokemon y se publicarán en la siguiente ejecución.`,
        torneo_id: torneos[0] ?? null,
        jugador: null,
        fuentes: [],
        detalle: { especie, torneos: [...new Set(torneos)].slice(0, 5) },
      });
  }

  // 5) Jugadores: perfiles del Sheet + perfiles automáticos para el resto.
  const jugadores = new Map(jugadoresSheet.map((j) => [j.id, j]));
  const porJugador = new Map<string, Equipo[]>();
  for (const e of merged.equipos)
    porJugador.set(e.jugador_id, [...(porJugador.get(e.jugador_id) ?? []), e]);
  for (const [id, es] of porJugador) {
    const sorted = [...es].sort((a, b) => b.fecha.localeCompare(a.fecha));
    if (!jugadores.has(id)) {
      jugadores.set(id, {
        id,
        nombre: sorted[0]!.jugador_nombre,
        alias: [...new Set(es.map((e) => e.jugador_nombre))].filter(
          (n) => n !== sorted[0]!.jugador_nombre,
        ),
        pais: sorted.find((e) => e.pais)?.pais ?? null,
        division: sorted[0]!.division,
        redes: {},
        oculto: false,
        automatico: true,
      });
      // Posible homónimo: el mismo nombre aparece con países distintos.
      const paises = [...new Set(es.map((e) => e.pais).filter(Boolean))];
      if (paises.length > 1)
        revisar.push({
          tipo: 'posible_homonimo',
          mensaje: `"${sorted[0]!.jugador_nombre}" aparece con países distintos (${paises.join(', ')}): ¿son la misma persona?`,
          torneo_id: null,
          jugador: sorted[0]!.jugador_nombre,
          fuentes: [...new Set(es.flatMap((e) => e.fuentes.map((f) => f.fuente)))],
          detalle: { paises, equipos: es.map((e) => e.id) },
        });
    }
  }
  const jugadoresList = [...jugadores.values()].sort((a, b) => a.id.localeCompare(b.id));

  // 6) Sprites + subconjunto de la Pokédex.
  const speciesNames = new Set(merged.equipos.flatMap((e) => e.pokemon.map((p) => p.especie)));
  const moveNames = new Set(merged.equipos.flatMap((e) => e.pokemon.flatMap((p) => p.movimientos)));
  const sprites = await syncSprites({
    http: spriteHttp,
    dex: dexCache,
    species: speciesNames,
    dir: opts.spritesDir,
    state,
    log: log.child('sprites'),
    enabled: opts.downloadSprites ?? true,
  });
  await writeText(join(opts.spritesDir, 'CREDITOS.txt'), SPRITES_CREDITS);
  const dexData = buildDexData(dexCache, speciesNames, moveNames, sprites.map, provisionales);

  // 7) Base de datos versionada en Git.
  await writeJsonLines(join(paths.db, 'torneos.json'), merged.torneos);
  await writeJsonLines(join(paths.db, 'equipos.json'), merged.equipos);
  await writeJsonLines(join(paths.db, 'jugadores.json'), jugadoresList);
  await writeJson(paths.revisar, revisar, true);

  // 8) Estado y publicación.
  const prevTorneoIds = new Set(prevTorneos.map((t) => t.id));
  const prevEquipoIds = new Set(prevEquipos.map((e) => e.id));
  const status: Status = {
    fecha: now.toISOString(),
    duracion_ms: Date.now() - started,
    torneos_revisados: torneosRevisados,
    torneos_nuevos: merged.torneos.filter((t) => !prevTorneoIds.has(t.id)).length,
    equipos_nuevos: merged.equipos.filter((e) => !prevEquipoIds.has(e.id)).length,
    totales: {
      torneos: merged.torneos.length,
      equipos: merged.equipos.length,
      jugadores: jugadoresList.length,
    },
    revisar: revisar.length,
    fuentes: statusFuentes,
  };
  const published = await publishIndices(opts.publicDataDir, {
    torneos: merged.torneos,
    equipos: merged.equipos,
    jugadores: jugadoresList,
    formats: config.formats,
    dex: dexData,
    status,
    generado: now.toISOString(),
  });
  await writeJson(join(opts.dataDir, 'status.json'), status, true);
  state.ultima_ejecucion = now.toISOString();
  await saveState(paths.state, state);

  // 9) Alertas: errores de fuentes o casos nuevos para revisar.
  const prevKeys = new Set(prevRevisar.map((r) => r.mensaje));
  await sendAlert({
    webhook: env.ALERT_WEBHOOK_URL,
    fuentes: statusFuentes,
    fuentesPrevias: prevStatus.fuentes ?? [],
    nuevosRevisar: revisar.filter((r) => !prevKeys.has(r.mensaje)),
    totalRevisar: revisar.length,
    siteUrl: config.site.siteUrl,
    repoUrl: config.site.repoUrl,
    log,
  });

  log.info(
    `Listo: ${merged.torneos.length} torneos, ${merged.equipos.length} equipos, ${jugadoresList.length} jugadores, ` +
      `${revisar.length} por revisar, ${published.archivos} archivos publicados (${http.requests} peticiones)`,
  );
  return {
    status,
    revisar,
    equipos: merged.equipos,
    torneos: merged.torneos,
    jugadores: jugadoresList,
  };
}

/** Lee el índice de rutas de fixtures (scraper/fixtures/http/index.json). */
export async function loadFixtureRoutes(
  dir: string,
): Promise<{ dir: string; routes: FixtureRoute[] }> {
  const routes = JSON.parse(await readFile(join(dir, 'index.json'), 'utf8')) as FixtureRoute[];
  return { dir, routes };
}

/**
 * Vuelve a normalizar las especies que la Pokédex no reconoce («Shadow Rider Calyrex» de Limitless), para
 * que un alias nuevo de config/alias.json se aplique también a lo ya guardado. Sin esto, el mismo equipo
 * tendría distinta huella según la fuente. Devuelve cuántos Pokémon cambiaron.
 */
export function applySpeciesAliases(
  candidatos: CandidatoEquipo[],
  alias: AliasConfig,
  dex: DexLite,
): number {
  let n = 0;
  const repetidas = new Map<string, Set<string>>();
  for (const c of candidatos)
    for (const p of c.pokemon) {
      const id = toId(p.especie);
      if (!dex.species[id])
        repetidas.set(id, (repetidas.get(id) ?? new Set()).add(c.torneo?.nombre ?? ''));
    }
  for (const c of candidatos)
    for (const p of c.pokemon) {
      let norm = normalizeSpecies(p.especie, { alias, dex, item: p.objeto });
      if (!dex.species[toId(norm.display)]) {
        // Errata evidente de la fuente («Pellipper»): la especie de la Pokédex más parecida, si es única.
        if ((repetidas.get(toId(p.especie))?.size ?? 0) > 1 || /-Mega\b/i.test(p.especie)) continue;
        const parecida = closestSpecies(norm.display, dex);
        if (!parecida) continue;
        norm = normalizeSpecies(parecida, { alias, dex, item: p.objeto });
      }
      if (p.especie === norm.display && p.especie_id === norm.id && p.forma === norm.forma)
        continue;
      p.especie = norm.display;
      p.especie_id = norm.id;
      p.forma = norm.forma;
      n++;
    }
  return n;
}

/**
 * Especie de la Pokédex más parecida a un nombre con errata: distancia de edición ≤ 1 (≤ 2 si el
 * nombre tiene 7 letras o más) y sin empate, para no adivinar entre dos candidatas.
 */
/**
 * Adelanta el inicio de las regulaciones detectadas a su primer torneo en una fuente que declara la
 * regulación explícitamente. Modifica la lista y devuelve los avisos.
 */
export function adjustDetectedStart(
  regs: RegulacionEntrada[],
  candidatos: CandidatoEquipo[],
  fuentes: Fuente[],
): string[] {
  const explicitas = new Set(
    fuentes.flatMap((f) =>
      f.tipo === 'limitless' || (f.tipo === 'google-sheets-csv' && f.regulacion) ? [f.grupo] : [],
    ),
  );
  const avisos: string[] = [];
  for (const r of regs) {
    const fechas = candidatos
      .filter((c) => c.torneo.regulacion === r.id && explicitas.has(c.fuente))
      .map((c) => c.torneo.fecha)
      .sort();
    const primera = fechas[0];
    if (primera && (!r.desde || primera < r.desde)) {
      avisos.push(
        `${r.id.toUpperCase()}: inicio adelantado de ${r.desde ?? '?'} a ${primera} (primer torneo conocido)`,
      );
      r.desde = primera;
    }
  }
  return avisos;
}

export function closestSpecies(nombre: string, dex: DexLite): string | null {
  const id = toId(nombre);
  if (id.length < 4) return null;
  const max = id.length >= 7 ? 2 : 1;
  let mejor: { name: string; d: number } | null = null;
  let empate = false;
  for (const [k, entry] of Object.entries(dex.species)) {
    if (Math.abs(k.length - id.length) > max) continue;
    // «Raichu-Mega-Z» no es una errata de «Raichu-Mega-Y»: es otra forma (una mega nueva).
    if (otraForma(nombre, entry.name)) continue;
    const d = editDistance(id, k);
    if (d > max) continue;
    if (!mejor || d < mejor.d) {
      mejor = { name: entry.name, d };
      empate = false;
    } else if (d === mejor.d && entry.name !== mejor.name) empate = true;
  }
  return mejor && !empate ? mejor.name : null;
}

/**
 * Dos nombres de la misma especie que solo difieren en un fragmento de una o dos letras («Mega-Y» y
 * «Mega-Z», «Mega-X»): son formas distintas, no una errata.
 */
export function otraForma(a: string, b: string): boolean {
  const ta = a.toLowerCase().split(/[-\s]+/);
  const tb = b.toLowerCase().split(/[-\s]+/);
  if (ta.length < 2 || ta.length !== tb.length || ta[0] !== tb[0]) return false;
  const distintos = ta.map((t, i) => [t, tb[i]!] as const).filter(([x, y]) => x !== y);
  return distintos.length === 1 && distintos[0]![0].length <= 2 && distintos[0]![1].length <= 2;
}

/**
 * Especies que la Pokédex de Showdown aún no conoce pero que casi seguro son reales (un Pokémon o una
 * mega recién lanzados): las llevan al menos 2 jugadores distintos en al menos 2 torneos distintos. Una
 * errata de una fuente no se repite así (y las evidentes ya las corrige closestSpecies). Se publican
 * como provisionales y, en cuanto Showdown las añade, pasan a ser normales sin hacer nada.
 */
export function provisionalSpecies(
  equipos: Equipo[],
  conocida: (especie: string) => boolean,
): Map<string, string> {
  const vistas = new Map<
    string,
    { nombre: string; jugadores: Set<string>; torneos: Set<string> }
  >();
  for (const e of equipos)
    for (const p of e.pokemon) {
      if (conocida(p.especie)) continue;
      const id = toId(p.especie);
      if (!id) continue;
      const v = vistas.get(id) ?? { nombre: p.especie, jugadores: new Set(), torneos: new Set() };
      v.jugadores.add(e.jugador_id);
      v.torneos.add(e.torneo_id);
      vistas.set(id, v);
    }
  return new Map(
    [...vistas]
      .filter(([, v]) => v.jugadores.size >= 2 && v.torneos.size >= 2)
      .map(([id, v]) => [id, v.nombre]),
  );
}

/**
 * Una regulación explícita en el nombre del torneo ("Sheep Cup [Reg M-D]") manda sobre la que trae
 * la fuente: hay organizadores que dejan el formato anterior en Limitless. Se aplica también a lo ya
 * guardado, así que corrige datos antiguos sin volver a descargarlos.
 */
export function applyRegulationFromName(
  candidatos: CandidatoEquipo[],
  formats: FormatsConfig,
): number {
  let n = 0;
  for (const c of candidatos) {
    const reg = detectRegulation(c.torneo.nombre, formats, c.torneo.fecha);
    if (reg && reg.id !== c.torneo.regulacion) {
      c.torneo = { ...c.torneo, regulacion: reg.id, formato: reg.formato };
      n++;
    }
  }
  return n;
}
