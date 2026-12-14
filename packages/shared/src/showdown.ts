import { normalizeSpecies, type AliasConfig, type DexLite } from './normalize';
import { STAT_KEYS, type PokemonSet, type StatKey, type Stats } from './schemas';

/**
 * Parser y exportador del formato de texto de Pokémon Showdown / PokéPaste.
 *
 * Ejemplo de bloque:
 *   Flutter Mane (F) @ Booster Energy
 *   Ability: Protosynthesis
 *   Level: 50
 *   Tera Type: Fairy
 *   EVs: 4 HP / 252 SpA / 252 Spe
 *   Timid Nature
 *   IVs: 0 Atk
 *   - Moonblast
 */

const STAT_NAMES: Record<string, StatKey> = {
  hp: 'hp',
  atk: 'atk',
  attack: 'atk',
  def: 'def',
  defense: 'def',
  spa: 'spa',
  spatk: 'spa',
  spd: 'spd',
  spdef: 'spd',
  spe: 'spe',
  speed: 'spe',
};

const STAT_LABEL: Record<StatKey, string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};

export interface ParseOptions {
  alias?: AliasConfig;
  dex?: DexLite;
}

export interface ParseResult {
  sets: PokemonSet[];
  /** Líneas que no se pudieron interpretar (para avisos, no para fallar). */
  warnings: string[];
}

function parseStats(text: string): Stats | null {
  const stats: Stats = {};
  let found = false;
  for (const part of text.split('/')) {
    const m = /^\s*(\d+)\s+([a-z. ]+?)\s*$/i.exec(part);
    if (!m) continue;
    const key = STAT_NAMES[m[2]!.toLowerCase().replace(/[^a-z]/g, '')];
    if (!key) continue;
    stats[key] = Number(m[1]);
    found = true;
  }
  return found ? stats : null;
}

/** Interpreta la primera línea: "Apodo (Especie) (M) @ Objeto". */
function parseHeader(line: string): { especie: string; apodo: string | null; objeto: string | null } {
  let rest = line.trim();
  let objeto: string | null = null;
  const at = rest.lastIndexOf(' @ ');
  if (at >= 0) {
    objeto = rest.slice(at + 3).trim() || null;
    rest = rest.slice(0, at).trim();
  } else if (rest.endsWith('@')) {
    rest = rest.slice(0, -1).trim();
  }
  // Quita el género al final: (M) / (F)
  rest = rest.replace(/\s*\((M|F)\)\s*$/, '').trim();
  const nick = /^(.*?)\s*\(([^()]+)\)\s*$/.exec(rest);
  if (nick && nick[2]!.length > 1) {
    return { especie: nick[2]!.trim(), apodo: nick[1]!.trim() || null, objeto };
  }
  return { especie: rest, apodo: null, objeto };
}

export function parseShowdownSet(block: string, opts: ParseOptions = {}): PokemonSet | null {
  const lines = block
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return null;
  const header = parseHeader(lines[0]!);
  if (!header.especie) return null;

  const set: Omit<PokemonSet, 'especie' | 'especie_id' | 'forma'> = {
    apodo: header.apodo,
    objeto: header.objeto,
    habilidad: null,
    teratipo: null,
    naturaleza: null,
    evs: null,
    ivs: null,
    nivel: null,
    movimientos: [],
  };

  for (const line of lines.slice(1)) {
    let m: RegExpExecArray | null;
    if ((m = /^ability:\s*(.+)$/i.exec(line))) set.habilidad = m[1]!.trim();
    else if ((m = /^level:\s*(\d+)/i.exec(line))) set.nivel = Math.min(100, Math.max(1, Number(m[1])));
    else if ((m = /^tera\s*type:\s*(.+)$/i.exec(line))) set.teratipo = m[1]!.trim();
    else if ((m = /^evs:\s*(.+)$/i.exec(line))) set.evs = parseStats(m[1]!);
    else if ((m = /^ivs:\s*(.+)$/i.exec(line))) set.ivs = parseStats(m[1]!);
    else if ((m = /^(\w+)\s+nature\s*$/i.exec(line))) set.naturaleza = m[1]!;
    else if ((m = /^[-~•]\s*(.+)$/.exec(line))) {
      // "Hidden Power [Fire]" se conserva tal cual; se ignoran movimientos vacíos.
      const move = m[1]!.replace(/\s*\/\s*$/, '').trim();
      if (move && set.movimientos.length < 4) set.movimientos.push(move);
    }
    // Shiny, Happiness, Gigantamax, Pokeball, etc. se ignoran a propósito.
  }

  const norm = normalizeSpecies(header.especie, { alias: opts.alias, dex: opts.dex, item: set.objeto });
  return { especie: norm.display, especie_id: norm.id, forma: norm.forma, ...set };
}

/** Separa un texto Showdown en bloques (uno por Pokémon) y los interpreta. */
export function parseShowdownTeam(text: string, opts: ParseOptions = {}): ParseResult {
  const warnings: string[] = [];
  const clean = text.replace(/\r\n/g, '\n').replace(/^===.*===\s*$/gm, '');
  const blocks = clean.split(/\n\s*\n/).filter((b) => b.trim().length > 0);
  const sets: PokemonSet[] = [];
  for (const block of blocks) {
    const set = parseShowdownSet(block, opts);
    if (set) sets.push(set);
    else warnings.push(`Bloque ignorado: ${block.slice(0, 40)}`);
  }
  if (sets.length !== 6) warnings.push(`Se esperaban 6 Pokémon y se encontraron ${sets.length}`);
  return { sets, warnings };
}

function formatStats(stats: Stats | null): string | null {
  if (!stats) return null;
  const parts = STAT_KEYS.filter((k) => stats[k] !== undefined).map((k) => `${stats[k]} ${STAT_LABEL[k]}`);
  return parts.length ? parts.join(' / ') : null;
}

/** Exporta un set al formato Showdown (lo que copia el botón "Copiar equipo"). */
export function exportShowdownSet(set: PokemonSet): string {
  const lines: string[] = [];
  // Showdown importa las Megas/Primal como la especie base + su piedra: "Charizard @ Charizardite Y".
  const species = set.objeto ? set.especie.replace(/-(Mega(-[XYZ])?|Primal)$/i, '') : set.especie;
  const name = set.apodo ? `${set.apodo} (${species})` : species;
  lines.push(set.objeto ? `${name} @ ${set.objeto}` : name);
  if (set.habilidad) lines.push(`Ability: ${set.habilidad}`);
  if (set.nivel && set.nivel !== 100) lines.push(`Level: ${set.nivel}`);
  if (set.teratipo) lines.push(`Tera Type: ${set.teratipo}`);
  const evs = formatStats(set.evs);
  if (evs) lines.push(`EVs: ${evs}`);
  if (set.naturaleza) lines.push(`${set.naturaleza} Nature`);
  const ivs = formatStats(set.ivs);
  if (ivs) lines.push(`IVs: ${ivs}`);
  for (const move of set.movimientos) lines.push(`- ${move}`);
  return lines.join('\n');
}

export function exportShowdownTeam(sets: readonly PokemonSet[]): string {
  return sets.map(exportShowdownSet).join('\n\n') + '\n';
}
