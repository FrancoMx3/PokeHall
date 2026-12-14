import type { Division } from './schemas';

export interface Placement {
  puesto: number;
  /** Texto original cuando el puesto no es exacto, p. ej. "Top 4". */
  etiqueta: string | null;
  division: Division;
}

const WORDS: Record<string, number> = {
  champion: 1,
  campeon: 1,
  winner: 1,
  ganador: 1,
  first: 1,
  'runner up': 2,
  'runner-up': 2,
  runnerup: 2,
  finalist: 2,
  finalista: 2,
  subcampeon: 2,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
};

/**
 * Interpreta un puesto escrito a mano: "Champion", "Runner Up", "3rd", "1st", "5º", "Top 4",
 * "Champion (Seniors)". Devuelve null si no es un top 5 claro ("Top 8", "Peak 1st", "19th").
 */
export function parsePlacement(raw: string | number | null | undefined, maxPuesto = 5): Placement | null {
  if (raw === null || raw === undefined) return null;
  let text = String(raw).trim();
  if (!text) return null;
  let division: Division = 'masters';
  const div = /\((juniors?|seniors?|masters?)\)/i.exec(text);
  if (div) {
    const d = div[1]!.toLowerCase();
    division = d.startsWith('junior') ? 'junior' : d.startsWith('senior') ? 'senior' : 'masters';
    text = text.replace(div[0], '').trim();
  }
  const lower = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  // "Peak 1st" (ladder), "Top 500", rangos compuestos "24th & 32nd": no son puestos de torneo.
  if (/peak|ladder|&|\//.test(lower)) return null;

  if (WORDS[lower] !== undefined) return within({ puesto: WORDS[lower]!, etiqueta: null, division }, maxPuesto);
  const top = /^top\s*(\d+)$/.exec(lower);
  if (top) {
    const n = Number(top[1]);
    // "Top 4" = semifinalista sin desempate: lo registramos como 3º con su etiqueta original.
    if (n === 4) return within({ puesto: 3, etiqueta: 'Top 4', division }, maxPuesto);
    if (n <= 2) return within({ puesto: n, etiqueta: `Top ${n}`, division }, maxPuesto);
    return null;
  }
  const ord = /^(\d+)\s*(st|nd|rd|th|º|°|o|ª|er|do|ro|to)?(\s*place|\s*lugar|\s*puesto)?$/.exec(lower);
  if (ord) return within({ puesto: Number(ord[1]), etiqueta: null, division }, maxPuesto);
  return null;
}

function within(p: Placement, max: number): Placement | null {
  return p.puesto >= 1 && p.puesto <= max ? p : null;
}

export const PUESTO_LABEL: Record<number, string> = {
  1: 'Campeón',
  2: 'Subcampeón',
  3: '3.er puesto',
  4: '4.º puesto',
  5: '5.º puesto',
};

/**
 * Separa la división escrita en el nombre del torneo: "Worlds 2023 Yokohama (Seniors)" →
 * { nombre: "Worlds 2023 Yokohama", division: "senior" }. Sin marca, division = null.
 */
export function splitDivisionFromName(nombre: string): { nombre: string; division: Division | null } {
  // Con separador («Regional (Seniors)», «Regional - Junior») o sin él al final («Orlando Regionals Senior»).
  const m = /(?:\s*(?:\(|-|–|·)\s*|\s+)(juniors?|seniors?|masters?)(?:\s+division)?\s*\)?\s*$/i.exec(nombre);
  if (!m) return { nombre, division: null };
  const d = m[1]!.toLowerCase();
  return {
    nombre: nombre.slice(0, m.index).trim(),
    division: d.startsWith('junior') ? 'junior' : d.startsWith('senior') ? 'senior' : 'masters',
  };
}
