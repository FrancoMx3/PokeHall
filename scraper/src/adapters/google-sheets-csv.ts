import {
  detectRegulation,
  normalizeSpecies,
  parseCsv,
  parsePlacement,
  regulationForDate,
  sha1,
  splitDivisionFromName,
  toId,
  type DexLite,
  type PokemonSet,
  type Registro,
} from '@pokehall/shared';
import { sheetCsvUrl, type LoadedConfig, type SheetFuente } from '../config';
import { parseDateLoose } from '../dates';
import { sourceState } from '../state';
import { AdapterError, type AdapterContext, type AdapterResult } from './types';

/**
 * Adaptador de Google Sheets publicados como CSV.
 *
 * Presets:
 * - "vgcpastes": formato del repositorio VGCPastes (cabecera en la fila con "Team ID",
 *   objetos bajo las columnas 1..6 y especies en "Pokemon Text for Copypasta").
 * - "generico": cabecera en la primera fila con columnas
 *   torneo, fecha, puesto, jugador, especie1..especie6 y opcionales regulacion, formato, pais,
 *   division, pokepaste, objeto1..objeto6, url, jugadores.
 */
export async function runGoogleSheet(
  fuente: SheetFuente,
  ctx: AdapterContext,
): Promise<AdapterResult> {
  const url = sheetCsvUrl(fuente.url);
  const text = await ctx.http.text(url);
  if (/^\s*<(!doctype|html)/i.test(text)) {
    throw new AdapterError(
      'La URL devolvió HTML en vez de CSV: ¿la hoja está compartida como "Cualquier persona con el enlace"?',
    );
  }
  const st = sourceState(ctx.state, fuente.id);
  const hash = sha1(text);
  const rows = parseCsv(text);
  const parsed =
    fuente.preset === 'vgcpastes'
      ? parseVgcPastes(rows, fuente, ctx.config, ctx.dex)
      : parseGeneric(rows, fuente, ctx.config, ctx.dex);
  const unchanged = st.hash === hash;
  st.hash = hash;
  return {
    candidatos: parsed.candidatos,
    modo: 'reemplazar',
    revisados: parsed.filas,
    torneosRevisados: parsed.torneos.size,
    avisos: [
      ...(unchanged ? ['Sin cambios desde la última ejecución'] : []),
      ...parsed.avisos.slice(0, 20),
    ],
  };
}

export interface SheetParse {
  candidatos: unknown[];
  /** Equipos complementarios: también sin premio, de ladder o con alquiler. */
  equipos: Registro[];
  filas: number;
  torneos: Set<string>;
  avisos: string[];
}

function isExcluded(nombre: string, config: LoadedConfig): boolean {
  const lower = ` ${nombre.toLowerCase()} `;
  return config.sources.excluirTorneos.some((x) => {
    const term = x.toLowerCase().trim();
    if (term === '-' || term === '') return nombre.trim() === '-' || nombre.trim() === '';
    return (
      toId(nombre) === toId(term) ||
      new RegExp(`[^a-z0-9]${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^a-z0-9]`).test(lower)
    );
  });
}

function makeSet(
  especie: string,
  objeto: string | null,
  dex: DexLite | null,
  config: LoadedConfig,
): PokemonSet {
  const n = normalizeSpecies(especie, { alias: config.alias, dex: dex ?? undefined, item: objeto });
  return {
    especie: n.display,
    especie_id: n.id,
    forma: n.forma,
    apodo: null,
    objeto: objeto || null,
    habilidad: null,
    teratipo: null,
    naturaleza: null,
    evs: null,
    ivs: null,
    nivel: null,
    movimientos: [],
  };
}

const cleanUrl = (v: string | undefined) => {
  const t = (v ?? '').trim();
  return /^https?:\/\/\S+$/i.test(t) ? t : null;
};
const clean = (v: string | undefined) => {
  const t = (v ?? '').trim();
  return t && t !== '-' ? t : null;
};

