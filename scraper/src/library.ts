import { join } from 'node:path';
import { readFile, readdir } from 'node:fs/promises';
import { z } from 'zod';
import {
  RegistroSchema,
  sha1,
  partes,
  FILAS_POR_ARCHIVO,
  normalizePlayer,
  toId,
  type Biblioteca,
  type Registro,
  type Jugador,
  type CandidatoEquipo,
} from '@pokehall/shared';
import { createLogger } from './log';
import { PoliteHttp } from './http';
import { loadConfig } from './config';
import { readJson, writeJson, pruneDir } from './fsutil';
import { syncSprites } from './sprites';
import { loadState, saveState } from './state';
import { buildDexData, toDexLite, type DexCache } from './dex';
import { victoryRoad } from './adapters/victory';
import { libertyIndex, libertyTeams } from './adapters/liberty';
import { ladder, ladderLinks, sinPorcentajes } from './adapters/pikalytics';
import { deckToSets, regulationForTournament } from './adapters/limitless';
import { resolveCompetitiveForms } from './competitive';
import { type DexData, type Equipo } from '@pokehall/shared';

interface CachePagina {
  fecha: string;
  registros: Registro[];
}
const opciones = z.object({
  victory: z.string().startsWith('https://victoryroad.pro/'),
  liberty: z.string().startsWith('https://liberty-note.com/'),
  pikalytics: z.string().startsWith('https://www.pikalytics.com/'),
  maxEventos: z.number().int().min(0).max(30),
  maxArticulos: z.number().int().min(0).max(30),
  maxPaginas: z.number().int().min(1).max(15),
  maxLimitless: z.number().int().min(0).max(40),
  horasDetalle: z.number().positive(),
});

