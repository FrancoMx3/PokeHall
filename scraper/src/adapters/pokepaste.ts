import { join } from 'node:path';
import {
  parseShowdownTeam,
  teamFingerprint,
  toId,
  type Registro,
  type CandidatoEquipo,
  type PokemonSet,
} from '@pokehall/shared';
import type { PokepasteFuente } from '../config';
import { readJson, writeJson } from '../fsutil';
import { HttpError } from '../http';
import type { AdapterContext, AdapterResult } from './types';

/**
 * Adaptador enriquecedor de PokéPaste.
 *
 * No descubre equipos nuevos: toma los candidatos de las fuentes anteriores que traen
 * `pokepaste_url`, descarga `https://pokepast.es/<id>/raw` y genera un candidato gemelo con el
 * set completo (objeto, habilidad, tera, naturaleza, EVs/IVs y movimientos). La fusión le da
 * prioridad en los sets (config/sources.json → prioridad.sets).
 *
 * - Caché persistente en data/cache/pokepaste.json: cada paste se descarga una sola vez.
 * - Un paste que no corresponde al equipo (otras especies) se ignora con aviso.
 * - Es "reemplazar": se recalcula entero en cada ejecución a partir de la caché.
 */

export interface PasteCache {
  version: 1;
  /** id del paste -> texto en bruto, o null si no existe (404). */
  pastes: Record<string, { texto: string | null; fecha: string }>;
}

export function pasteId(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /pokepast\.es\/([0-9a-z]{6,})/i.exec(url);
  return m ? m[1]!.toLowerCase() : null;
}

/** Solo se completa una lista si el paste confirma sus seis formas y los objetos declarados. */
export function completarLista(
  row: Registro,
  texto: string,
  ctx: Pick<AdapterContext, 'config' | 'dex'>,
): Registro {
  const { sets } = parseShowdownTeam(texto, { alias: ctx.config.alias, dex: ctx.dex ?? undefined });
  if (sets.length !== 6) return row;
  const ordered = row.pokemon.map((name, i) => {
    const item = row.datos?.[i]?.item;
    const matches = sets.filter((p) => {
      if (item && toId(p.objeto) !== toId(item)) return false;
      if (p.especie === name) return true;
      // En estas columnas de VGCPastes la variante puede constar solo en el enlace.
      return (
        (name === 'Tatsugiri-Mega' && /^Tatsugiri-(Curly|Droopy|Stretchy)-Mega$/.test(p.especie)) ||
        (name === 'Meowstic-Mega' && /^Meowstic-[MF]-Mega$/.test(p.especie))
      );
    });
    return matches.length === 1 ? matches[0] : undefined;
  });
  const team = ordered.filter((p): p is PokemonSet => !!p);
  if (new Set(team).size !== 6) return row;
  return {
    ...row,
    pokemon: team.map((p) => p.especie),
    datos: team.map((p) => ({
      item: p.objeto ?? '',
      ability: p.habilidad ?? '',
      nature: p.naturaleza ?? '',
      tera: p.teratipo ?? '',
      moves: p.movimientos.join(' / '),
      evs: JSON.stringify(p.evs ?? {}),
      ivs: JSON.stringify(p.ivs ?? {}),
    })),
  };
}

export function enrichFromPaste(
  base: CandidatoEquipo,
  texto: string,
  grupo: string,
  ctx: Pick<AdapterContext, 'config' | 'dex'>,
): { candidato: CandidatoEquipo | null; aviso: string | null } {
  const { sets } = parseShowdownTeam(texto, { alias: ctx.config.alias, dex: ctx.dex ?? undefined });
  const id = pasteId(base.pokepaste_url)!;
  if (sets.length !== 6)
    return { candidato: null, aviso: `Paste ${id}: tiene ${sets.length} Pokémon` };
  const fpBase = teamFingerprint(base.pokemon.map((p) => p.especie_id));
  const fpPaste = teamFingerprint(sets.map((p) => p.especie_id));
  if (fpBase !== fpPaste)
    return { candidato: null, aviso: `Paste ${id}: no coincide con el equipo de ${base.jugador}` };
  // Conserva el orden del paste (el que eligió el jugador) y completa objetos que el paste omita.
  const byId = new Map(base.pokemon.map((p) => [p.especie_id, p]));
  const pokemon = sets.map((s) => ({
    ...s,
    objeto: s.objeto ?? byId.get(s.especie_id)?.objeto ?? null,
  }));
  return {
    candidato: {
      ...base,
      fuente: grupo,
      url: base.pokepaste_url ?? null,
      id_externo: `pokepaste:${id}`,
      pokemon,
    },
    aviso: null,
  };
}

export async function runPokepaste(
  fuente: PokepasteFuente,
  ctx: AdapterContext,
): Promise<AdapterResult> {
  const cachePath = join(ctx.cacheDir, 'pokepaste.json');
  const cache = await readJson<PasteCache>(cachePath, { version: 1, pastes: {} });
  const conPaste = ctx.candidatosPrevios.filter(
    (c) => c.fuente !== fuente.grupo && pasteId(c.pokepaste_url),
  );
  const ids = [...new Set(conPaste.map((c) => pasteId(c.pokepaste_url)!))];
  const avisos: string[] = [];

  // 1) Descargar los pastes que aún no están en caché (con límite por ejecución).
  const faltan = ids.filter((id) => !(id in cache.pastes));
  const lote = faltan.slice(0, fuente.maxPorEjecucion);
  if (faltan.length > lote.length)
    avisos.push(`${faltan.length - lote.length} paste(s) quedan para la siguiente ejecución`);
  const hoy = ctx.now.toISOString().slice(0, 10);
  let errores = 0;
  for (const id of lote) {
    try {
      const texto = await ctx.http.text(`https://pokepast.es/${id}/raw`);
      cache.pastes[id] = { texto: texto.slice(0, 20_000), fecha: hoy };
    } catch (err) {
      if (err instanceof HttpError && err.status === 404)
        cache.pastes[id] = { texto: null, fecha: hoy };
      else errores++;
    }
  }
  if (errores) avisos.push(`${errores} paste(s) no se pudieron descargar; se reintentará`);
  if (lote.length > 0 && errores === lote.length) throw new Error('PokéPaste no responde');
  await writeJson(cachePath, cache, false);

  // 2) Generar los candidatos enriquecidos.
  const candidatos: CandidatoEquipo[] = [];
  for (const base of conPaste) {
    const entry = cache.pastes[pasteId(base.pokepaste_url)!];
    if (!entry?.texto) continue;
    const r = enrichFromPaste(base, entry.texto, fuente.grupo, ctx);
    if (r.candidato) candidatos.push(r.candidato);
    if (r.aviso) avisos.push(r.aviso);
  }
  ctx.log.info(`${lote.length} paste(s) descargados, ${candidatos.length} equipos enriquecidos`);
  return {
    candidatos,
    modo: 'reemplazar',
    revisados: ids.length,
    torneosRevisados: 0,
    avisos: avisos.slice(0, 30),
  };
}
