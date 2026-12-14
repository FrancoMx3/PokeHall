import type { MetaStats, Muestras } from '@pokehall/shared';

export interface PuntoSerie {
  desde: string;
  hasta: string;
  /** Porcentaje (0–100) de los equipos del periodo que llevan la especie. */
  pct: number;
  equipos: number;
}

/**
 * Serie de uso de una especie a partir de `MetaStats.tendencia`. El recolector ya filtra los periodos
 * con pocos equipos e incluye todas las especies del ranking, así que una ausencia es un 0 % real.
 */
export function trendSeries(meta: Pick<MetaStats, 'tendencia'>, especieId: string): PuntoSerie[] {
  return meta.tendencia.puntos.map((p) => ({ desde: p.desde, hasta: p.hasta, equipos: p.equipos, pct: p.uso[especieId] ?? 0 }));
}

/** Variación entre el primer y el último periodo de la serie, en puntos porcentuales. */
export function seriesDelta(serie: PuntoSerie[]): number | null {
  if (serie.length < 2) return null;
  return Math.round((serie[serie.length - 1]!.pct - serie[0]!.pct) * 10) / 10;
}

/** Diferencia en puntos porcentuales con un decimal (evita -0 y errores de coma flotante). */
export function pointsDelta(antes: number, despues: number): number {
  const d = Math.round((despues - antes) * 10) / 10;
  return d === 0 ? 0 : d;
}

/**
 * Regulación inmediatamente anterior del mismo juego con equipos (M-D → M-C). Sirve para comparar el
 * uso de un Pokémon entre una regulación y la anterior.
 */
export function previousRegulation<R extends { id: string; juego: string; desde?: string | null; equipos: number }>(
  regulaciones: readonly R[],
  id: string,
): R | null {
  const actual = regulaciones.find((r) => r.id === id);
  if (!actual?.desde) return null;
  return (
    regulaciones
      .filter((r) => r.juego === actual.juego && r.equipos > 0 && r.desde && r.desde < actual.desde!)
      .sort((a, b) => b.desde!.localeCompare(a.desde!))[0] ?? null
  );
}

/** Uso (%) de una especie en una regulación; 0 si ningún equipo del top 5 la llevó. */
export function usageIn(meta: Pick<MetaStats, 'uso'>, especieId: string): number {
  return meta.uso[especieId] ?? 0;
}

/**
 * Por debajo de este número de equipos, un solo equipo mueve los porcentajes varios puntos: la web lo
 * advierte para que nadie saque conclusiones de una muestra mínima (VGC 2009 tiene 2 equipos).
 */
export const MUESTRA_PEQUENA = 50;

/** Puntos porcentuales que vale un equipo en una muestra de `n` equipos. */
export function pointsPerTeam(n: number): number {
  return n ? Math.round((100 / n) * 10) / 10 : 0;
}

/** Una sección de sets solo tiene sentido si las fuentes publican ese dato en buena parte de la regulación. */
export const COBERTURA_MINIMA = 0.2;

export const SECCIONES_SET = ['objetos', 'habilidades', 'teratipos', 'movimientos'] as const satisfies readonly (keyof Muestras)[];

/**
 * Secciones de sets que se muestran en una regulación: las mismas para todas sus especies (así todas las
 * fichas tienen la misma estructura). Teratipos no aparece en juegos sin Teracristal.
 */
export function visibleSections(meta: Pick<MetaStats, 'cobertura'>): (keyof Muestras)[] {
  return SECCIONES_SET.filter((k) => meta.cobertura[k] >= COBERTURA_MINIMA);
}

/**
 * Porcentaje entero para listas de uso. Nunca muestra «0 %» para algo que sí aparece (sería falso):
 * lo que no llega al 1 % se indica como «<1».
 */
export function formatShare(c: number, n: number): string {
  if (!n || !c) return '0';
  const pct = (c / n) * 100;
  return pct < 1 ? '<1' : String(Math.round(pct));
}

/** Escala del eje vertical: de 0 a un máximo «redondo» por encima del valor más alto (máximo 100). */
export function niceMax(valores: number[]): number {
  const max = Math.max(0, ...valores);
  if (max <= 0) return 10;
  const paso = max > 50 ? 20 : max > 20 ? 10 : 5;
  return Math.min(100, Math.ceil((max * 1.08) / paso) * paso);
}