/**
 * Columna «Category» de las pestañas «Featured Teams» de VGCPastes. Sirve para no mezclar un torneo
 * online con uno presencial del mismo nombre y para no tomar la ladder como un torneo.
 */
export function vgcPastesCategory(
  valor: string | undefined,
): 'online' | 'presencial' | 'ladder' | null {
  const t = toId(valor ?? '');
  if (!t) return null;
  if (t.includes('ladder')) return 'ladder';
  if (t.includes('online') || t.includes('global') || t.includes('grandchallenge')) return 'online';
  if (t.includes('inperson')) return 'presencial';
  // «Local Tour» no dice si fue presencial u online: mejor no afirmar nada.
  return null;
}
export function esLadder(titulo: string) {
  return /^(?:ranked(?: battles)?|(?:showdown |battle stadium )?ladder|battle stadium|season\s+(?:m-)?\d)/i.test(
    titulo.trim(),
  );
}

const rentalCode = (v: string | undefined) => {
  const t = clean(v);
  return t && /^[A-Z0-9]{6,12}$/i.test(t) && !/^(none|n\/?a|null)$/i.test(t)
    ? t.toUpperCase()
    : null;
};

export function parseVgcPastes(
  rows: string[][],
  fuente: SheetFuente,
  config: LoadedConfig,
  dex: DexLite | null,
): SheetParse {
  const headerIdx = rows.findIndex((r, i) => i < 10 && r[0]?.trim() === 'Team ID');
  if (headerIdx < 0)
    throw new AdapterError(
      'No se encontró la fila de cabecera "Team ID" (¿cambió el formato del Sheet?)',
    );
  const h = rows[headerIdx]!.map((x) => x.trim());
  const col = (name: string) => h.findIndex((x) => x.toLowerCase().startsWith(name.toLowerCase()));
  const need = {
    id: col('Team ID'),
    nombre: col('Full Name'),
    pokepaste: col('Pokepaste'),
    fecha: col('Date Shared'),
    torneo: col('Tournament / Event'),
    rank: col('Rank'),
    copypasta: col('Pokemon Text for Copypasta'),
  };
  const missing = Object.entries(need)
    .filter(([, i]) => i < 0)
    .map(([k]) => k);
  if (missing.length) throw new AdapterError(`Faltan columnas en el Sheet: ${missing.join(', ')}`);
  const opt = {
    descripcion: col('Team Description'),
    link: col('Link to Source'),
    reporte: col('Report / Video'),
    owner: col('Owner'),
    // «Replica Code» en las pestañas normales, «Rental Code» en las de equipos destacados.
    replica: Math.max(col('Replica Code'), col('Rental Code')),
    // Solo en las pestañas «Featured Teams»: In Person Event, Special Online Tour, Ladder…
    categoria: col('Category'),
  };
  // Objetos: bajo las cabeceras "1".."6"; la celda con texto está en esa columna o en las dos siguientes.
  const itemCols = [1, 2, 3, 4, 5, 6].map((n) => h.indexOf(String(n)));

  const out: SheetParse = { candidatos: [], equipos: [], filas: 0, torneos: new Set(), avisos: [] };
  for (const r of rows.slice(headerIdx + 1)) {
    const teamId = clean(r[need.id]);
    if (!teamId) continue;
    out.filas++;
    const torneoRaw = clean(r[need.torneo]);
    const categoria = opt.categoria >= 0 ? vgcPastesCategory(r[opt.categoria]) : null;
    const { nombre: torneo, division: divNombre } = splitDivisionFromName(torneoRaw ?? 'VGCPastes');
    const place = parsePlacement(r[need.rank], config.sources.maxPuesto);
    const ampliado = torneoRaw ? parsePlacement(r[need.rank], 10000) : null;
    out.torneos.add(torneo);
    const fecha = parseDateLoose(r[need.fecha]);
    const especies = [0, 1, 2, 3, 4, 5].map((i) => clean(r[need.copypasta + i]));
    if (especies.some((e) => !e)) {
      out.avisos.push(`${teamId}: fila incompleta (fecha o especies), se omite`);
      continue;
    }
    const items = itemCols.map((c) =>
      c < 0 ? null : (clean(r[c]) ?? clean(r[c + 1]) ?? clean(r[c + 2])),
    );
    const reg =
      (fuente.regulacion
        ? config.formats.regulaciones.find((x) => x.id === fuente.regulacion)
        : null) ??
      (fecha &&
        (detectRegulation(torneo, config.formats, fecha) ??
          regulationForDate(fecha, fuente.formato, config.formats)));
    if (!reg) {
      out.avisos.push(`${teamId}: no se pudo determinar la regulación`);
      continue;
    }
    const jugador = clean(r[need.nombre]) ?? clean(opt.owner >= 0 ? r[opt.owner] : undefined);
    const sets = especies.map((e, i) => makeSet(e!, items[i] ?? null, dex, config));
    const codigo = rentalCode(opt.replica >= 0 ? r[opt.replica] : undefined);
    const paste = cleanUrl(r[need.pokepaste])?.replace(/^http:/, 'https:');
    const division = divNombre ?? ampliado?.division;
    if ((!division || division === 'masters') && !/\b(?:juniors?|seniors?)\b/i.test(torneo))
      out.equipos.push({
        origen: 'vgcpastes',
        clase:
          categoria === 'ladder' || esLadder(torneo)
            ? 'ladder'
            : codigo && !ampliado
              ? 'alquiler'
              : ampliado
                ? 'resultado'
                : 'equipo',
        url: fuente.url,
        autor: jugador ?? 'VGCPastes',
        titulo: torneo,
        reg: reg.id,
        puesto: ampliado?.puesto ?? null,
        codigo,
        pokemon: sets.map((p) => p.especie),
        paste,
        datos: sets.map((p) => ({ item: p.objeto ?? '', nature: '', ability: '', moves: '' })),
        fechaPublicacion: fecha ?? undefined,
      });
    if (
      !torneoRaw ||
      !fecha ||
      !jugador ||
      !place ||
      categoria === 'ladder' ||
      esLadder(torneo) ||
      isExcluded(torneoRaw, config)
    )
      continue;
    out.candidatos.push({
      fuente: fuente.grupo,
      torneo: {
        nombre: torneo,
        fecha,
        formato: reg.formato,
        regulacion: reg.id,
        url: null,
        jugadores: null,
        ...(categoria === 'online' || categoria === 'presencial'
          ? { online: categoria === 'online' }
          : {}),
      },
      puesto: place.puesto,
      etiqueta_puesto: place.etiqueta,
      division: divNombre ?? place.division,
      jugador,
      url: cleanUrl(opt.link >= 0 ? r[opt.link] : undefined),
      id_externo: teamId,
      pokepaste_url: cleanUrl(r[need.pokepaste]),
      descripcion: clean(opt.descripcion >= 0 ? r[opt.descripcion] : undefined),
      reporte_url: cleanUrl(opt.reporte >= 0 ? r[opt.reporte] : undefined),
      // «None», «N/A» o «X» significan que no hay código.
      codigo_alquiler: codigo,
      pokemon: sets,
    });
  }
  return out;
}

