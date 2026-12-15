import { STAT_KEYS, toId, type DexData, type StatKey } from '@pokehall/shared';
import {
  calculate,
  Field,
  Generations,
  Move,
  Pokemon,
  toID,
  type GenerationNum,
  type State,
} from '@smogon/calc';
import { getFinalSpeed } from '@smogon/calc/dist/mechanics/util';

export type Rules = { game: string; reg: string; gen: number };
export type ToolSet = {
  species: string;
  level: number;
  nature: string;
  ability: string;
  item: string;
  evs: Partial<Record<StatKey, number>>;
  ivs: Partial<Record<StatKey, number>>;
  boosts: Record<StatKey, number>;
  status: NonNullable<State.Pokemon['status']>;
  teraType?: string;
  moves: string[];
  abilityOn?: boolean;
};
export type ToolField = {
  weather: string;
  terrain: string;
  tailwindA: boolean;
  tailwindB: boolean;
  reflect: boolean;
  lightScreen: boolean;
  crit: boolean;
  helpingHand: boolean;
  doubles: boolean;
  legacy: boolean;
};
export const RULES: Rules[] = [
  ...['d', 'c', 'b', 'a'].map((x) => ({ game: 'champions', reg: 'm-' + x, gen: 9 })),
  ...Object.entries({
    sv: 9,
    swsh: 8,
    usum: 7,
    sm: 7,
    oras: 6,
    xy: 6,
    b2w2: 5,
    bw: 5,
    hgss: 4,
    pt: 4,
  }).map(([game, gen]) => ({ game, reg: game, gen })),
];
export function emptySet(species = 'Pikachu'): ToolSet {
  return {
    species,
    level: 50,
    nature: 'Serious',
    ability: '',
    item: '',
    evs: {},
    ivs: {},
    boosts: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    status: '',
    moves: [],
  };
}

