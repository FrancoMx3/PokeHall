import { join } from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { z } from 'zod';
import {
  RegistroSchema,
  sha1,
  compactar,
  normalizePlayer,
  parseOfficialEvent,
  toId,
  type Biblioteca,
  type Registro,
  type Jugador,
  type CandidatoEquipo,
} from '@pokehall/shared';
import { createLogger } from './log';
import { sanitizeTeams } from './indices';
import { PoliteHttp, HttpError } from './http';
import { loadConfig, sheetCsvUrl, type SheetFuente } from './config';
import { readJson, writeJson, pruneDir } from './fsutil';
import { syncSprites } from './sprites';
import { loadState, saveState } from './state';
import { buildDexData, toDexLite, type DexCache } from './dex';
import { victoryRoad } from './adapters/victory';
import { libertyIndex, libertyTeams } from './adapters/liberty';
import { ladder, ladderLinks, sinPorcentajes } from './adapters/pikalytics';
import { deckToSets, regulationForTournament } from './adapters/limitless';
import { resolveCompetitiveForms } from './competitive';
import { esLadder, parseVgcPastes } from './adapters/google-sheets-csv';
import { parseCsv } from '@pokehall/shared';
import { completarLista, type PasteCache } from './adapters/pokepaste';
import { type DexData, type Equipo } from '@pokehall/shared';

interface CachePagina {
  fecha: string;
  registros: Registro[];
}
const opciones = z.object({
  victory: z.string().startsWith('https://victoryroad.pro/'),
  liberty: z.string().startsWith('https://liberty-note.com/'),
  pikalytics: z.string().startsWith('https://www.pikalytics.com/'),
  libertyExtra: z.array(z.string().startsWith('https://liberty-note.com/')).default([]),
  maxEventos: z.number().int().min(0).max(30),
  maxArticulos: z.number().int().min(0).max(2000),
  maxPaginas: z.number().int().min(1).max(150),
  maxLimitless: z.number().int().min(0).max(2000),
  horasDetalle: z.number().positive(),
});

function firma(r: Registro) {
  return r.pokemon.map(toId).sort().join('|');
}
export function unicos(filas: Registro[]) {
  const out = new Map<string, Registro>();
  for (const r of filas) {
    const parsed = RegistroSchema.safeParse(r);
    if (!parsed.success) {
      if (r.origen === 'top5') throw parsed.error;
      continue;
    }
    const key = [
      r.reg,
      r.torneo ??
        (r.origen === 'limitless' || r.origen === 'liberty'
          ? r.url
          : r.titulo.normalize('NFKC').toLowerCase() +
            '::' +
            ((r.clase === 'resultado' ? r.fechaPublicacion : (r.paste ?? r.fechaPublicacion)) ??
              '')),
      normalizePlayer(r.autor) || toId(r.autor),
      r.puesto ?? 0,
      firma(r),
    ].join('::');
    const prev = out.get(key);
    if (!prev) {
      out.set(key, r);
      continue;
    }
    if (r.interno && prev.interno && r.interno !== prev.interno) {
      out.set(r.interno, r);
      continue;
    }
    const best = r.interno || (!prev.interno && r.datos && !prev.datos) ? r : prev;
    const other = best === r ? prev : r;
    // Una fuente puede enumerar las seis especies en otro orden.
    const datos = other.datos
      ? best.pokemon.map((name, i) => {
          const set = { ...best.datos?.[i] };
          const extra = other.datos?.[other.pokemon.indexOf(name)];
          for (const [k, v] of Object.entries(extra ?? {})) if (!set[k]) set[k] = v;
          return set;
        })
      : best.datos;
    out.set(key, {
      ...best,
      aliasAutor:
        best.aliasAutor || other.aliasAutor
          ? [...new Set([...(best.aliasAutor ?? []), ...(other.aliasAutor ?? [])])]
          : undefined,
      datos,
      codigo: best.codigo ?? prev.codigo ?? r.codigo,
      paste: best.paste ?? prev.paste ?? r.paste,
    });
  }
  return unirInformes([...out.values()]);
}

// Las clasificaciones japonesas suelen publicar la especie sin piedra.
// Solo completar una fila si hay una única coincidencia para el mismo evento y jugador.
function unirInformes(rows: Registro[]): Registro[] {
  const consumed = new Set<Registro>();
  const lists = rows.filter((r) => r.origen === 'liberty' && r.clase === 'ladder');
  const replacements = new Map<Registro, Registro>();
  for (const report of rows) {
    if (
      report.origen !== 'liberty' ||
      report.clase !== 'informe' ||
      !report.datos ||
      !report.reg ||
      report.autor === 'Liberty Note' ||
      report.titulo === 'Combates dobles · Champions' ||
      report.titulo === 'Combates dobles · archivo'
    )
      continue;
    const matches = lists.filter(
      (r) =>
        r.reg === report.reg &&
        r.titulo === report.titulo &&
        normalizePlayer(r.autor) === normalizePlayer(report.autor) &&
        (report.puesto === null || r.puesto === report.puesto) &&
        r.pokemon.every((name) =>
          report.pokemon.some((n) => n === name || n.replace(/-Mega(?:-[XYZ])?$/, '') === name),
        ),
    );
    if (matches.length !== 1) continue;
    const list = matches[0]!;
    if (replacements.has(list)) continue;
    replacements.set(list, {
      ...report,
      clase: 'ladder',
      tabla: list.url,
      puesto: list.puesto,
      fechaPublicacion: list.fechaPublicacion,
    });
    consumed.add(report);
  }
  return rows.filter((r) => !consumed.has(r)).map((r) => replacements.get(r) ?? r);
}

