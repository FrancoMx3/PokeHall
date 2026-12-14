import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { compileAlias, DivisionSchema, type AliasConfig, type FormatsConfig, type PrioridadCampos } from '@pokehall/shared';

const BaseFuente = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  /** Nombre lógico usado en prioridades y en fuentes[] (varias pestañas comparten grupo). */
  grupo: z.string().regex(/^[a-z0-9-]+$/),
  nombre: z.string(),
  activa: z.boolean().default(true),
});

export const SheetFuenteSchema = BaseFuente.extend({
  tipo: z.literal('google-sheets-csv'),
  preset: z.enum(['vgcpastes', 'generico']).default('generico'),
  url: z.string().url(),
  formato: z.string(),
  /** Regulación fija de la pestaña; si falta se detecta por columna o por fecha. */
  regulacion: z.string().nullable().optional(),
});
export type SheetFuente = z.infer<typeof SheetFuenteSchema>;

export const LimitlessFuenteSchema = BaseFuente.extend({
  tipo: z.literal('limitless'),
  baseUrl: z.string().url(),
  juego: z.string().default('VGC'),
  formatos: z.array(z.string()),
  incluirCustom: z.boolean().default(true),
  minJugadores: z.number().int().min(0).default(64),
  desde: z.string().default('2024-01-01'),
  maxTorneosPorEjecucion: z.number().int().min(1).default(60),
  paginaTam: z.number().int().min(1).max(500).default(100),
  maxPaginas: z.number().int().min(1).default(30),
});
export type LimitlessFuente = z.infer<typeof LimitlessFuenteSchema>;

export const PokepasteFuenteSchema = BaseFuente.extend({
  tipo: z.literal('pokepaste'),
  maxPorEjecucion: z.number().int().min(0).default(400),
});
export type PokepasteFuente = z.infer<typeof PokepasteFuenteSchema>;

export const PokedataFuenteSchema = BaseFuente.extend({
  tipo: z.literal('pokedata'),
  baseUrl: z.string().url().default('https://www.pokedata.ovh'),
  /** Índices a recorrer: "nuevo" (/standings2/, desde 2025-09) y "antiguo" (/standingsVGC/). */
  indices: z.array(z.enum(['nuevo', 'antiguo'])).default(['nuevo', 'antiguo']),
  divisiones: z.array(DivisionSchema).default(['masters', 'senior', 'junior']),
  /** Las listas de equipos abiertas empiezan con la temporada 2023 (Escarlata y Púrpura). */
  desde: z.string().default('2022-11-01'),
  maxEventosPorEjecucion: z.number().int().min(1).default(40),
});
export type PokedataFuente = z.infer<typeof PokedataFuenteSchema>;

export const BulbapediaFuenteSchema = BaseFuente.extend({
  tipo: z.literal('bulbapedia-worlds'),
  apiUrl: z.string().url().default('https://bulbapedia.bulbagarden.net/w/api.php'),
  pagina: z.string().default('World Championships'),
  divisiones: z.array(DivisionSchema).default(['masters', 'senior', 'junior']),
  /** Año mínimo: antes de 2009 los equipos no eran de 6 o el formato no era VGC. */
  desdeAnio: z.number().int().default(2009),
  /**
   * Datos históricos fijos de cada Mundial (fecha de la final y, si se conoce, regulación).
   * Tienen prioridad sobre la ficha de Bulbapedia, que está tras un desafío de Cloudflare
   * y no siempre responde a clientes automáticos: así solo se pide la tabla de campeones.
   */
  mundiales: z.record(z.string().regex(/^\d{4}$/), z.object({ fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), regulacion: z.string().optional() })).default({}),
});
export type BulbapediaFuente = z.infer<typeof BulbapediaFuenteSchema>;

export const FuenteSchema = z.discriminatedUnion('tipo', [
  SheetFuenteSchema,
  LimitlessFuenteSchema,
  PokepasteFuenteSchema,
  PokedataFuenteSchema,
  BulbapediaFuenteSchema,
]);
export type Fuente = z.infer<typeof FuenteSchema>;