const modern = Generations.get(9);
export const natures = [...modern.natures].map((n) => n.name);
// Showdown: config/formats.ts (M-C) y data/mods/championsregmb (marcas Future).
// El catálogo de Champions de calc 0.12 es anterior a M-D.
const additions = new Set(
  `cobalion cryogonal dondozo flamigo flygon grafaiai greninjabond grumpig heatran heatranmega kecleon latias latiasmega latios latiosmega porygonz regice regidrago regieleki regigigas regirock registeel seviper tatsugiri tatsugiridroopy tatsugiristretchy tatsugiricurlymega tatsugiridroopymega tatsugiristretchymega terrakion virizion zangoose adrenalineorb assaultvest choiceband choicespecs flameorb heatranite latiasite latiosite mirrorherb tatsugirinite toxicorb weaknesspolicy conversion conversion2 dragonenergy lusterpurge magmastorm mistball orderup thundercage`.split(
    ' ',
  ),
);
const futureMB = new Set(
  `wigglytuff persian persianalola perrserker farfetchd sirfetchd mrmime swalot absolmegaz salamence salamencemega garchompmegaz lucariomegaz darkraimega gogoat zygardemega golisopod golisopodmega magearnamega magearnaoriginalmega zeraoramega rillaboom cinderace inteleon thievul toxtricity toxtricitylowkey grapploct pincurchin indeedee indeedeef arboliva baxcalibur baxcaliburmega pawmot squawkabilly squawkabillyblue squawkabillyyellow squawkabillywhite mabosstiff absolitez airballoon baxcalibrite bindingband ejectbutton electricseed garchompitez golisopite grassyseed leek lucarionitez mistyseed normalgem psychicseed redcard rockyhelmet salamencite terrainextender auraguard specialorder courtchange crushgrip doodle doubleshock drumbeating glaiverush jawlock milkdrink overdrive pyroball revivalblessing shiftgear slash snipeshot zingzap`.split(
    ' ',
  ),
);
type Gen = ReturnType<typeof Generations.get>;
function catalog<T extends { id: string }>(source: Iterable<T>, extra: Iterable<T>, reg: string) {
  const entries = new Map<string, T>();
  for (const row of source) {
    if ((reg !== 'm-d' && additions.has(row.id)) || (reg === 'm-b' && futureMB.has(row.id)))
      continue;
    entries.set(row.id, row);
  }
  if (reg === 'm-d')
    for (const row of extra)
      if (additions.has(row.id) && !entries.has(row.id)) entries.set(row.id, row);
  return { get: (id: string) => entries.get(id), [Symbol.iterator]: () => entries.values() };
}
function filtered<T extends { id: string }>(source: Iterable<T>, include: (row: T) => boolean) {
  const map = new Map([...source].filter(include).map((row) => [row.id, row]));
  return { get: (id: string) => map.get(id), [Symbol.iterator]: () => map.values() };
}
const cache = new Map<string, Gen>();
export function generation(rules: Rules): Gen {
  const key = [rules.game, rules.reg, rules.gen].join(':');
  const previous = cache.get(key);
  if (previous) return previous;
  if (rules.game !== 'champions') {
    const base = Generations.get(rules.gen as GenerationNum);
    if (rules.gen < 8) return base;
    // Calc conserva formas de National Dex que no pertenecen a Espada/Escudo ni a SV.
    const gen = {
      ...base,
      species: filtered(base.species, (s) => !/-Mega(?:-[XYZ])?$|-Primal$/.test(s.name)),
      items: filtered(base.items, (i) => !i.megaStone),
    };
    cache.set(key, gen);
    return gen;
  }
  const g = Generations.get(0);
  const gen = {
    ...g,
    species: catalog(g.species, modern.species, rules.reg),
    items: catalog(g.items, modern.items, rules.reg),
    moves: catalog(g.moves, modern.moves, rules.reg),
    abilities:
      rules.reg === 'm-d' ? modern.abilities : catalog(g.abilities, modern.abilities, rules.reg),
  };
  cache.set(key, gen);
  return gen;
}
export function abilities(name: string, dex: DexData, rules: Rules) {
  const g = generation(rules),
    s = g.species.get(toID(name));
  const available = dex.species[toId(name)]?.a ?? [];
  return [
    ...new Set([
      ...(rules.game === 'champions' && available.length ? [] : [s?.abilities?.[0]]),
      ...available,
    ]),
  ].filter((x): x is string => !!x && g.abilities.get(toID(x))?.kind === 'Ability');
}
export function makeSet(s: ToolSet, rules: Rules) {
  const g = generation(rules),
    species = g.species.get(toID(s.species)),
    champ = g.num === 0;
  if (
    species?.kind !== 'Species' ||
    !Number.isInteger(s.level) ||
    s.level < 1 ||
    s.level > 100 ||
    (champ && s.level !== 50)
  )
    return null;
  const ability = g.abilities.get(toID(s.ability)),
    item = g.items.get(toID(s.item)),
    tera = g.types.get(toID(s.teraType ?? ''));
  if (
    (s.ability && ability?.kind !== 'Ability') ||
    (s.item && item?.kind !== 'Item') ||
    !natures.some((n) => n === s.nature)
  )
    return null;
  if (s.teraType && (g.num !== 9 || tera?.kind !== 'Type' || tera.name === '???')) return null;
  const valid = (v: number, min: number, max: number) =>
    Number.isInteger(v) && v >= min && v <= max;
  if (
    STAT_KEYS.some(
      (k) =>
        !valid(s.evs[k] ?? 0, 0, champ ? 32 : 252) ||
        !valid(s.ivs[k] ?? 31, 0, 31) ||
        !valid(s.boosts[k], -6, 6),
    )
  )
    return null;
  if (STAT_KEYS.reduce((n, k) => n + (s.evs[k] ?? 0), 0) > (champ ? 66 : 510)) return null;
  return {
    ...s,
    species: species.name,
    ability: ability?.name || species.abilities?.[0] || '',
    item: item?.name ?? '',
    teraType: s.teraType ? tera?.name : undefined,
  };
}
const weatherNames: Record<string, State.Field['weather']> = {
  sunnyday: 'Sun',
  raindance: 'Rain',
  sandstorm: 'Sand',
  snowscape: 'Snow',
  hail: 'Hail',
};
const terrains: Record<string, State.Field['terrain']> = {
  electricterrain: 'Electric',
  grassyterrain: 'Grassy',
  mistyterrain: 'Misty',
  psychicterrain: 'Psychic',
};
function conditions(weather: string, terrain: string) {
  return { weather: weatherNames[weather], terrain: terrains[terrain] };
}
function fighter(s: ToolSet, rules: Rules, dex: DexData, legacy = false) {
  const choices = abilities(s.species, dex, rules);
  // Si la Pokédex declara una habilidad nueva que el motor aún no entiende, no usar la anterior.
  if (
    rules.game === 'champions' &&
    dex.species[toId(s.species)]?.a?.length &&
    (!choices.length || (s.ability && !choices.includes(s.ability)))
  )
    return null;
  const set = makeSet({ ...s, ability: s.ability || choices[0] || '' }, rules);
  if (!set) return null;
  const g = legacy ? modern : generation(rules);
  if (g.species.get(toID(set.species))?.kind !== 'Species') return null;
  // A nivel 50, el primer punto equivale a 4 EV y cada punto posterior a otros 8.
  const evs = legacy
    ? Object.fromEntries(STAT_KEYS.map((k) => [k, Math.max(0, 8 * (set.evs[k] ?? 0) - 4)]))
    : set.evs;
  return new Pokemon(g, set.species, { ...set, evs, ivs: legacy ? {} : set.ivs });
}
export interface DamageOptions {
  attacker: ToolSet;
  defender: ToolSet;
  move: string;
  rules: Rules;
  field: ToolField;
  dex: DexData;
}
export function damageRange({ attacker, defender, move, rules, field, dex }: DamageOptions) {
  const legacy = field.legacy && rules.game === 'champions';
  const g = legacy ? modern : generation(rules),
    m = g.moves.get(toID(move));
  if (
    m?.kind !== 'Move' ||
    !m.category ||
    m.category === 'Status' ||
    m.multihit ||
    m.isZ ||
    m.isMax
  )
    return null;
  try {
    const a = fighter(attacker, rules, dex, legacy),
      b = fighter(defender, rules, dex, legacy);
    if (!a || !b) return null;
    const attack = new Move(g, m.name, {
      ability: a.ability,
      item: a.item,
      species: a.name,
      isCrit: field.crit,
    });
    const battlefield = new Field({
      ...conditions(field.weather, field.terrain),
      gameType: field.doubles ? 'Doubles' : 'Singles',
      attackerSide: { isHelpingHand: field.helpingHand, isTailwind: field.tailwindA },
      defenderSide: {
        isReflect: field.reflect,
        isLightScreen: field.lightScreen,
        isTailwind: field.tailwindB,
      },
    });
    const [min, max] = calculate(g, a, b, attack, battlefield).range(),
      hp = b.maxHP();
    if (![min, max, hp].every(Number.isFinite) || hp <= 0 || min < 0 || max < min) return null;
    return {
      min,
      max,
      hp,
      approximate: legacy
        ? 'Gen 9 · estimación'
        : rules.game === 'champions'
          ? 'Champions · estimación'
          : undefined,
    };
  } catch {
    return null;
  }
}
export function speedStats(
  s: ToolSet,
  rules: Rules,
  dex: DexData,
  weather = '',
  terrain = '',
  tailwind = false,
) {
  const p = fighter(s, rules, dex);
  if (!p) return null;
  const field = new Field({
    ...conditions(weather, terrain),
    attackerSide: { isTailwind: tailwind },
  });
  return {
    base: p.rawStats.spe,
    effective: getFinalSpeed(generation(rules), p, field, field.attackerSide),
  };
}
export function coverage(
  team: string[],
  _dex: DexData,
  gen = 9,
  attacks: Record<string, string[]> = {},
) {
  const g = Generations.get(gen as GenerationNum);
  const members = team.map((id) => ({
    id,
    form: g.species.get(toID(id)),
    moves: (attacks[id] ?? []).map((m) => g.moves.get(toID(m))),
  }));
  return [...g.types]
    .filter((t) => t.name !== '???' && t.name !== 'Stellar')
    .map((t) => {
      const factors = members.map(
        ({ form }) => form?.types.reduce<number>((n, k) => n * (t.effectiveness[k] ?? 1), 1) ?? 1,
      );
      const cubiertoPor = members.filter(({ moves }) =>
        moves.some(
          (m) =>
            m?.category &&
            m.category !== 'Status' &&
            g.types.get(toID(m.type))?.effectiveness[t.name] === 2,
        ),
      ).map((m) => m.id);
      return {
        type: t.name,
        weak: factors.filter((x) => x > 1).length,
        resist: factors.filter((x) => x > 0 && x < 1).length,
        immune: factors.filter((x) => x === 0).length,
        covered: cubiertoPor.length,
        cubiertoPor,
      };
    });
}
