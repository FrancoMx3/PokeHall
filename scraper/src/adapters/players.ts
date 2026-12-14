import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { csvToObjects, JugadorSchema, normalizeCountry, parseCsv, toId, type Jugador } from '@pokehall/shared';
import { sheetCsvUrl, type LoadedConfig } from '../config';
import type { PoliteHttp } from '../http';
import type { Logger } from '../log';

export interface PlayersResult {
  jugadores: Jugador[];
  avisos: string[];
  origen: string;
}

const truthy = (v: string | undefined) => /^(true|verdadero|si|sí|yes|1|x)$/i.test((v ?? '').trim());

/** Normaliza un handle o URL de red social a URL completa. */
function social(kind: 'twitter' | 'youtube' | 'twitch' | 'bluesky', raw: string | undefined): string | null {
  const v = (raw ?? '').trim();
  if (!v || v === '-') return null;
  if (/^https?:\/\//i.test(v)) return v;
  const handle = v.replace(/^@/, '');
  switch (kind) {
    case 'twitter':
      return `https://x.com/${handle}`;
    case 'youtube':
      return `https://www.youtube.com/@${handle}`;
    case 'twitch':
      return `https://www.twitch.tv/${handle}`;
    case 'bluesky':
      return `https://bsky.app/profile/${handle.includes('.') ? handle : `${handle}.bsky.social`}`;
  }
}

/**
 * Lee el Sheet de jugadores (id, nombre, alias;separados, pais, division, twitter, youtube, twitch,
 * bluesky, oculto). Si no hay URL configurada, usa el CSV local de config/.
 */
export async function loadPlayers(
  config: LoadedConfig,
  http: PoliteHttp,
  rootDir: string,
  log: Logger,
): Promise<PlayersResult> {
  const { url, archivoLocal } = config.sources.jugadores;
  let text: string;
  let origen: string;
  if (url) {
    text = await http.text(sheetCsvUrl(url));
    origen = 'sheet';
  } else if (archivoLocal) {
    text = await readFile(resolve(rootDir, archivoLocal), 'utf8').catch(() => '');
    origen = archivoLocal;
  } else return { jugadores: [], avisos: [], origen: 'ninguno' };

  const avisos: string[] = [];
  const jugadores: Jugador[] = [];
  const seen = new Set<string>();
  csvToObjects(parseCsv(text)).forEach((row, i) => {
    const id = toId(row.id || row.nombre);
    if (!id) return;
    if (seen.has(id)) {
      avisos.push(`Jugador duplicado en el Sheet: ${id}`);
      return;
    }
    const div = toId(row.division);
    const parsed = JugadorSchema.safeParse({
      id,
      nombre: row.nombre || row.id,
      alias: (row.alias ?? '')
        .split(';')
        .map((a) => a.trim())
        .filter(Boolean),
      pais: normalizeCountry(row.pais),
      division: div.startsWith('junior') ? 'junior' : div.startsWith('senior') ? 'senior' : 'masters',
      redes: {
        twitter: social('twitter', row.twitter),
        youtube: social('youtube', row.youtube),
        twitch: social('twitch', row.twitch),
        bluesky: social('bluesky', row.bluesky),
      },
      oculto: truthy(row.oculto),
      automatico: false,
    });
    if (!parsed.success) {
      avisos.push(`Fila ${i + 2} del Sheet de jugadores inválida: ${parsed.error.issues[0]?.message}`);
      return;
    }
    seen.add(id);
    jugadores.push(parsed.data);
  });
  log.info(`${jugadores.length} perfiles de jugador cargados (${origen})`);
  return { jugadores, avisos, origen };
}