export const SourcesSchema = z.object({
  userAgent: z.string(),
  pausaMs: z.number().int().min(0),
  maxPuesto: z.number().int().min(1).max(5).default(5),
  excluirTorneos: z.array(z.string()).default([]),
  prioridad: z.record(z.string(), z.unknown()),
  fuentes: z.array(FuenteSchema),
  jugadores: z.object({ url: z.string().url().nullable(), archivoLocal: z.string().nullable().optional() }),
});
export type SourcesConfig = z.infer<typeof SourcesSchema>;

const SiteSchema = z.object({
  nombre: z.string(),
  siteUrl: z.string().url(),
  repoUrl: z.string().url(),
  solicitarPerfilUrl: z.string().url(),
  ocultarPerfilUrl: z.string().url(),
  horasDesactualizado: z.number().default(48),
});
export type SiteConfig = z.infer<typeof SiteSchema>;

const FormatsSchema = z.object({
  juegos: z.array(
    z.object({
      id: z.string(),
      nombre: z.string(),
      nombre_en: z.string(),
      corto: z.string(),
      generacion: z.number().int(),
      orden: z.number().int(),
    }),
  ),
  regulaciones: z.array(
    z.object({
      id: z.string(),
      formato: z.string(),
      juego: z.string(),
      nombre: z.string(),
      nombre_en: z.string(),
      corto: z.string(),
      alias: z.array(z.string()),
      limitless: z.string().nullable().optional(),
      showdown: z.string().nullable().optional(),
      desde: z.string().nullable().optional(),
      hasta: z.string().nullable().optional(),
      actual: z.boolean().optional(),
    }),
  ),
}).refine((f) => f.regulaciones.every((r) => f.juegos.some((j) => j.id === r.juego)), {
  message: 'Cada regulación debe pertenecer a un juego definido en "juegos"',
});

export interface LoadedConfig {
  sources: SourcesConfig;
  formats: FormatsConfig;
  aliasRaw: Record<string, Record<string, string>>;
  alias: AliasConfig;
  prioridad: PrioridadCampos;
  site: SiteConfig;
}

async function json(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8'));
}

function stripComments<T>(obj: T): T {
  if (Array.isArray(obj)) return obj.map(stripComments) as T;
  if (obj && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj).filter(([k]) => !k.startsWith('$')).map(([k, v]) => [k, stripComments(v)]),
    ) as T;
  }
  return obj;
}

/** Carga y valida todos los archivos de config/. Un error aquí sí detiene el recolector. */
export async function loadConfig(configDir: string, sourcesFile = 'sources.json'): Promise<LoadedConfig> {
  const sources = SourcesSchema.parse(stripComments(await json(join(configDir, sourcesFile))));
  const formats = FormatsSchema.parse(stripComments(await json(join(configDir, 'formats.json'))));
  const aliasRaw = stripComments((await json(join(configDir, 'alias.json'))) as Record<string, Record<string, string>>);
  const site = SiteSchema.parse(stripComments(await json(join(configDir, 'site.json'))));
  return {
    sources,
    formats,
    aliasRaw,
    alias: compileAlias(aliasRaw),
    prioridad: sources.prioridad as PrioridadCampos,
    site,
  };
}

/** Convierte una URL de Google Sheets (edición, vista o pubhtml) en su exportación CSV. */
export function sheetCsvUrl(url: string): string {
  const u = new URL(url);
  if (u.hostname !== 'docs.google.com') return url;
  if (/\/pub(html)?$/.test(u.pathname) || u.searchParams.get('output') === 'csv') {
    u.pathname = u.pathname.replace(/\/pubhtml$/, '/pub');
    u.searchParams.set('output', 'csv');
    return u.toString();
  }
  const m = /\/spreadsheets\/d\/([^/]+)/.exec(u.pathname);
  if (!m) return url;
  const gid = u.searchParams.get('gid') ?? /gid=(\d+)/.exec(u.hash)?.[1] ?? '0';
  return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=csv&gid=${gid}`;
}