// Un código no puede identificar dos composiciones distintas. Si hay contradicción
// se retira el código de todas las vistas y se conservan las clasificaciones.
export function validarCodigos(rows: Registro[]) {
  const keys = new Map<string, Registro[]>();
  const conflictos = new Set<string>();
  for (const r of rows) {
    if (!r.codigo) continue;
    const key = r.reg + '::' + r.codigo;
    if (
      (r.reg?.startsWith('m-') && r.codigo.length !== 10) ||
      (r.reg?.startsWith('sv-') && r.codigo.length !== 6)
    ) {
      conflictos.add(key);
      continue;
    }
    const group = keys.get(key) ?? [];
    // Una lista sin objetos puede omitir la mega. No equivale a declarar otra piedra.
    const compatible = (a: Registro, b: Registro) =>
      a.pokemon.every((name, i) =>
        b.pokemon.some((other, j) => {
          if (name === other) return true;
          const base = (s: string) => s.replace(/-Mega(?:-[XYZ])?$/, '');
          const unknown = (r: Registro, k: number) => !r.datos?.[k]?.item && !r.datos?.[k]?.itemEn;
          return (base(name) === other && unknown(b, j)) || (base(other) === name && unknown(a, i));
        }),
      );
    if (group.some((prev) => !compatible(prev, r))) conflictos.add(key);
    group.push(r);
    keys.set(key, group);
  }
  return {
    conflictos,
    registros: rows.map((r) =>
      r.codigo && conflictos.has(r.reg + '::' + r.codigo) ? { ...r, codigo: null } : r,
    ),
  };
}

/** El detalle del Top 5 se genera antes de contrastar los códigos con las demás fuentes.
 * Actualizar también sus copias en los perfiles y torneos, sin modificar la fuente original. */
async function sincronizarCodigos(dir: string, equipos: Equipo[], conflictos: Set<string>) {
  const codigos = new Map(
    equipos
      .filter((e) => e.codigo_alquiler)
      .map((e) => [
        e.id,
        conflictos.has(e.regulacion + '::' + e.codigo_alquiler) ? null : e.codigo_alquiler,
      ]),
  );
  const detalles = new Set<string>();
  for (const reg of new Set(equipos.filter((e) => codigos.has(e.id)).map((e) => e.regulacion))) {
    if (!/^[a-z0-9-]+$/.test(reg)) throw Error('Regulación no válida');
    const path = join(dir, 'equipos', reg + '.json');
    const lista = JSON.parse(await readFile(path, 'utf8')) as Equipo[];
    const pendientes = lista.filter(
      (e) => codigos.has(e.id) && e.codigo_alquiler !== codigos.get(e.id),
    );
    if (!pendientes.length) continue;
    for (const e of pendientes) {
      if (!/^[a-z0-9-]+$/.test(e.torneo_id) || !/^[a-z0-9]+$/.test(e.jugador_id))
        throw Error('Referencia de equipo no válida');
      e.codigo_alquiler = codigos.get(e.id);
      detalles.add(join(dir, 'torneo', e.torneo_id + '.json'));
      detalles.add(join(dir, 'jugador', e.jugador_id + '.json'));
    }
    await writeJson(path, lista);
  }
  for (const path of detalles) {
    const doc = JSON.parse(await readFile(path, 'utf8')) as { equipos: Equipo[] };
    for (const e of doc.equipos) if (codigos.has(e.id)) e.codigo_alquiler = codigos.get(e.id);
    await writeJson(path, doc);
  }
}
export function alquileres(rows: Registro[]) {
  const codes = new Map<string, Registro>();
  const score = (r: Registro) => Number(!!r.datos) * 4 + Number(!!r.paste) * 2 + Number(!!r.puesto);
  for (const row of rows) {
    if (!row.codigo) continue;
    const key = row.reg + '::' + row.codigo;
    const prev = codes.get(key);
    if (!prev || score(prev) < score(row)) codes.set(key, row);
  }
  return [...codes.values()];
}

