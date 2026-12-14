const MONTHS: Record<string, number> = {
  jan: 1, ene: 1, feb: 2, mar: 3, apr: 4, abr: 4, may: 5, jun: 6, jul: 7, aug: 8, ago: 8,
  sep: 9, set: 9, oct: 10, nov: 11, dec: 12, dic: 12,
};

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Interpreta fechas escritas a mano y las devuelve en ISO (YYYY-MM-DD) o null.
 * Acepta: "2026-12-12", "12 Dec 2026", "Dec 12, 2026", "12/12/2026" (día/mes/año), ISO con hora.
 */
export function parseDateLoose(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw.trim();
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t))) return valid(+m[1]!, +m[2]!, +m[3]!);
  if ((m = /^(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})$/i.exec(t)))
    return valid(+m[3]!, MONTHS[m[2]!.toLowerCase()] ?? 0, +m[1]!);
  if ((m = /^([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/i.exec(t)))
    return valid(+m[3]!, MONTHS[m[1]!.toLowerCase()] ?? 0, +m[2]!);
  if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t))) return valid(+m[3]!, +m[2]!, +m[1]!);
  return null;
}

function valid(y: number, mo: number, d: number): string | null {
  if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/**
 * Primer día de un rango de fechas en inglés, como los publican Play! Pokémon y Bulbapedia:
 * "October 9-11, 2026" / "August 11–13, 2023" / "May 31 - June 2, 2024" → "2026-10-09"…
 */
export function parseEventDate(text: string): string | null {
  const year = /(\d{4})\s*$/.exec(text.trim())?.[1];
  const m = /([a-z]{3})[a-z]*\.?\s+(\d{1,2})/i.exec(text);
  if (!year || !m) return null;
  return valid(+year, MONTHS[m[1]!.toLowerCase()] ?? 0, +m[2]!);
}
