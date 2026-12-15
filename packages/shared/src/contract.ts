import type { JuegoDef, RegulacionDef } from './regulation';
import type { Division, Equipo, Jugador, Redes } from './schemas';

/**
 * Contrato de los JSON publicados en web/public/data/ (los leen la web y el bot por URL).
 * Cambiar estos tipos es un cambio de contrato: actualiza DATA_VERSION y docs/BITACORA.md.
 */
export const DATA_VERSION = 8;

export interface RegResumen extends RegulacionDef {
  equipos: number;
  torneos: number;
  ultima_fecha: string | null;
  /** Las 3 especies más usadas en el top 5 de la regulación (v3). */
  top: string[];
}

export interface JuegoResumen extends JuegoDef {
  equipos: number;
  torneos: number;
  /** Especie más usada en el top 5 de todo el juego: su «emblema» en la portada (v3). */
  emblema: string | null;
}

export interface Manifest {
  version: number;
  generado: string;
  /** Juegos con al menos una regulación con equipos, en orden de presentación. */
  juegos: JuegoResumen[];
  regulaciones: RegResumen[];
  totales: { torneos: number; equipos: number; jugadores: number; especies: number };
}

export interface TorneoResumen {
  id: string;
  nombre: string;
  fecha: string;
  formato: string;
  regulacion: string;
  jugadores: number | null;
  fuente_url: string | null;
  fuentes: string[];
  equipos: number;
  campeon: { jugador_id: string; jugador_nombre: string; especies: string[] } | null;
}

export interface JugadorResumen {
  id: string;
  nombre: string;
  pais: string | null;
  division: Division;
  /** true solo para Masters no ocultos: tienen placa de honor con detalle y redes. */
  perfil: boolean;
  titulos: number;
  podios: number;
  top5: number;
  mejor: number;
  regulaciones: string[];
  ultimo: string;
  especies_top: string[];
  /** Por regulación: [títulos, podios (1.º-2.º), top 5]. Permite rankings por formato (v3). */
  por_reg: Record<string, [number, number, number]>;
}

export interface JugadorDetalle {
  jugador: Pick<Jugador, 'id' | 'nombre' | 'alias' | 'pais' | 'division'> & { redes: Redes };
  resumen: JugadorResumen;
  equipos: Equipo[];
  por_regulacion: { regulacion: string; equipos: number; mejor: number; titulos: number }[];
  pokemon_top: { especie: string; especie_id: string; usos: number }[];
}

export interface TorneoDetalle {
  torneo: TorneoResumen & { organizador?: string | null; online?: boolean | null };
  equipos: Equipo[];
}

/** Referencia compacta a un equipo para listas largas y para el bot. */
export interface EquipoRef {
  id: string;
  t: string;
  tn: string;
  f: string;
  p: number;
  r: string;
  j: string;
  jid: string;
  d: Division;
  e: string[];
}

export interface Recientes {
  campeones: EquipoRef[];
  torneos: TorneoResumen[];
}

export interface UsoItem {
  n: string;
  c: number;
}

export interface EspecieStats {
  id: string;
  especie: string;
  usos: number;
  pct: number;
  titulos: number;
  objetos: UsoItem[];
  habilidades: UsoItem[];
  teratipos: UsoItem[];
  movimientos: UsoItem[];
  companeros: UsoItem[];
  /**
   * Equipos de esta especie en los que la fuente publica cada dato del set (v5). Es el denominador de
   * objetos, habilidades, teratipos y movimientos: muchas fuentes solo dan las especies, y dividir entre
   * todos los equipos infravaloraría cada porcentaje.
   */
  muestras: Muestras;
}

export interface Muestras {
  objetos: number;
  habilidades: number;
  teratipos: number;
  movimientos: number;
}

/** Un periodo (mes o semana) de la evolución del uso. */
export interface PuntoTendencia {
  /** Primer y último día del periodo (YYYY-MM-DD). */
  desde: string;
  hasta: string;
  equipos: number;
  /** Porcentaje (0–100, un decimal) de los equipos del periodo que llevan cada especie del ranking. */
  uso: Record<string, number>;
}

export interface MetaStats {
  regulacion: string;
  equipos: number;
  torneos: number;
  /** Campeonatos disputados (equipos campeones: uno por torneo y división; v5). Referencia de los títulos. */
  campeones: number;
  especies: EspecieStats[];
  nucleos: { a: string; b: string; usos: number; pct: number }[];
  /** Uso (%) de TODAS las especies de la regulación, también las que no entran en `especies` (v5). */
  uso: Record<string, number>;
  /**
   * Fracción (0–1) de Pokémon de la regulación con cada dato del set (v5). Una sección con muy poca
   * cobertura (teratipos en Champions, que no tiene Teracristal) no se muestra.
   */
  cobertura: Muestras;
  /**
   * Evolución del uso de las especies del ranking (v5; sustituye a `timeline`). Por meses si hay al
   * menos 3 meses representativos; si no, por semanas. Solo incluye periodos con datos suficientes
   * (≥ 10 equipos y ≥ 5 % de la regulación): sin ellos un único torneo pequeño decidiría la línea.
   */
  tendencia: { unidad: 'mes' | 'semana'; puntos: PuntoTendencia[] };
}

/** [anchoLienzo, altoLienzo, x, y, ancho, alto, fotogramas] (ver DexData.sprites). */
export type SpriteGeom = [number, number, number, number, number, number, number];

export interface DexData {
  /**
   * `p: 1` (v5): especie provisional, ya jugada en torneos pero que Pokémon Showdown aún no incluye en su
   * Pokédex (un Pokémon o una mega recién lanzados). Sin tipos ni estadísticas hasta que Showdown la añada.
   */
  species: Record<string, { n: string; t: string[]; num: number; bs?: Record<string, number>; a?: string[]; p?: 1 }>;
  moves: Record<string, { n: string; t: string; c: 'Physical' | 'Special' | 'Status' }>;
  /**
   * especie (id) -> ruta relativa de sprite animado (`a`) y estático (`s`) dentro de /sprites, y desde v4
   * su geometría (`am`, `sm`): [anchoLienzo, altoLienzo, x, y, ancho, alto, fotogramas] de los píxeles
   * visibles. La web la usa para apoyar al Pokémon sobre su plataforma y animar los sprites estáticos.
   */
  sprites: Record<string, { a?: string; s?: string; am?: SpriteGeom; sm?: SpriteGeom }>;
}

export function toRef(e: Equipo, torneoNombre: string): EquipoRef {
  return {
    id: e.id,
    t: e.torneo_id,
    tn: torneoNombre,
    f: e.fecha,
    p: e.puesto,
    r: e.regulacion,
    j: e.jugador_nombre,
    jid: e.jugador_id,
    d: e.division,
    e: e.pokemon.map((p) => p.especie),
  };
}

// ---- Índices compactos (bot/*.json): tuplas para minimizar el tamaño; los usan el bot y el autocompletado de la web ----
export type IndiceJugador = [id: string, nombre: string, perfil: 0 | 1, titulos: number, top5: number, pais: string | null];
export type IndiceTorneo = [id: string, nombre: string, fecha: string, regulacion: string, jugadores: number];
export type IndiceEspecie = [id: string, nombre: string, usos: number];