export async function collectLibrary(root: string, offline = false, downloadSprites = !offline) {
  const data = join(root, 'data'),
    out = join(root, 'web/public/data/biblioteca'),
    log = createLogger('biblioteca');
  const options = opciones.parse(
    JSON.parse(await readFile(join(root, 'config/externas.json'), 'utf8')),
  );
  const config = await loadConfig(join(root, 'config'), undefined, {
    fuentesDetectadas: await readJson(join(data, 'fuentes-detectadas.json'), []),
    regulacionesDetectadas: await readJson(join(data, 'regulaciones-detectadas.json'), []),
    juegosDetectados: await readJson(join(data, 'juegos-detectados.json'), []),
  });
  const cacheDex = await readJson<DexCache | null>(join(data, 'cache/showdown-dex.json'), null);
  if (!cacheDex) throw Error('Falta la caché de la Pokédex');
  const dex = toDexLite(cacheDex);
  await writeJson(
    join(out, '../tools-dex.json'),
    buildDexData(cacheDex, Object.keys(cacheDex.species), Object.keys(cacheDex.moves), {}),
  );
  const http = new PoliteHttp({
    log,
    pausaMs: Math.max(config.sources.pausaMs, 1300),
    userAgent: config.sources.userAgent,
    retries: 1,
    timeoutMs: 16000,
  });
  const cachePath = join(data, 'cache/biblioteca.json');
  const cache = await readJson<Record<string, CachePagina>>(cachePath, {});
  // Repartir la caché de clasificaciones entre 256 archivos estables por sufijo del id.
  const historico = join(data, 'cache/clasificaciones');
  const archivos = await readdir(historico).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT') return [];
    throw e;
  });
  for (const archivo of archivos.sort()) {
    if (!/^[a-f0-9]{2}\.json$/.test(archivo)) continue;
    Object.assign(cache, JSON.parse(await readFile(join(historico, archivo), 'utf8')));
  }
  const now = new Date(),
    fecha = now.toISOString();
  const previous = await readJson<Biblioteca>(join(out, 'index.json'), {
    variantes: [],
    fuentes: [],
    grupos: [],
    ladder: [],
  });
  const usoCache = join(data, 'cache/uso-externo.json');
  const ladderPrevio = await readJson<Biblioteca['ladder']>(usoCache, previous.ladder);
  const variantes = [
    ...new Set(
      Object.values(dex.species).flatMap((s) =>
        s.baseSpecies && /(^|-)(Mega|Primal)/.test(s.forme ?? '') ? [toId(s.baseSpecies)] : [],
      ),
    ),
  ];
  const doc: Biblioteca = {
    actualizado: offline ? previous.actualizado : fecha,
    fuentes: [],
    grupos: [],
    ladder: ladderPrevio,
    variantes,
  };
  const errores = new Map<string, number>();
  const intentos = await readJson<Record<string, string>>(
    join(data, 'cache/biblioteca-intentos.json'),
    {},
  );
  const pendientes = (urls: string[], max: number) =>
    [...new Set(urls)]
      .filter(
        (url) =>
          !intentos[url] ||
          now.getTime() - Date.parse(intentos[url]!) > options.horasDetalle * 3600000,
      )
      .sort((a, b) => (intentos[a] ?? '').localeCompare(intentos[b] ?? ''))
      .slice(0, max);
  const recientes = new Set<string>();
  async function proteger(
    origen: string,
    fn: () => Promise<void>,
    detalle = '',
    ausente404 = false,
  ) {
    try {
      await fn();
    } catch (error) {
      if (ausente404 && error instanceof HttpError && error.status === 404) {
        log.info('Sin datos publicados: ' + detalle);
        return;
      }
      errores.set(origen, (errores.get(origen) ?? 0) + 1);
      log.warn(origen + (detalle ? ' ' + detalle : '') + ': ' + (error as Error).message);
    }
  }
  const jugadores = JSON.parse(
    await readFile(join(data, 'db/jugadores.json'), 'utf8'),
  ) as Jugador[];
  const ocultos = new Set(
    jugadores
      .filter((j) => j.oculto || j.division !== 'masters')
      .flatMap((j) => [j.id, j.nombre, ...j.alias])
      .map(toId)
      .filter(Boolean),
  );
  const permitido = (r: Registro) =>
    !/\b(?:juniors?|seniors?)\b/i.test(r.titulo) &&
    !ocultos.has(toId(r.autor)) &&
    !ocultos.has(normalizePlayer(r.autor, config.alias));
  const guardar = (url: string, registros: Registro[]) => {
    const prev = cache[url]?.registros.length ?? 0;
    if (!registros.length || registros.length < prev * 0.5)
      throw Error('Estructura incompleta en ' + url + '; se conserva la última lectura válida');
    const validos = registros.filter((r) => RegistroSchema.safeParse(r).success);
    if (validos.length < Math.max(1, prev * 0.5)) throw Error('Lista inválida en ' + url);
    cache[url] = { fecha, registros: validos.filter(permitido) };
  };
  // El repositorio de VGC también alimenta alquileres y equipos compartidos, nunca los títulos
  // adicionales: el archivo principal mantiene sus reglas de resultado y deduplicación.
  const vgcSources = config.sources.fuentes.filter(
    (f): f is SheetFuente => f.tipo === 'google-sheets-csv' && f.preset === 'vgcpastes' && f.activa,
  );
  const vgcDir = join(data, 'fuentes');
  for (const f of vgcSources) {
    const key = 'vgcpastes:' + f.id;
    if (!cache[key]) {
      const prev = await readJson<{ candidatos: CandidatoEquipo[] }>(join(vgcDir, f.id + '.json'), {
        candidatos: [],
      });
      const rows = prev.candidatos.map((c): Registro => ({
        origen: 'vgcpastes',
        clase: c.puesto ? 'resultado' : 'equipo',
        url: c.url ?? sheetCsvUrl(f.url),
        autor: c.jugador,
        titulo: c.torneo.nombre,
        reg: c.torneo.regulacion,
        puesto: c.puesto,
        codigo: c.codigo_alquiler ?? null,
        pokemon: c.pokemon.map((p) => p.especie),
        paste: c.pokepaste_url?.replace(/^http:/, 'https:'),
        datos: c.pokemon.map((p) => ({
          item: p.objeto ?? '',
          nature: p.naturaleza ?? '',
          ability: p.habilidad ?? '',
          moves: p.movimientos.join(' / '),
        })),
        fechaPublicacion: c.torneo.fecha,
      }));
      cache[key] = { fecha: '', registros: rows };
    }
  }
  if (!offline) {
    for (const f of vgcSources)
      await proteger('vgcpastes', async () => {
        const rows = parseCsv(await http.text(sheetCsvUrl(f.url)));
        const parsed = parseVgcPastes(rows, f, config, dex);
        guardar('vgcpastes:' + f.id, parsed.equipos);
      });
  }
  // Los índices se consultan siempre. Los detalles se reparten entre ejecuciones.
  if (!offline) {
    await proteger('victory', async () => {
      const cola = [options.victory],
        events: string[] = [];
      for (let i = 0; i < Math.min(cola.length, options.maxPaginas); i++) {
        const url = cola[i]!;
        await proteger('victory', async () => {
          const page = victoryRoad(await http.text(url), url, dex);
          for (const link of page.archivos) if (!cola.includes(link)) cola.push(link);
          events.push(...page.eventos);
          guardar(url, page.registros);
        });
      }
      for (const url of pendientes(events, options.maxEventos))
        await proteger('victory', async () => {
          intentos[url] = fecha;
          const rows = victoryRoad(await http.text(url), url, dex, true).registros;
          if (rows.length || cache[url]) guardar(url, rows);
          else log.info('Sin equipos completos de Masters en ' + url);
        });
    });
    await proteger('liberty', async () => {
      const queue = [
          options.liberty,
          options.liberty.replace('team-report-champions/', 'top-result-champions/'),
          ...options.libertyExtra,
        ],
        articles: string[] = [];
      for (let i = 0; i < Math.min(queue.length, options.maxPaginas); i++) {
        const url = queue[i]!;
        await proteger('liberty', async () => {
          const index = libertyIndex(await http.text(url), url);
          if (!index.articulos.length) throw Error('Sin enlaces de informes en ' + url);
          for (const link of index.paginas) if (!queue.includes(link)) queue.push(link);
          articles.push(...index.articulos);
        });
      }
      for (const url of pendientes(
        articles.filter((u) => !/junior|senior/i.test(u)),
        options.maxArticulos,
      ))
        await proteger('liberty', async () => {
          intentos[url] = fecha;
          const reports = libertyTeams(await http.text(url), url, dex);
          if (reports.length) guardar(url, reports);
          else log.info('Informe sin seis sets verificables, omitido: ' + url);
        });
    });
    await proteger('pikalytics', async () => {
      const html = await http.text(options.pikalytics);
      const links = ladderLinks(html, options.pikalytics);
      const active = ladder(html, options.pikalytics);
      if (active) {
        const slug = links.find((href) => href.endsWith('bo3'))?.replace(/bo3$/, '');
        if (slug?.endsWith(active.reg.replace('-', ''))) {
          for (const r of config.formats.regulaciones.filter(
            (r) => r.juego === 'champions' && r.id !== active.reg,
          )) {
            const past = slug.slice(0, -2) + r.id.replace('-', '');
            for (const relative of [past, past + 'bo3']) {
              const link = new URL(relative, options.pikalytics).href;
              if (!links.includes(link)) links.push(link);
            }
          }
        }
      }
      for (const r of config.formats.regulaciones) {
        if (!r.showdown) continue;
        const link = new URL('/pokedex/' + r.showdown, options.pikalytics).href;
        if (!links.includes(link)) links.push(link);
        if (r.juego === 'champions') {
          const bestOf3 = link + 'bo3';
          if (!links.includes(bestOf3)) links.push(bestOf3);
        }
      }
      for (const url of [options.pikalytics, ...links])
        await proteger(
          'pikalytics',
          async () => {
            const page = url === options.pikalytics ? html : await http.text(url);
            const s = ladder(page, url);
            // Hay archivos que solo publican posiciones o una lista de especies legales.
            if (!s && sinPorcentajes(page) && !previous.ladder.some((l) => l.url === url)) return;
            if (
              !s ||
              s.filas.length <
                Math.max(
                  5,
                  (previous.ladder.find((l) => l.reg === s.reg && l.modo === s.modo)?.filas
                    .length ?? 0) * 0.8,
                ) ||
              (url !== options.pikalytics && url !== s.url)
            )
              throw Error('Sin tabla de uso válida en ' + url);
            const key = s.reg + s.modo;
            if (recientes.has(key)) return;
            recientes.add(key);
            doc.ladder = doc.ladder.filter((x) => x.reg + x.modo !== key);
            doc.ladder.push({ ...s, fecha });
          },
          url,
          true,
        );
    });
    await proteger('limitless', async () => {
      const historic = await readJson<{ candidatos: CandidatoEquipo[] }>(
        join(data, 'fuentes/limitless.json'),
        { candidatos: [] },
      );
      const eventos = new Map<string, CandidatoEquipo['torneo']>();
      for (const { torneo: t } of historic.candidatos)
        if (t.id_externo && /^[a-f0-9]{24}$/.test(t.id_externo))
          eventos.set('https://play.limitlesstcg.com/tournament/' + t.id_externo, t);
      const urls = [...eventos.keys()].sort((a, b) =>
        eventos.get(b)!.fecha.localeCompare(eventos.get(a)!.fecha),
      );
      // Los intentos de versiones anteriores se anotaban incluso tras un fallo de red.
      // Sin una página guardada no hay lectura válida que justifique esperar una semana.
      for (const url of urls) if (!cache[url]) delete intentos[url];
      for (const url of pendientes(urls, options.maxLimitless)) {
        await proteger(
          'limitless',
          async () => {
            const t = eventos.get(url)!;
            const json = await http.json<unknown>(
              'https://play.limitlesstcg.com/api/tournaments/' + t.id_externo + '/standings',
              process.env.LIMITLESS_API_KEY
                ? { 'X-Access-Key': process.env.LIMITLESS_API_KEY }
                : undefined,
            );
            const reg =
              regulationForTournament({ name: t.nombre, format: null, date: t.fecha }, config)
                ?.id ?? t.regulacion;
            const filas: Registro[] = [];
            if (!Array.isArray(json)) throw Error('Clasificación inválida');
            for (const s of json) {
              if (
                !Number.isInteger(s?.placing) ||
                s.placing < 1 ||
                !Array.isArray(s.decklist) ||
                s.decklist.length !== 6
              )
                continue;
              const pokemon = deckToSets(s.decklist, config, dex);
              resolveCompetitiveForms([{ regulacion: reg, pokemon } as Equipo], dex);
              if (pokemon.some((p) => !dex.species[toId(p.especie)])) continue;
              const item = RegistroSchema.safeParse({
                origen: 'limitless',
                clase: 'resultado',
                url,
                titulo: t.nombre,
                fechaPublicacion: t.fecha,
                autor: s.name || s.player,
                puesto: s.placing,
                codigo: null,
                reg,
                pokemon: pokemon.map((p) => p.especie),
                datos: pokemon.map((p) => ({
                  item: p.objeto ?? '',
                  nature: p.naturaleza ?? '',
                  ability: p.habilidad ?? '',
                  tera: p.teratipo ?? '',
                  moves: p.movimientos.join(' / '),
                })),
              });
              if (item.success) filas.push(item.data);
            }
            guardar(url, filas);
            intentos[url] = fecha;
          },
          url,
        );
      }
    });
  }
  for (const p of Object.values(cache)) p.registros = p.registros.filter(permitido);
  const pastePath = join(data, 'cache/pokepaste.json');
  const pastes = JSON.parse(
    await readFile(pastePath, 'utf8').catch((e: NodeJS.ErrnoException) => {
      if (e.code !== 'ENOENT') throw e;
      return '{"version":1,"pastes":{}}';
    }),
  ) as PasteCache;
  const pendientesPaste = new Map<string, boolean>();
  const idPaste = (r: Registro) =>
    r.origen === 'vgcpastes'
      ? r.paste?.match(/^https:\/\/pokepast\.es\/([a-f0-9]{16})\/?$/)?.[1]
      : undefined;
  if (!offline) {
    for (const page of Object.values(cache))
      for (const r of page.registros) {
        const id = idPaste(r);
        if (id && !pastes.pastes[id])
          pendientesPaste.set(
            id,
            !!pendientesPaste.get(id) ||
              r.pokemon.some((n) => /^(Tatsugiri|Meowstic)-Mega$/.test(n)),
          );
      }
    // Respetar el ritmo del sitio y priorizar las formas ambiguas antes del resto del histórico.
    const lote = [...pendientesPaste].sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 30);
    for (const [id] of lote)
      await proteger('vgcpastes', async () => {
        try {
          const texto = await http.text(`https://pokepast.es/${id}/raw`);
          if (!texto.includes('\n- ') || texto.length > 20000)
            throw Error('Paste no reconocido: ' + id);
          pastes.pastes[id] = { texto, fecha: fecha.slice(0, 10) };
        } catch (error) {
          if (!(error instanceof HttpError && error.status === 404)) throw error;
          pastes.pastes[id] = { texto: null, fecha: fecha.slice(0, 10) };
        }
      });
    if (lote.length) await writeJson(pastePath, pastes);
  }
  const keep = new Set(['index.json']);
  const topEquipos = sanitizeTeams(
    JSON.parse(await readFile(join(data, 'db/equipos.json'), 'utf8')),
    new Map(jugadores.map((j) => [j.id, j])),
  );
  resolveCompetitiveForms(topEquipos, dex);
  const topTorneos = await readJson<
    {
      id: string;
      nombre: string;
      fecha: string;
      regulacion: string;
      fuente_url: string | null;
      fuentes: { url: string | null }[];
    }[]
  >(join(data, 'db/torneos.json'), []);
  const nombres = new Map(topTorneos.map((t) => [t.id, t]));
  const porUrl = new Map(topTorneos.flatMap((t) => t.fuentes.map((f) => [f.url, t] as const)));
  const principales = topEquipos.map((e): Registro => ({
    origen: 'top5',
    clase: 'resultado',
    url: new URL('/equipo/' + e.regulacion + '/' + e.id, config.site.siteUrl).href,
    interno: 'equipo/' + e.regulacion + '/' + e.id,
    torneo: e.torneo_id,
    division: e.division,
    paste:
      e.division === 'masters' && e.jugador_id !== 'oculto'
        ? e.pokepaste_url?.replace(/^http:/, 'https:')
        : undefined,
    autor: e.jugador_nombre,
    titulo: nombres.get(e.torneo_id)?.nombre ?? e.torneo_id,
    reg: e.regulacion,
    puesto: e.puesto,
    codigo: e.codigo_alquiler ?? null,
    pokemon: e.pokemon.map((p) => p.especie),
    fechaPublicacion: e.fecha,
    datos: e.pokemon.map((p) => ({
      item: p.objeto ?? '',
      nature: p.naturaleza ?? '',
      ability: p.habilidad ?? '',
      tera: p.teratipo ?? '',
      moves: p.movimientos.join(' / '),
      evs: JSON.stringify(p.evs ?? {}),
      ivs: JSON.stringify(p.ivs ?? {}),
    })),
  }));
  // Vincular el resultado a la fuente original, incluso cuando el Top 5 resolvió un alias.
  const externos = Object.values(cache).flatMap((p) =>
    p.registros.map((r) => {
      const row = { ...r, pokemon: [...r.pokemon], datos: r.datos?.map((d) => ({ ...d })) };
      const id = idPaste(row),
        texto = id && pastes.pastes[id]?.texto;
      return texto ? completarLista(row, texto, { config, dex }) : row;
    }),
  );
  // Solo una coincidencia inequívoca del mismo puesto y fuente permite completar una
  // forma omitida (Maushold / Maushold-Four). Las formas explícitas no son intercambiables.
  const fuente = new Map<string, Registro | null>();
  const especieBase = (name: string) => dex.species[toId(name)]?.baseSpecies ?? name;
  const identidad = (r: Registro, url: string) =>
    [r.reg, url, r.puesto, r.pokemon.map(especieBase).sort().join('|')].join('::');
  function vincular(row: Registro, url: string) {
    const key = identidad(row, url);
    fuente.set(key, fuente.has(key) && fuente.get(key) !== row ? null : row);
  }
  const oficiales = new Map<string, (typeof topTorneos)[number] | null>();
  const claveOficial = (titulo: string, fecha: string, reg: string) => {
    const ev = parseOfficialEvent(titulo, fecha);
    if (!ev || !['regional', 'worlds', 'international', 'special'].includes(ev.tipo)) return null;
    return [reg, ev.temporada, ev.tipo, ev.lugarId].join('::');
  };
  for (const t of topTorneos) {
    const key = claveOficial(t.nombre, t.fecha, t.regulacion);
    if (key) oficiales.set(key, oficiales.has(key) ? null : t);
  }
  for (const [i, e] of topEquipos.entries()) {
    const row = principales[i]!;
    for (const f of e.fuentes)
      if (f.fuente === 'limitless' && f.url) vincular(row, f.url.split('/player/')[0]!);
    if (row.paste) {
      vincular(row, row.paste);
      vincular(row, row.paste + '::' + toId(row.titulo));
    }
    if (row.division === 'masters') vincular(row, 'torneo:' + row.torneo);
  }
  for (const r of externos) {
    if (r.origen === 'liberty') continue;
    if (r.origen === 'vgcpastes' && esLadder(r.titulo)) r.clase = 'ladder';
    let evento = porUrl.get(r.url);
    if (
      !evento &&
      r.clase === 'resultado' &&
      r.reg &&
      ['victory', 'vgcpastes'].includes(r.origen)
    ) {
      const year = r.titulo.match(/\b20\d{2}\b/)?.[0];
      // El año de temporada de Victory Road solo se usa para buscar, nunca como fecha publicada.
      const referencia = r.fechaPublicacion ?? (year && year + '-01-01');
      const key = referencia && claveOficial(r.titulo, referencia, r.reg);
      const candidato = key && oficiales.get(key);
      if (
        candidato &&
        (!r.fechaPublicacion ||
          Math.abs(Date.parse(candidato.fecha) - Date.parse(r.fechaPublicacion)) <= 45 * 86400000)
      )
        evento = candidato;
    }
    if (evento) {
      // La tabla completa puede conservar el código desfasado de Limitless.
      // La base principal ya lo contrastó con la fecha y las especies de este mismo torneo.
      r.reg = evento.regulacion;
      r.fechaPublicacion = evento.fecha;
      r.torneo = evento.id;
      if (r.clase === 'resultado') r.titulo = evento.nombre;
    }
    if (!r.puesto || r.puesto > 5 || r.clase !== 'resultado') continue;
    const top =
      fuente.get(identidad(r, r.paste ?? r.url)) ??
      (r.paste ? fuente.get(identidad(r, r.paste + '::' + toId(r.titulo))) : null) ??
      (evento ? fuente.get(identidad(r, 'torneo:' + evento.id)) : null);
    if (top && (!evento || evento.id === top.torneo)) {
      const formas = r.pokemon.map((n) =>
        top.pokemon.find(
          (t) => n === t || n === especieBase(t) || dex.species[toId(n)]?.cosmeticOf === t,
        ),
      );
      if (formas.some((n) => !n) || new Set(formas).size !== 6) continue;
      r.pokemon = formas as string[];
      r.torneo = top.torneo;
      if (r.autor !== top.autor) r.aliasAutor = [r.autor];
      r.autor = top.autor;
    }
  }
  // En los puestos ampliados Victory Road suele dar el nombre y VGCPastes el alias.
  // Vincular solo con un único puesto del mismo torneo y las seis formas compatibles.
  const clasificacion = new Map<string, Registro | null>();
  for (const r of externos) {
    if (r.origen !== 'victory' || !r.torneo || !r.puesto || r.puesto <= 5) continue;
    const key = identidad(r, r.torneo);
    clasificacion.set(key, clasificacion.has(key) ? null : r);
  }
  for (const r of externos) {
    if (r.origen !== 'vgcpastes' || !r.torneo || !r.puesto || r.puesto <= 5) continue;
    const vr = clasificacion.get(identidad(r, r.torneo));
    if (!vr) continue;
    const forms = r.pokemon.map((n) =>
      vr.pokemon.find((t) => n === t || n === especieBase(t) || t === especieBase(n)),
    );
    if (forms.some((n) => !n) || new Set(forms).size !== 6) continue;
    for (const [i, name] of forms.entries()) {
      const j = vr.pokemon.indexOf(name!);
      if (name === especieBase(r.pokemon[i]!)) vr.pokemon[j] = r.pokemon[i]!;
      else r.pokemon[i] = name!;
    }
    if (r.autor !== vr.autor) r.aliasAutor = [r.autor];
    r.autor = vr.autor;
  }
  const { conflictos, registros } = validarCodigos(unicos([...principales, ...externos]));
  const destacados = new Set(alquileres(registros));
  // Una réplica sin clasificación ni informe no crea otro resultado por aparecer en varias páginas.
  const todos = registros.filter((r) => !r.codigo || r.clase !== 'alquiler' || destacados.has(r));
  if (conflictos.size)
    log.warn(
      'Códigos de alquiler ambiguos o de longitud incorrecta omitidos por regulación: ' +
        conflictos.size,
    );
  if (!todos.length && previous.grupos.length)
    throw Error('No se sustituye el archivo válido por datos vacíos');
  await sincronizarCodigos(join(out, '..'), topEquipos, conflictos);
  // Enriquecer la Pokédex sin alterar el recuento de especies del Top 5.
  const dexPath = join(out, '../dex.json');
  const reference = await readJson<DexData | null>(dexPath, null);
  if (reference) {
    const species = new Set(
      [
        ...todos.flatMap((r) => r.pokemon),
        ...doc.ladder.flatMap((s) => s.filas.map((f) => f.nombre)),
      ].filter(
        (n) =>
          dex.species[toId(n)] &&
          (!reference.species[toId(n)] ||
            (downloadSprites && !reference.sprites[toId(n)]?.a && !reference.sprites[toId(n)]?.s)),
      ),
    );
    if (species.size) {
      const statePath = join(data, 'state.json');
      const state = await loadState(statePath);
      const sprites = await syncSprites({
        dex: cacheDex,
        dir: join(root, 'web/public/sprites'),
        species,
        http,
        state,
        log,
        enabled: downloadSprites,
      });
      const extra = buildDexData(cacheDex, species, [], sprites.map);
      Object.assign(reference.species, extra.species);
      Object.assign(reference.sprites, extra.sprites);
      if (downloadSprites) await saveState(statePath, state);
      await writeJson(dexPath, reference);
    }
  }
  const grupos = new Map<string, Registro[]>();
  for (const r of todos) {
    const reg = r.reg ?? 'otros';
    if (!grupos.has(reg)) grupos.set(reg, []);
    grupos.get(reg)!.push(r);
  }
  const order = config.formats.regulaciones.map((r) => r.id);
  for (const r of config.formats.regulaciones) if (!grupos.has(r.id)) grupos.set(r.id, []);
  for (const [reg, items] of [...grupos].sort(
    ([a], [b]) =>
      (order.indexOf(a) < 0 ? 999 : order.indexOf(a)) -
      (order.indexOf(b) < 0 ? 999 : order.indexOf(b)),
  )) {
    // Ningún registro externo aporta títulos al ranking del Top 5.
    const japon = items
      .filter((r) => r.origen === 'liberty')
      .sort(
        (a, b) =>
          (b.fechaPublicacion ?? '').localeCompare(a.fechaPublicacion ?? '') ||
          (a.puesto ?? Infinity) - (b.puesto ?? Infinity),
      );
    const alquiler = alquileres(items);
    const elegidos = new Set(alquiler);
    const unificado = items
      .map((r) => ({ ...r, alquiler: elegidos.has(r) || undefined }))
      .sort(
        (a, b) =>
          (a.fechaPublicacion ?? '').localeCompare(b.fechaPublicacion ?? '') ||
          a.url.localeCompare(b.url) ||
          (a.puesto ?? Infinity) - (b.puesto ?? Infinity),
      );
    const ampliado = items.filter((r) => r.clase === 'resultado');
    // Los sets viajan aparte, con un hash del contenido para que una caché antigua nunca
    // pueda atribuir los movimientos de una fila a otra tras una actualización.
    const conSets = unificado.filter((r) =>
      r.datos?.some((d) => Object.values(d).some((x) => x && x !== '{}')),
    );
    for (let i = 0; i < conSets.length; i += 200) {
      const slice = conSets.slice(i, i + 200);
      const datos = slice.map((r) => r.datos);
      const key = 'sets-' + sha1(JSON.stringify(datos)).slice(0, 16);
      keep.add(key + '.json');
      await writeJson(join(out, key + '.json'), datos);
      slice.forEach((r, index) => {
        r.detalle = [key, index];
        r.busqueda = r.datos!.map((d) =>
          Object.fromEntries(
            [
              'item',
              'itemEn',
              'nature',
              'natureEn',
              'ability',
              'abilityEn',
              'moves',
              'movesEn',
              'tera',
            ].flatMap((k) => (d[k] ? [[k, d[k]!]] : [])),
          ),
        );
        delete r.datos;
      });
    }
    const usos: Record<string, number> = {};
    const listas = japon.filter((r) => r.clase === 'ladder');
    for (const r of listas)
      for (const name of new Set(r.pokemon)) usos[name] = (usos[name] ?? 0) + 1;
    doc.grupos.push({
      reg,
      total: items.length,
      modos: {
        japon: japon.length,
        alquiler: alquiler.length,
        ampliado: ampliado.length,
        todos: unificado.length,
      },
      japon: { muestra: listas.length, usos },
    });
    const file = reg + '-todos.json';
    keep.add(file);
    await writeJson(join(out, file), compactar(unificado));
  }
  for (const origen of ['victory', 'liberty', 'limitless', 'vgcpastes', 'pikalytics']) {
    const dates =
      origen === 'pikalytics'
        ? doc.ladder.map((s) => s.fecha)
        : Object.values(cache)
            .filter((p) => p.registros[0]?.origen === origen)
            .map((p) => p.fecha);
    doc.fuentes.push({
      origen,
      fecha: dates.sort().at(-1) ?? '',
      avisos: offline
        ? (previous.fuentes.find((s) => s.origen === origen)?.avisos ?? 0)
        : (errores.get(origen) ?? 0),
      equipos: todos.filter((t) => t.origen === origen).length,
    });
  }
  await writeJson(usoCache, doc.ladder);
  const buckets: Record<string, Record<string, CachePagina>> = {};
  for (const [url, page] of Object.entries(cache)) {
    const bucket = url.match(
      /^https:\/\/play\.limitlesstcg\.com\/tournament\/[0-9a-f]{22}([0-9a-f]{2})$/,
    )?.[1];
    if (!bucket) continue;
    (buckets[bucket] ??= {})[url] = page;
    delete cache[url];
  }
  for (const [key, bucket] of Object.entries(buckets))
    await writeJson(join(historico, key + '.json'), bucket);
  await writeJson(cachePath, cache);
  await writeJson(join(data, 'cache/biblioteca-intentos.json'), intentos);
  await writeJson(join(out, 'index.json'), doc);
  await pruneDir(out, keep);
  log.info(JSON.stringify(doc.fuentes));
}
