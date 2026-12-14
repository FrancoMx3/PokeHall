import { z } from 'zod';

/**
 * Modelo de datos de PokeHall.
 * Los nombres de campo están en español porque son el contrato público de los JSON
 * que consumen la web y el bot (ver docs/BITACORA.md).
 */

export const STAT_KEYS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const;
export type StatKey = (typeof STAT_KEYS)[number];

export const StatsSchema = z
  .object({
    hp: z.number().int().min(0).optional(),
    atk: z.number().int().min(0).optional(),
    def: z.number().int().min(0).optional(),
    spa: z.number().int().min(0).optional(),
    spd: z.number().int().min(0).optional(),
    spe: z.number().int().min(0).optional(),
  })
  .strict();
export type Stats = z.infer<typeof StatsSchema>;

export const DivisionSchema = z.enum(['masters', 'senior', 'junior']);
export type Division = z.infer<typeof DivisionSchema>;

export const PokemonSetSchema = z.object({
  /** Nombre a mostrar tal como lo escribe Showdown, p. ej. "Charizard-Mega-Y". */
  especie: z.string().min(1),
  /** Id normalizado de la especie base usado para la huella y las búsquedas, p. ej. "charizard". */
  especie_id: z.string().min(1),
  /** Forma concreta si la hay ("Mega-Y", "Rapid-Strike"), o null. */
  forma: z.string().nullable(),
  apodo: z.string().nullable().optional(),
  objeto: z.string().nullable(),
  habilidad: z.string().nullable(),
  teratipo: z.string().nullable(),
  naturaleza: z.string().nullable(),
  evs: StatsSchema.nullable(),
  ivs: StatsSchema.nullable(),
  nivel: z.number().int().min(1).max(100).nullable(),
  movimientos: z.array(z.string().min(1)).max(4),
});
export type PokemonSet = z.infer<typeof PokemonSetSchema>;

/** Referencia a la fuente que aportó un dato. */
export const FuenteRefSchema = z.object({
  fuente: z.string().min(1),
  url: z.string().url().nullable().optional(),
  id_externo: z.string().nullable().optional(),
});
export type FuenteRef = z.infer<typeof FuenteRefSchema>;

export const TorneoSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  /** Fecha ISO (YYYY-MM-DD). */
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  formato: z.string().min(1),
  regulacion: z.string().min(1),
  fuente_url: z.string().url().nullable(),
  /** Número de jugadores inscritos, si se conoce. */
  jugadores: z.number().int().min(0).nullable(),
  fuentes: z.array(FuenteRefSchema).default([]),
  organizador: z.string().nullable().optional(),
  online: z.boolean().nullable().optional(),
  pais: z.string().nullable().optional(),
});
export type Torneo = z.infer<typeof TorneoSchema>;

export const EquipoSchema = z.object({
  id: z.string().min(1),
  torneo_id: z.string().min(1),
  puesto: z.number().int().min(1).max(5),
  /** Texto original del puesto cuando no es exacto ("Top 4"). */
  etiqueta_puesto: z.string().nullable().optional(),
  division: DivisionSchema.default('masters'),
  jugador_id: z.string().min(1),
  /** Nombre del jugador tal como lo reporta la mejor fuente. */
  jugador_nombre: z.string().min(1),
  pais: z.string().nullable().optional(),
  huella: z.string().regex(/^[0-9a-f]{40}$/),
  formato: z.string().min(1),
  regulacion: z.string().min(1),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  fuentes: z.array(FuenteRefSchema).min(1),
  pokepaste_url: z.string().url().nullable().optional(),
  descripcion: z.string().nullable().optional(),
  reporte_url: z.string().url().nullable().optional(),
  codigo_alquiler: z.string().nullable().optional(),
  pokemon: z.array(PokemonSetSchema).length(6),
});
export type Equipo = z.infer<typeof EquipoSchema>;

export const RedesSchema = z.object({
  twitter: z.string().nullable().optional(),
  youtube: z.string().nullable().optional(),
  twitch: z.string().nullable().optional(),
  bluesky: z.string().nullable().optional(),
});
export type Redes = z.infer<typeof RedesSchema>;

export const JugadorSchema = z.object({
  id: z.string().min(1),
  nombre: z.string().min(1),
  alias: z.array(z.string()).default([]),
  pais: z.string().nullable(),
  division: DivisionSchema,
  redes: RedesSchema.default({}),
  oculto: z.boolean().default(false),
  /** true si el perfil se creó automáticamente a partir de resultados (sin fila en el Sheet). */
  automatico: z.boolean().default(false),
});
export type Jugador = z.infer<typeof JugadorSchema>;

/** Caso que un humano debe revisar; nunca se fusiona automáticamente. */
export const RevisionSchema = z.object({
  tipo: z.enum([
    'equipo_distinto_mismo_jugador',
    'posible_alias',
    'clasificacion_contradictoria',
    'posible_homonimo',
    'especie_desconocida',
    'puesto_duplicado',
    'resultado_duplicado',
    'alias_automatico',
    'regulacion_nueva',
    'especie_nueva',
  ]),
  mensaje: z.string(),
  torneo_id: z.string().nullable(),
  jugador: z.string().nullable(),
  fuentes: z.array(z.string()),
  detalle: z.record(z.string(), z.unknown()).default({}),
});
export type Revision = z.infer<typeof RevisionSchema>;

export const StatusFuenteSchema = z.object({
  fuente: z.string(),
  ok: z.boolean(),
  omitida: z.boolean().default(false),
  revisados: z.number().int().min(0),
  nuevos: z.number().int().min(0),
  errores: z.array(z.string()),
  avisos: z.array(z.string()).default([]),
});
export type StatusFuente = z.infer<typeof StatusFuenteSchema>;

export const StatusSchema = z.object({
  fecha: z.string(),
  duracion_ms: z.number().min(0),
  torneos_revisados: z.number().int().min(0),
  torneos_nuevos: z.number().int().min(0),
  equipos_nuevos: z.number().int().min(0),
  totales: z.object({ torneos: z.number(), equipos: z.number(), jugadores: z.number() }),
  revisar: z.number().int().min(0),
  fuentes: z.array(StatusFuenteSchema),
});
export type Status = z.infer<typeof StatusSchema>;

/**
 * Equipo "candidato" tal como lo entrega un adaptador, antes de la fusión.
 * Aún no tiene id, huella ni jugador_id definitivos.
 */
export const CandidatoEquipoSchema = z.object({
  fuente: z.string().min(1),
  torneo: z.object({
    nombre: z.string().min(1),
    fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    formato: z.string().min(1),
    regulacion: z.string().min(1),
    url: z.string().url().nullable(),
    jugadores: z.number().int().min(0).nullable(),
    id_externo: z.string().nullable().optional(),
    organizador: z.string().nullable().optional(),
    online: z.boolean().nullable().optional(),
  }),
  puesto: z.number().int().min(1).max(5),
  etiqueta_puesto: z.string().nullable().optional(),
  division: DivisionSchema.default('masters'),
  jugador: z.string().min(1),
  pais: z.string().nullable().optional(),
  url: z.string().url().nullable().optional(),
  id_externo: z.string().nullable().optional(),
  pokepaste_url: z.string().url().nullable().optional(),
  descripcion: z.string().nullable().optional(),
  reporte_url: z.string().url().nullable().optional(),
  codigo_alquiler: z.string().nullable().optional(),
  pokemon: z.array(PokemonSetSchema).length(6),
});
export type CandidatoEquipo = z.infer<typeof CandidatoEquipoSchema>;