export function parseGeneric(
  rows: string[][],
  fuente: SheetFuente,
  config: LoadedConfig,
  dex: DexLite | null,
): SheetParse {
  const h = (rows[0] ?? []).map((x) => toId(x));
  const col = (...names: string[]) => h.findIndex((x) => names.includes(x));
  const need = {
    torneo: col('torneo', 'tournament'),
    fecha: col('fecha', 'date'),
    puesto: col('puesto', 'rank', 'placing'),
    jugador: col('jugador', 'player'),
  };
  const missing = Object.entries(need)
    .filter(([, i]) => i < 0)
    .map(([k]) => k);
  if (missing.length) throw new AdapterError(`Faltan columnas obligatorias: ${missing.join(', ')}`);
  const especieCols = [1, 2, 3, 4, 5, 6].map((n) => col(`especie${n}`, `pokemon${n}`));
  if (especieCols.some((c) => c < 0)) throw new AdapterError('Faltan columnas especie1..especie6');
  const objetoCols = [1, 2, 3, 4, 5, 6].map((n) => col(`objeto${n}`, `item${n}`));
  const o = {
    regulacion: col('regulacion', 'regulation'),
    formato: col('formato', 'format'),
    pais: col('pais', 'country'),
    division: col('division'),
    pokepaste: col('pokepaste', 'paste'),
    url: col('url', 'fuente', 'source'),
    jugadores: col('jugadores', 'players'),
  };
  const out: SheetParse = { candidatos: [], equipos: [], filas: 0, torneos: new Set(), avisos: [] };
  rows.slice(1).forEach((r, i) => {
    const torneoRaw = clean(r[need.torneo]);
    if (!torneoRaw) return;
    out.filas++;
    if (isExcluded(torneoRaw, config)) return;
    const { nombre: torneo, division: divNombre } = splitDivisionFromName(torneoRaw);
    const place = parsePlacement(r[need.puesto], config.sources.maxPuesto);
    if (!place) return;
    out.torneos.add(torneo);
    const fecha = parseDateLoose(r[need.fecha]);
    const especies = especieCols.map((c) => clean(r[c]));
    const fila = i + 2;
    if (!fecha || especies.some((e) => !e)) {
      out.avisos.push(`Fila ${fila}: fecha o especies incompletas`);
      return;
    }
    const regText = o.regulacion >= 0 ? clean(r[o.regulacion]) : null;
    // Una regulación escrita pero desconocida (p. ej. un formato de Smogon) no se adivina por fecha.
    if (regText && !detectRegulation(regText, config.formats)) {
      out.avisos.push(`Fila ${fila}: regulación desconocida (${regText})`);
      return;
    }
    const formato = (o.formato >= 0 ? clean(r[o.formato]) : null) ?? fuente.formato;
    const reg =
      (regText ? detectRegulation(regText, config.formats) : null) ??
      (fuente.regulacion
        ? config.formats.regulaciones.find((x) => x.id === fuente.regulacion)
        : null) ??
      detectRegulation(torneo, config.formats, fecha) ??
      regulationForDate(fecha, formato, config.formats);
    if (!reg) {
      out.avisos.push(`Fila ${fila}: regulación desconocida`);
      return;
    }
    const divText = o.division >= 0 ? toId(r[o.division]) : '';
    const division = divText.startsWith('junior')
      ? 'junior'
      : divText.startsWith('senior')
        ? 'senior'
        : (divNombre ?? place.division);
    const jugadores = o.jugadores >= 0 ? Number(r[o.jugadores]) : NaN;
    out.candidatos.push({
      fuente: fuente.grupo,
      torneo: {
        nombre: torneo,
        fecha,
        formato: reg.formato,
        regulacion: reg.id,
        url: cleanUrl(o.url >= 0 ? r[o.url] : undefined),
        jugadores: Number.isInteger(jugadores) && jugadores > 0 ? jugadores : null,
      },
      puesto: place.puesto,
      etiqueta_puesto: place.etiqueta,
      division,
      jugador: clean(r[need.jugador]),
      pais: o.pais >= 0 ? clean(r[o.pais]) : null,
      url: cleanUrl(o.url >= 0 ? r[o.url] : undefined),
      id_externo: `fila-${fila}`,
      pokepaste_url: cleanUrl(o.pokepaste >= 0 ? r[o.pokepaste] : undefined),
      pokemon: especies.map((e, k) =>
        makeSet(e!, objetoCols[k]! >= 0 ? clean(r[objetoCols[k]!]) : null, dex, config),
      ),
    });
  });
  return out;
}
