import { toId, type JugadorResumen } from '@pokehall/shared';

export const ORDENES = ['titulos', 'regs', 'top5'] as const;
export type Orden = (typeof ORDENES)[number];

export interface FiltroJugadores {
  /** Regulaciones elegidas; vacío = todas. */
  regs: string[];
  /** Código ISO del país; vacío = todos. */
  /** Códigos ISO de país; vacío = todos. */
  paises: string[];
  /** División; vacío = todas. */
  division: string;
  q: string;
  orden: Orden;
}

/** Totales de un jugador limitados a las regulaciones elegidas. */
export interface Fila {
  j: JugadorResumen;
  titulos: number;
  podios: number;
  top5: number;
  /** Regulaciones (de las elegidas) en las que ganó al menos un torneo. */
  ganadas: string[];
}

/**
 * Ranking de jugadores limitado a las regulaciones elegidas: suma títulos, finales y top 5 solo de
 * esas regulaciones y descarta a quien no tenga ningún top 5 en ellas.
 */
export function rankPlayers(jugadores: JugadorResumen[], f: FiltroJugadores): Fila[] {
  const query = toId(f.q);
  const filas: Fila[] = [];
  for (const j of jugadores) {
    if (f.division && j.division !== f.division) continue;
    if (f.paises.length && (!j.pais || !f.paises.includes(j.pais))) continue;
    if (query && !toId(j.nombre).includes(query) && !j.id.includes(query)) continue;
    // Datos anteriores a la v3 (p. ej. en la caché de la PWA) no traen por_reg: se usa el total.
    const porReg = j.por_reg ?? (f.regs.length ? {} : { todas: [j.titulos, j.podios, j.top5] as [number, number, number] });
    const regs = f.regs.length ? f.regs : Object.keys(porReg);
    let titulos = 0;
    let podios = 0;
    let top5 = 0;
    const ganadas: string[] = [];
    for (const r of regs) {
      const v = porReg[r];
      if (!v) continue;
      titulos += v[0];
      podios += v[1];
      top5 += v[2];
      if (v[0] > 0 && r !== 'todas') ganadas.push(r);
    }
    if (top5 > 0) filas.push({ j, titulos, podios, top5, ganadas });
  }
  const cmp: Record<Orden, (a: Fila, b: Fila) => number> = {
    titulos: (a, b) => b.titulos - a.titulos || b.podios - a.podios || b.top5 - a.top5,
    regs: (a, b) => b.ganadas.length - a.ganadas.length || b.titulos - a.titulos || b.top5 - a.top5,
    top5: (a, b) => b.top5 - a.top5 || b.titulos - a.titulos || b.podios - a.podios,
  };
  return filas.sort((a, b) => cmp[f.orden](a, b) || a.j.nombre.localeCompare(b.j.nombre));
}

