import { STAT_KEYS, toId, type Equipo, type PokemonSet } from '@pokehall/shared';
import { calculate, Field, Generations, Move, Pokemon, toID } from '@smogon/calc';

export type Game = 'champions' | 'sv';
const gen = Generations.get(9);

export function spread(p: PokemonSet, game: Game) {
  if (!p.evs || !Object.keys(p.evs).length) return null;
  const values = STAT_KEYS.map((k) => p.evs?.[k] ?? 0);
  const [max, total] = game === 'sv' ? ([252, 510] as const) : ([32, 66] as const);
  if (
    values.some((v) => !Number.isInteger(v) || v < 0 || v > max) ||
    values.reduce((a, b) => a + b, 0) > total
  )
    return null;
  return values.join('/');
}

function nature(p: PokemonSet) {
  // El motor usa diccionarios JS: «constructor» puede resolver a una propiedad heredada.
  const n = gen.natures.get(toID(p.naturaleza ?? ''));
  return n?.kind === 'Nature' ? n : null;
}

/** Referencia a nivel 50, antes de objetos, habilidades o efectos del campo. */
export function speed(p: PokemonSet, game: Game, base?: number) {
  const n = nature(p);
  if (!base || !n || !spread(p, game)) return null;
  const iv = p.ivs?.spe ?? 31;
  if (game === 'sv' && (iv < 0 || iv > 31)) return null;
  const investment = p.evs?.spe ?? 0;
  const raw =
    game === 'champions'
      ? base + 20 + investment
      : base + 5 + Math.floor((iv + Math.floor(investment / 4)) / 2);
  const factor = n.plus === n.minus ? 10 : n.plus === 'spe' ? 11 : n.minus === 'spe' ? 9 : 10;
  return Math.floor((raw * factor) / 10);
}

function frequencies(values: (string | number | null)[]) {
  const counts = new Map<string, number>();
  let total = 0;
  for (const value of values) {
    if (value === null) continue;
    const key = String(value);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    total++;
  }
  return {
    total,
    rows: [...counts].sort(
      ([a, x], [b, y]) => y - x || a.localeCompare(b, 'en', { numeric: true }),
    ),
  };
}

export function profile(teams: Pick<Equipo, 'pokemon'>[], id: string, game: Game, base?: number) {
  const sets = teams.flatMap((t) => t.pokemon.find((p) => toId(p.especie) === id) ?? []);
  return {
    total: sets.length,
    natures: frequencies(sets.map((p) => nature(p)?.name ?? null)),
    spreads: frequencies(sets.map((p) => spread(p, game))),
    speeds: frequencies(sets.map((p) => speed(p, game, base))),
  };
}

/** Tabla moderna, sin teracristalización, objetos ni habilidades. */
export function defensiveChart(types: string[]) {
  const defenders = types.map((t) => {
    const type = gen.types.get(toID(t));
    return type?.kind === 'Type' ? type.name : null;
  });
  if (!defenders.length || defenders.some((t) => !t)) return [];
  return [...gen.types]
    .filter((t) => t.name !== '???' && t.name !== 'Stellar')
    .map((t) => ({
      type: t.name,
      factor: defenders.reduce((m, d) => m * (t.effectiveness[d!] ?? 1), 1),
    }))
    .filter((t) => t.factor !== 1)
    .sort((a, b) => b.factor - a.factor);
}

/** Solo sets reconocidos por el motor. Nunca sustituir una habilidad ausente por la predeterminada. */
export function battleSet(p: PokemonSet) {
  const species = gen.species.get(toID(p.especie));
  const ability = gen.abilities.get(toID(p.habilidad ?? ''));
  const item = gen.items.get(toID(p.objeto ?? ''));
  const n = nature(p);
  if (
    species?.kind !== 'Species' ||
    ability?.kind !== 'Ability' ||
    item?.kind !== 'Item' ||
    !n ||
    !spread(p, 'sv') ||
    Object.values(p.ivs ?? {}).some((v) => v > 31)
  )
    return null;
  const moves = p.movimientos.flatMap((name) => {
    const move = gen.moves.get(toID(name));
    return move?.kind === 'Move' && move.category !== 'Status' && !move.multihit && move.basePower > 0
      ? [move.name]
      : [];
  });
  return {
    name: species.name,
    ability: ability.name,
    item: item.name,
    nature: n.name,
    evs: p.evs!,
    ivs: p.ivs ?? {},
    moves,
  };
}

type BattleSet = NonNullable<ReturnType<typeof battleSet>>;
export function damage(a: BattleSet, b: BattleSet, name: string) {
  if (!a.moves.some((move) => move === name)) return null;
  try {
    const attacker = new Pokemon(gen, a.name, { ...a, level: 50 });
    const defender = new Pokemon(gen, b.name, { ...b, level: 50 });
    const move = new Move(gen, name, { ability: a.ability, item: a.item, species: a.name });
    const result = calculate(gen, attacker, defender, move, new Field({ gameType: 'Doubles' }));
    const [min, max] = result.range();
    const hp = defender.maxHP();
    return [min, max, hp].every(Number.isFinite) && hp > 0 ? { min, max, hp } : null;
  } catch {
    // Una interacción no soportada no debe impedir consultar las demás estadísticas.
    return null;
  }
}