export function unicos(filas: Registro[]) {
  const out = new Map<string, Registro>();
  for (const r of filas) {
    const key = [
      r.origen,
      r.reg,
      r.url,
      normalizePlayer(r.autor) || r.autor,
      r.pokemon.map(toId).sort().join('|'),
    ].join('::');
    const prev = out.get(key);
    if (!prev) {
      out.set(key, r);
      continue;
    }
    const best = r.puesto !== null ? r : prev;
    out.set(key, {
      ...best,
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
      report.titulo === 'Combates dobles · Champions'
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
  const keys = new Map<string, string>();
  const conflictos = new Set<string>();
  for (const r of rows) {
    if (!r.codigo) continue;
    const team = r.pokemon.map(toId).sort().join('|');
    if (keys.has(r.codigo) && keys.get(r.codigo) !== team) conflictos.add(r.codigo);
    keys.set(r.codigo, team);
  }
  return {
    conflictos,
    registros: rows.map((r) => (r.codigo && conflictos.has(r.codigo) ? { ...r, codigo: null } : r)),
  };
}
export function alquileres(rows: Registro[]) {
  const codes = new Map<string, Registro>();
  const score = (r: Registro) => Number(!!r.datos) * 4 + Number(!!r.paste) * 2 + Number(!!r.puesto);
  for (const row of rows) {
    if (!row.codigo) continue;
    const prev = codes.get(row.codigo);
    if (!prev || score(prev) < score(row)) codes.set(row.codigo, row);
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
    regulacionesDetectadas: await readJson(join(data, 'regulaciones-detectadas.json'), []),
    juegosDetectados: await readJson(join(data, 'juegos-detectados.json'), []),
  });
  const cacheDex = await readJson<DexCache | null>(join(data, 'cache/showdown-dex.json'), null);
  if (!cacheDex) throw Error('Falta la caché de la Pokédex');
  const dex = toDexLite(cacheDex);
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
        s.baseSpecies && /^(Mega|Primal)/.test(s.forme ?? '') ? [toId(s.baseSpecies)] : [],
      ),
    ),
  ];
  const doc: Biblioteca = { fuentes: [], grupos: [], ladder: ladderPrevio, variantes };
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
  async function proteger(origen: string, fn: () => Promise<void>) {
    try {
      await fn();
    } catch (error) {
      errores.set(origen, (errores.get(origen) ?? 0) + 1);
      log.warn(origen + ': ' + (error as Error).message);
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
    !ocultos.has(toId(r.autor)) && !ocultos.has(normalizePlayer(r.autor, config.alias));
  const guardar = (url: string, registros: Registro[]) => {
    const prev = cache[url]?.registros.length ?? 0;
    if (!registros.length || registros.length < prev * 0.5)
      throw Error('Estructura incompleta en ' + url + '; se conserva la última lectura válida');
    cache[url] = { fecha, registros: registros.filter(permitido) };
  };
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
        ],
        articles: string[] = [];
      // Migración de los informes antiguos sin etiquetas ni traducción. Se refrescan una sola vez.
      for (const url of Object.keys(cache)) {
        if (
          cache[url]?.registros.some(
            (r) =>
              r.origen === 'liberty' && r.clase === 'informe' && !r.datos?.some((x) => x.itemEn),
          )
        )
          delete intentos[url];
      }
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
            for (const link of [past, past + 'bo3']) if (!links.includes(link)) links.push(link);
          }
        }
      }
      for (const url of [options.pikalytics, ...links.slice(0, 8)])
        await proteger('pikalytics', async () => {
          const page = url === options.pikalytics ? html : await http.text(url);
          const s = ladder(page, url);
          // Hay archivos que solo publican posiciones o una lista de especies legales.
          if (!s && sinPorcentajes(page) && !previous.ladder.some((l) => l.url === url)) return;
          if (
            !s ||
            s.filas.length <
              Math.max(
                5,
                (previous.ladder.find((l) => l.reg === s.reg && l.modo === s.modo)?.filas.length ??
                  0) * 0.8,
              ) ||
            (url !== options.pikalytics &&
              !url.endsWith(s.reg.replace('-', '') + (s.modo === 'bo3' ? 'bo3' : '')))
          )
            throw Error('Sin tabla de uso válida en ' + url);
          const key = s.reg + s.modo;
          if (recientes.has(key)) return;
          recientes.add(key);
          doc.ladder = doc.ladder.filter((x) => x.reg + x.modo !== key);
          doc.ladder.push({ ...s, fecha });
        });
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
      for (const url of pendientes(urls, options.maxLimitless))
        await proteger('limitless', async () => {
          intentos[url] = fecha;
          const t = eventos.get(url)!;
          const json = await http.json<unknown>(
            'https://play.limitlesstcg.com/api/tournaments/' + t.id_externo + '/standings',
            process.env.LIMITLESS_API_KEY
              ? { 'X-Access-Key': process.env.LIMITLESS_API_KEY }
              : undefined,
          );
          const reg =
            regulationForTournament({ name: t.nombre, format: null, date: t.fecha }, config)?.id ??
            t.regulacion;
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
              autor: s.name || s.player,
              puesto: s.placing,
              codigo: null,
              reg,
              pokemon: pokemon.map((p) => p.especie),
              datos: pokemon.map((p) => ({
                item: p.objeto ?? '',
                nature: p.naturaleza ?? '',
                ability: p.habilidad ?? '',
                moves: p.movimientos.join(' / '),
              })),
            });
            if (item.success) filas.push(item.data);
          }
          guardar(url, filas);
        });
    });
  }
  for (const p of Object.values(cache)) p.registros = p.registros.filter(permitido);
  const keep = new Set(['index.json']);
  const { conflictos, registros: todos } = validarCodigos(
    unicos(Object.values(cache).flatMap((p) => p.registros)),
  );
  if (conflictos.size)
    log.warn('Códigos de alquiler ambiguos omitidos: ' + [...conflictos].join(', '));
  if (!todos.length && previous.grupos.length)
    throw Error('No se sustituye el archivo válido por datos vacíos');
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
    const ampliado = items
      .filter((r) => r.clase === 'resultado')
      .map((r) => ({ ...r }))
      .sort((a, b) => a.url.localeCompare(b.url) || (a.puesto ?? 0) - (b.puesto ?? 0));
    // Los sets viajan aparte, con un hash del contenido para que una caché antigua nunca
    // pueda atribuir los movimientos de una fila a otra tras una actualización.
    const porEvento = new Map<string, Registro[]>();
    for (const r of ampliado) {
      if (!r.datos) continue;
      if (!porEvento.has(r.url)) porEvento.set(r.url, []);
      porEvento.get(r.url)!.push(r);
    }
    for (const evento of porEvento.values()) {
      for (let i = 0; i < evento.length; i += 200) {
        const slice = evento.slice(i, i + 200);
        const datos = slice.map((r) => r.datos);
        const key = 'sets-' + sha1(JSON.stringify(datos)).slice(0, 16);
        keep.add(key + '.json');
        await writeJson(join(out, key + '.json'), datos);
        slice.forEach((r, index) => {
          r.detalle = [key, index];
          delete r.datos;
        });
      }
    }
    const usos: Record<string, number> = {};
    const listas = japon.filter((r) => r.clase === 'ladder');
    for (const r of listas)
      for (const name of new Set(r.pokemon)) usos[name] = (usos[name] ?? 0) + 1;
    doc.grupos.push({
      reg,
      total: items.length,
      modos: { japon: japon.length, alquiler: alquiler.length, ampliado: ampliado.length },
      japon: { muestra: listas.length, usos },
    });
    for (const [mode, rows] of Object.entries({ japon, alquiler, ampliado })) {
      const files = partes(reg, mode, rows.length);
      for (const [i, base] of files.entries()) {
        const file = base + '.json';
        keep.add(file);
        await writeJson(
          join(out, file),
          rows.slice(i * FILAS_POR_ARCHIVO, (i + 1) * FILAS_POR_ARCHIVO),
        );
      }
    }
  }
  for (const origen of ['victory', 'liberty', 'limitless', 'pikalytics']) {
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
