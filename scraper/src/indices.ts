import { join } from 'node:path';
import {
  computeMetaStats,
  toId,
  DATA_VERSION,
  toRef,
  topSpecies,
  type DexData,
  type Equipo,
  type FormatsConfig,
  type IndiceEspecie,
  type IndiceJugador,
  type IndiceTorneo,
  type Jugador,
  type JugadorDetalle,
  type JugadorResumen,
  type Manifest,
  type Recientes,
  type Status,
  type Torneo,
  type TorneoDetalle,
  type TorneoResumen,
} from '@pokehall/shared';
import { pruneDir, writeJson } from './fsutil';

export interface PublishInput {
  torneos: Torneo[];
  equipos: Equipo[];
  jugadores: Jugador[];
  formats: FormatsConfig;
  dex: DexData;
  status: Status;
  generado: string;
}

export const OCULTO_ID = 'oculto';

/**
 * Aplica las reglas de privacidad antes de publicar:
 * - oculto=TRUE: el nombre se sustituye y no hay enlace a perfil.
 * - Junior/Senior: se muestra el nombre del resultado público, pero sin perfil ni redes.
 */
export function sanitizeTeams(equipos: Equipo[], jugadores: Map<string, Jugador>): Equipo[] {
  return equipos.map((e) => {
    const j = jugadores.get(e.jugador_id);
    if (j?.oculto)
      return {
        ...e,
        jugador_id: OCULTO_ID,
        jugador_nombre: 'Jugador oculto',
        pais: null,
        fuentes: e.fuentes.map(({ fuente }) => ({ fuente })),
        pokepaste_url: null,
        reporte_url: null,
        descripcion: null,
        codigo_alquiler: null,
        pokemon: e.pokemon.map((p) => ({ ...p, apodo: null })),
      };
    if (e.division !== 'masters' || (j && j.division !== 'masters'))
      return {
        ...e,
        pokepaste_url: null,
        reporte_url: null,
        descripcion: null,
        codigo_alquiler: null,
        fuentes: e.fuentes.map(({ fuente }) => ({ fuente })),
        pokemon: e.pokemon.map((p) => ({ ...p, apodo: null })),
      };
    return e;
  });
}

function resumenJugador(j: Jugador, equipos: Equipo[]): JugadorResumen {
  const sorted = [...equipos].sort((a, b) => b.fecha.localeCompare(a.fecha));
  return {
    id: j.id,
    nombre: j.nombre,
    pais: j.pais,
    division: j.division,
    perfil: j.division === 'masters' && !j.oculto,
    titulos: equipos.filter((e) => e.puesto === 1).length,
    podios: equipos.filter((e) => e.puesto <= 2).length,
    top5: equipos.length,
    mejor: Math.min(...equipos.map((e) => e.puesto), 5),
    regulaciones: [...new Set(sorted.map((e) => e.regulacion))],
    ultimo: sorted[0]?.fecha ?? '',
    especies_top: topSpecies(equipos, 3).map((s) => s.especie),
    por_reg: Object.fromEntries(
      [...groupBy(equipos, (e) => e.regulacion)].map(([reg, es]) => [
        reg,
        [
          es.filter((e) => e.puesto === 1).length,
          es.filter((e) => e.puesto <= 2).length,
          es.length,
        ] as [number, number, number],
      ]),
    ),
  };
}

function resumenTorneo(t: Torneo, equipos: Equipo[]): TorneoResumen {
  const champ =
    equipos.filter((e) => e.puesto === 1 && e.division === 'masters')[0] ??
    equipos.find((e) => e.puesto === 1);
  return {
    id: t.id,
    nombre: t.nombre,
    fecha: t.fecha,
    formato: t.formato,
    regulacion: t.regulacion,
    jugadores: t.jugadores,
    fuente_url: t.fuente_url,
    fuentes: [...new Set(t.fuentes.map((f) => f.fuente))],
    equipos: equipos.length,
    campeon: champ
      ? {
          jugador_id: champ.jugador_id,
          jugador_nombre: champ.jugador_nombre,
          especies: champ.pokemon.map((p) => p.especie),
        }
      : null,
  };
}

