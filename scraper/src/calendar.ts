import { join } from 'node:path';
import { readJson, writeJson } from './fsutil';

/**
 * Calendario observado de regulaciones.
 *
 * Las regulaciones de Escarlata y Púrpura se repitieron en distintas temporadas, así que una fecha no
 * basta para saber qué regulación se jugó. El adaptador de Limitless registra aquí cada torneo grande
 * con formato explícito (fecha, regulación, jugadores); las fuentes que no indican la regulación
 * (eventos oficiales de pokedata, Mundiales de Bulbapedia) la deducen por mayoría de jugadores en
 * los días cercanos. Se guarda en data/cache/calendario-regulaciones.json.
 */
export interface Calendario {
  version: 1;
  /** id de torneo de Limitless -> [fecha YYYY-MM-DD, id de regulación, jugadores] */
  torneos: Record<string, [string, string, number]>;
}

const FILE = 'calendario-regulaciones.json';
const DAY_MS = 86_400_000;

export async function loadCalendar(cacheDir: string): Promise<Calendario> {
  return readJson<Calendario>(join(cacheDir, FILE), { version: 1, torneos: {} });
}

export async function saveCalendar(cacheDir: string, cal: Calendario): Promise<void> {
  // Orden estable por id para que el diff de Git sea pequeño.
  const torneos = Object.fromEntries(Object.entries(cal.torneos).sort(([a], [b]) => a.localeCompare(b)));
  await writeJson(join(cacheDir, FILE), { version: 1, torneos }, false);
}

/**
 * Regulación dominante alrededor de una fecha: la que más jugadores reunió en torneos de Limitless
 * dentro de ±ventana días. Si la ventana corta no tiene datos suficientes, se amplía una vez.
 * Devuelve null si no hay datos o si ninguna regulación supera el 60 % de los jugadores.
 */
export function regulationOnDate(cal: Calendario, fecha: string, ventanaDias = 7): string | null {
  const t = Date.parse(`${fecha}T12:00:00Z`);
  for (const dias of [ventanaDias, ventanaDias * 3]) {
    const peso = new Map<string, number>();
    let total = 0;
    let torneos = 0;
    for (const [f, reg, jugadores] of Object.values(cal.torneos)) {
      if (Math.abs(Date.parse(`${f}T12:00:00Z`) - t) > dias * DAY_MS) continue;
      peso.set(reg, (peso.get(reg) ?? 0) + jugadores);
      total += jugadores;
      torneos++;
    }
    if (torneos < 3) continue;
    const [reg, p] = [...peso].sort((a, b) => b[1] - a[1])[0]!;
    return p / total >= 0.6 ? reg : null;
  }
  return null;
}
