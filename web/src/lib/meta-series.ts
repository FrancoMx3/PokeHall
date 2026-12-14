import type { MetaStats } from '@pokehall/shared';

/**
 * Un mes con menos equipos que esto no dice nada del meta (un único torneo pequeño lo decide todo):
 * al menos 10 equipos y al menos el 5 % de los de toda la regulación (los restos de una regulación ya
 * sustituida, como 15 equipos de M-C en diciembre, no son su tendencia).
 */
export const MIN_EQUIPOS_MES = 10;
export const MIN_FRACCION_MES = 0.05;

export interface PuntoSerie {
  mes: string;
  /** Porcentaje (0–100) de los equipos del mes que llevan la especie. */
  pct: number;
  equipos: number;
}

/**
 * Serie de uso mensual de una especie. Se omiten los meses con muy pocos equipos (ruido: el primer o
 * el último día de una regulación) para que la tendencia refleje el meta y no un torneo suelto.
 */
export function monthlySeries(
  meta: Pick<MetaStats, 'timeline' | 'equipos'>,
  especieId: string,
): PuntoSerie[] {
  const minimo = Math.max(MIN_EQUIPOS_MES, meta.equipos * MIN_FRACCION_MES);
  return meta.timeline
    .filter((m) => m.equipos >= minimo)
    .map((m) => ({ mes: m.mes, pct: m.uso[especieId] ?? 0, equipos: m.equipos }));
}

/** Variación entre el primer y el último mes de la serie, en puntos porcentuales. */
export function seriesDelta(serie: PuntoSerie[]): number | null {
  if (serie.length < 2) return null;
  return Math.round((serie[serie.length - 1]!.pct - serie[0]!.pct) * 10) / 10;
}

/**
 * Regulación inmediatamente anterior del mismo juego con equipos (M-D → M-C). Sirve para comparar el
 * uso de un Pokémon entre una regulación y la anterior.
 */
export function previousRegulation<
  R extends { id: string; juego: string; desde?: string | null; equipos: number },
>(regulaciones: readonly R[], id: string): R | null {
  const actual = regulaciones.find((r) => r.id === id);
  if (!actual?.desde) return null;
  return (
    regulaciones
      .filter(
        (r) => r.juego === actual.juego && r.equipos > 0 && r.desde && r.desde < actual.desde!,
      )
      .sort((a, b) => b.desde!.localeCompare(a.desde!))[0] ?? null
  );
}
