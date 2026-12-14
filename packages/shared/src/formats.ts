import { toId } from './normalize';
import type { FormatsConfig, JuegoDef, RegulacionDef } from './regulation';

/**
 * Regulación tal como se escribe en config/formats.json (o como la registra el autodescubrimiento).
 * Solo `id` y `juego` son obligatorios: el resto se deduce (ver `expandFormats`).
 */
export type RegulacionEntrada = Pick<RegulacionDef, 'id' | 'juego'> &
  Partial<Omit<RegulacionDef, 'id' | 'juego'>> & {
    /** Fecha en que el recolector la detectó sola (solo en data/regulaciones-detectadas.json). */
    detectada?: string;
  };

/** Juego tal como se escribe en config/formats.json. */
export type JuegoEntrada = JuegoDef;

export interface FormatsEntrada {
  juegos: JuegoEntrada[];
  regulaciones: RegulacionEntrada[];
}

const DAY_MS = 86_400_000;
const diaAnterior = (fecha: string) => new Date(Date.parse(fecha) - DAY_MS).toISOString().slice(0, 10);

/** Código visible de una regulación a partir de su id: "m-e" → "M-E". */
export function regulationCode(id: string): string {
  return id.toUpperCase();
}

/**
 * Completa las regulaciones con valores por defecto para que añadir una nueva sea una sola línea:
 *
 *   { "id": "m-e", "juego": "champions", "desde": "2027-03-04" }
 *
 * - `corto` = código ("M-E"); `nombre` = "Regulación M-E"; `nombre_en` = "Regulation M-E".
 * - `alias` = variantes habituales ("Reg M-E", "Regulation Set M-E", "Champions M-E"…; «regme» ya coincide
 *   con «Reg M-E» al comparar por id) si no
 *   se escriben a mano.
 * - `limitless` = el código, si el juego declara `limitlessIgualCodigo`.
 * - `hasta` = el día anterior al `desde` de la siguiente regulación del mismo juego, si no se indica.
 * - `actual` = la regulación más reciente ya empezada del juego más reciente (si ninguna lo fija a mano).
 */
export function expandFormats(entrada: FormatsEntrada, hoy = new Date().toISOString().slice(0, 10)): FormatsConfig {
  const juegos = new Map(entrada.juegos.map((j) => [j.id, j]));
  const regulaciones: RegulacionDef[] = entrada.regulaciones.map((r) => {
    const juego = juegos.get(r.juego);
    if (!juego) throw new Error(`La regulación "${r.id}" usa el juego "${r.juego}", que no está en "juegos"`);
    const codigo = r.corto ?? regulationCode(r.id);
    // Sin alias propios se generan las variantes habituales; con alias propios se respetan tal cual.
    const alias = r.alias ?? [
      codigo,
      `Reg ${codigo}`,
      `Regulation ${codigo}`,
      `Regulation Set ${codigo}`,
      `${juego.corto} ${codigo}`,
    ];
    const { detectada: _detectada, ...resto } = r;
    return {
      ...resto,
      formato: r.formato ?? 'vgc',
      nombre: r.nombre ?? `Regulación ${codigo}`,
      nombre_en: r.nombre_en ?? `Regulation ${codigo}`,
      corto: codigo,
      // Sin duplicados (por id normalizado), conservando la primera grafía.
      alias: alias.filter((a, i) => alias.findIndex((b) => toId(b) === toId(a)) === i),
      limitless: r.limitless !== undefined ? r.limitless : juego.limitlessIgualCodigo ? codigo : null,
    };
  });

  // Fin de vigencia implícito: el día antes de que empiece la siguiente del mismo juego.
  for (const r of regulaciones) {
    if (!r.desde || r.hasta) continue;
    const siguiente = regulaciones
      .filter((x) => x.juego === r.juego && x.desde && x.desde > r.desde!)
      .sort((a, b) => a.desde!.localeCompare(b.desde!))[0];
    if (siguiente) r.hasta = diaAnterior(siguiente.desde!);
  }

  // Regulación actual: la fijada a mano o la última ya empezada del juego más reciente.
  if (!regulaciones.some((r) => r.actual)) {
    const ordenJuego = (id: string) => juegos.get(id)?.orden ?? Infinity;
    const vigente = regulaciones
      .filter((r) => r.desde && r.desde <= hoy && (!r.hasta || r.hasta >= hoy))
      .sort((a, b) => ordenJuego(a.juego) - ordenJuego(b.juego) || b.desde!.localeCompare(a.desde!))[0];
    if (vigente) vigente.actual = true;
  }

  // Más reciente primero dentro de cada juego, como en los filtros.
  const ordenJuego = (id: string) => juegos.get(id)?.orden ?? Infinity;
  const pos = new Map(entrada.regulaciones.map((r, i) => [r.id, i]));
  regulaciones.sort(
    (a, b) =>
      ordenJuego(a.juego) - ordenJuego(b.juego) ||
      (b.desde ?? '').localeCompare(a.desde ?? '') ||
      pos.get(a.id)! - pos.get(b.id)!,
  );
  return { juegos: [...juegos.values()], regulaciones };
}

/**
 * Une config/formats.json con las regulaciones y los juegos detectados automáticamente. La config
 * manda: si alguien escribe a mano una regulación o un juego detectado, se usa su versión.
 */
export function withDetectedRegulations(
  entrada: FormatsEntrada,
  detectadas: RegulacionEntrada[],
  juegosDetectados: JuegoEntrada[] = [],
): FormatsEntrada {
  const ids = new Set(entrada.regulaciones.map((r) => r.id));
  const juegos = new Set(entrada.juegos.map((j) => j.id));
  return {
    juegos: [...entrada.juegos, ...juegosDetectados.filter((j) => !juegos.has(j.id))],
    regulaciones: [...entrada.regulaciones, ...detectadas.filter((r) => !ids.has(r.id))],
  };
}