function groupBy<T>(list: T[], key: (x: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const x of list) {
    const k = key(x);
    const arr = m.get(k);
    if (arr) arr.push(x);
    else m.set(k, [x]);
  }
  return m;
}

/**
 * Escribe todos los índices en web/public/data/, divididos en archivos pequeños:
 * la web carga solo la regulación que se consulta y el bot lee índices de pocos KB.
 */
export async function publishIndices(
  outDir: string,
  input: PublishInput,
): Promise<{ archivos: number }> {
  let archivos = 0;
  const w = async (rel: string, data: unknown) => {
    await writeJson(join(outDir, rel), data);
    archivos++;
  };
  const jugadoresById = new Map(input.jugadores.map((j) => [j.id, j]));
  const equipos = sanitizeTeams(input.equipos, jugadoresById);
  const torneoById = new Map(input.torneos.map((t) => [t.id, t]));
  const nombreTorneo = (id: string) => torneoById.get(id)?.nombre ?? id;
  const porReg = groupBy(equipos, (e) => e.regulacion);
  const porTorneo = groupBy(equipos, (e) => e.torneo_id);
  const porJugador = groupBy(
    equipos.filter((e) => e.jugador_id !== OCULTO_ID),
    (e) => e.jugador_id,
  );

  // --- Manifest ---
  const regulaciones = input.formats.regulaciones.map((r) => {
    const es = porReg.get(r.id) ?? [];
    return {
      ...r,
      equipos: es.length,
      torneos: new Set(es.map((e) => e.torneo_id)).size,
      ultima_fecha: es.reduce<string | null>(
        (max, e) => (!max || e.fecha > max ? e.fecha : max),
        null,
      ),
      top: topSpecies(es, 3).map((x) => x.especie),
    };
  });
  // Juegos con al menos una regulación publicada, con sus totales.
  const juegos = [...input.formats.juegos]
    .sort((a, b) => a.orden - b.orden)
    .map((j) => {
      const regs = regulaciones.filter((r) => r.juego === j.id);
      const es = regs.flatMap((r) => porReg.get(r.id) ?? []);
      return {
        ...j,
        regs: regs.length,
        equipos: es.length,
        torneos: new Set(es.map((e) => e.torneo_id)).size,
        emblema: topSpecies(es, 1)[0]?.especie ?? null,
      };
    })
    .filter((j) => j.regs > 0)
    .map(({ regs: _regs, ...j }) => j);
  const manifest: Manifest = {
    version: DATA_VERSION,
    generado: input.generado,
    juegos,
    regulaciones,
    totales: {
      torneos: input.torneos.length,
      equipos: equipos.length,
      jugadores: porJugador.size,
      especies: new Set(equipos.flatMap((e) => e.pokemon.map((p) => toId(p.especie)))).size,
    },
  };
  await w('manifest.json', manifest);
  await w('status.json', input.status);
  await w('dex.json', input.dex);

  // --- Equipos por regulación + estadísticas del meta ---
  const regFiles = new Set<string>();
  // También publicar los ceros para que una regulación nueva pueda tener muestras externas.
  for (const { id: reg } of regulaciones) {
    const es = porReg.get(reg) ?? [];
    regFiles.add(`${reg}.json`);
    await w(`equipos/${reg}.json`, es);
    await w(`meta/${reg}.json`, computeMetaStats(reg, es));
  }
  await pruneDir(join(outDir, 'equipos'), regFiles);
  await pruneDir(join(outDir, 'meta'), regFiles);

  // --- Torneos ---
  const resumenes = input.torneos.map((t) => resumenTorneo(t, porTorneo.get(t.id) ?? []));
  await w('torneos.json', resumenes);
  const torneoFiles = new Set<string>();
  for (const t of input.torneos) {
    const detalle: TorneoDetalle = {
      torneo: {
        ...resumenTorneo(t, porTorneo.get(t.id) ?? []),
        organizador: t.organizador ?? null,
        online: t.online ?? null,
      },
      equipos: (porTorneo.get(t.id) ?? []).sort(
        (a, b) => a.division.localeCompare(b.division) || a.puesto - b.puesto,
      ),
    };
    torneoFiles.add(`${t.id}.json`);
    await w(`torneo/${t.id}.json`, detalle);
  }
  await pruneDir(join(outDir, 'torneo'), torneoFiles);

  // --- Jugadores (placas de honor) ---
  const resumenesJ: JugadorResumen[] = [];
  const jugadorFiles = new Set<string>();
  for (const [id, es] of porJugador) {
    const j = jugadoresById.get(id);
    if (!j || j.oculto) continue;
    const resumen = resumenJugador(j, es);
    resumenesJ.push(resumen);
    if (!resumen.perfil) continue; // Junior/Senior: sin placa detallada ni redes.
    const porRegJ = groupBy(es, (e) => e.regulacion);
    const detalle: JugadorDetalle = {
      jugador: {
        id: j.id,
        nombre: j.nombre,
        alias: j.alias,
        pais: j.pais,
        division: j.division,
        redes: j.redes,
      },
      resumen,
      equipos: [...es].sort((a, b) => b.fecha.localeCompare(a.fecha)),
      por_regulacion: [...porRegJ.entries()].map(([regulacion, list]) => ({
        regulacion,
        equipos: list.length,
        mejor: Math.min(...list.map((e) => e.puesto)),
        titulos: list.filter((e) => e.puesto === 1).length,
      })),
      pokemon_top: topSpecies(es, 10),
    };
    jugadorFiles.add(`${id}.json`);
    await w(`jugador/${id}.json`, detalle);
  }
  await pruneDir(join(outDir, 'jugador'), jugadorFiles);
  resumenesJ.sort(
    (a, b) =>
      b.titulos - a.titulos ||
      b.podios - a.podios ||
      b.top5 - a.top5 ||
      b.ultimo.localeCompare(a.ultimo),
  );
  await w('jugadores.json', resumenesJ);

  // --- Índice por Pokémon (para el bot y las páginas de especie) ---
  const porEspecie = new Map<string, Equipo[]>();
  for (const e of equipos)
    for (const id of new Set(e.pokemon.map((p) => toId(p.especie)))) {
      const arr = porEspecie.get(id);
      if (arr) arr.push(e);
      else porEspecie.set(id, [e]);
    }
  const pkFiles = new Set<string>();
  for (const [id, es] of porEspecie) {
    pkFiles.add(`${id}.json`);
    await w(
      `pokemon/${id}.json`,
      [...es]
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.puesto - b.puesto)
        .slice(0, 150)
        .map((e) => toRef(e, nombreTorneo(e.torneo_id))),
    );
  }
  await pruneDir(join(outDir, 'pokemon'), pkFiles);

  // --- Portada ---
  const recientes: Recientes = {
    campeones: equipos
      .filter((e) => e.puesto === 1 && e.division === 'masters')
      .slice(0, 24)
      .map((e) => toRef(e, nombreTorneo(e.torneo_id))),
    torneos: resumenes.slice(0, 12),
  };
  await w('recientes.json', recientes);

  // --- Índices compactos para el bot (búsqueda por nombre en pocos ms de CPU) ---
  await w(
    'bot/jugadores.json',
    resumenesJ.map((j): IndiceJugador => [
      j.id,
      j.nombre,
      j.perfil ? 1 : 0,
      j.titulos,
      j.top5,
      j.pais,
    ]),
  );
  await w(
    'bot/torneos.json',
    resumenes.map((t): IndiceTorneo => [t.id, t.nombre, t.fecha, t.regulacion, t.jugadores ?? 0]),
  );
  await w(
    'bot/especies.json',
    [...porEspecie.entries()]
      .map(([id, es]): IndiceEspecie => [
        id,
        es[0]!.pokemon.find((p) => toId(p.especie) === id)!.especie,
        es.length,
      ])
      .sort((a, b) => b[2] - a[2]),
  );
  for (const [reg, es] of porReg) {
    await w(
      `bot/reg/${reg}.json`,
      [...es]
        .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.puesto - b.puesto)
        .slice(0, 200)
        .map((e) => toRef(e, nombreTorneo(e.torneo_id))),
    );
  }
  await pruneDir(join(outDir, 'bot/reg'), regFiles);
  return { archivos };
}
