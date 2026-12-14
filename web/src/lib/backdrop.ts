import type { Manifest } from '@pokehall/shared';

/**
 * Escenas del fondo decorativo: cada sección coloca la Poké Ball de línea fina y las siluetas de
 * Pokémon en un sitio distinto, y al navegar se desplazan de una escena a la siguiente. Todo es
 * decorativo (aria-hidden) y solo usa transform/opacity.
 */
export interface Hueco {
  /** Posición en % del viewport (esquina superior izquierda del elemento). */
  x: number;
  y: number;
  /** Escala relativa al tamaño base de la silueta. */
  escala: number;
  /** Mirar a la izquierda (los sprites miran a la izquierda por defecto) o a la derecha. */
  espejo: boolean;
}

export interface Escena {
  clave: string;
  bola: { x: number; y: number; escala: number; giro: number };
  siluetas: [Hueco, Hueco];
}

const ESCENAS: Record<string, Omit<Escena, 'clave'>> = {
  inicio: {
    bola: { x: 58, y: -26, escala: 1.15, giro: 0 },
    siluetas: [
      { x: -4, y: 58, escala: 1.1, espejo: true },
      { x: 78, y: 46, escala: 0.8, espejo: false },
    ],
  },
  buscar: {
    bola: { x: -22, y: -18, escala: 1, giro: 70 },
    siluetas: [
      { x: 80, y: 60, escala: 1, espejo: false },
      { x: 2, y: 64, escala: 0.7, espejo: true },
    ],
  },
  torneos: {
    bola: { x: 62, y: 44, escala: 1.05, giro: 140 },
    siluetas: [
      { x: -2, y: 24, escala: 0.9, espejo: true },
      { x: 82, y: 8, escala: 0.65, espejo: false },
    ],
  },
  jugadores: {
    bola: { x: -26, y: 40, escala: 1.1, giro: 210 },
    siluetas: [
      { x: 80, y: 52, escala: 1.05, espejo: false },
      { x: 84, y: 12, escala: 0.6, espejo: false },
    ],
  },
  meta: {
    bola: { x: 66, y: -30, escala: 0.95, giro: 280 },
    siluetas: [
      { x: -3, y: 50, escala: 1, espejo: true },
      { x: 84, y: 66, escala: 0.75, espejo: false },
    ],
  },
  equipo: {
    bola: { x: 70, y: 10, escala: 0.9, giro: 330 },
    siluetas: [
      { x: -4, y: 62, escala: 0.95, espejo: true },
      { x: 40, y: 78, escala: 0.6, espejo: true },
    ],
  },
  acerca: {
    bola: { x: -20, y: 20, escala: 1.2, giro: 400 },
    siluetas: [
      { x: 78, y: 54, escala: 1, espejo: false },
      { x: 66, y: 4, escala: 0.55, espejo: false },
    ],
  },
};

/** Sección (primer segmento de la ruta) → escena. Las fichas comparten escena con su listado. */
const ALIAS: Record<string, string> = {
  '': 'inicio',
  jugador: 'jugadores',
  torneo: 'torneos',
};

export function sceneFor(pathname: string): Escena {
  const seg = pathname.split('/').filter(Boolean)[0] ?? '';
  const clave = ALIAS[seg] ?? (seg in ESCENAS ? seg : 'inicio');
  return { clave, ...ESCENAS[clave]! };
}

/** Orden estable de secciones: decide qué Pokémon del grupo aparece en cada una. */
const ORDEN = Object.keys(ESCENAS);

/**
 * Pokémon del fondo: los más usados de la regulación vigente y el emblema de cada juego. Así el fondo
 * cambia solo con el meta, sin elegir a mano.
 */
export function silhouettePool(
  manifest: Pick<Manifest, 'regulaciones' | 'juegos'> | null,
): string[] {
  if (!manifest) return [];
  const vigentes = manifest.regulaciones.filter((r) => r.actual && r.equipos > 0);
  const lista = [...vigentes.flatMap((r) => r.top), ...manifest.juegos.map((j) => j.emblema)];
  return [...new Set(lista.filter((e): e is string => Boolean(e)))].slice(0, 8);
}

/** Las dos especies de la escena: rotan por el grupo para que cada sección muestre otras. */
export function silhouettesFor(clave: string, pool: string[]): [string | null, string | null] {
  if (pool.length === 0) return [null, null];
  const i = Math.max(0, ORDEN.indexOf(clave)) * 2;
  const a = pool[i % pool.length]!;
  const b = pool.length > 1 ? pool[(i + 1) % pool.length]! : null;
  return [a, b === a ? null : b];
}
