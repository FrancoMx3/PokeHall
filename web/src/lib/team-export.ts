import { STAT_KEYS, toId, type DexData } from '@pokehall/shared';
import { toID } from '@smogon/calc';
import { abilities, generation, makeSet, type Rules, type ToolSet } from './tools-engine';

export function stoneFor(species: string, rules: Rules) {
  return [...generation(rules).items].find((i) =>
    Object.values(i.megaStone ?? {}).some((name) => name === species),
  )?.name;
}

export function entrySpecies(species: string, rules: Rules) {
  if (species === 'Rayquaza-Mega') return 'Rayquaza';
  const stone = stoneFor(species, rules);
  if (!stone) return species;
  return (
    Object.entries(generation(rules).items.get(toID(stone))?.megaStone ?? {}).find(
      ([, v]) => v === species,
    )?.[0] ?? species
  );
}

/** Exporta la forma previa a la megaevolución con la piedra y habilidad de entrada. */
export function exportTeam(sets: ToolSet[], rules: Rules, dex: DexData) {
  const g = generation(rules),
    seen = new Set<number>(),
    items = new Set<string>(),
    invalid: number[] = [],
    lines: string[] = [];
  for (const [index, s] of sets.entries()) {
    if (!s.species) continue;
    const set = makeSet(s, rules);
    const form = dex.species[toId(s.species)],
      stone = stoneFor(s.species, rules);
    const moves = s.moves.map((m) => g.moves.get(toID(m)));
    const ray = toId(s.species) === 'rayquazamega';
    const mega = /-Mega(?:-[XYZ])?$/.test(s.species);
    const species = entrySpecies(s.species, rules);
    const choices = abilities(species, dex, rules);
    const ability = s.ability || choices[0];
    if (
      !set ||
      !form ||
      set.species !== s.species ||
      seen.has(form.num) ||
      (set.item && items.has(set.item)) ||
      !ability ||
      !choices.includes(ability) ||
      !moves.length ||
      moves.length > 4 ||
      moves.some((m) => m?.kind !== 'Move' || m.isZ || m.isMax) ||
      new Set(moves.map((m) => m?.id)).size !== moves.length ||
      (mega && (species === s.species || (!ray && set.item !== stone))) ||
      (ray && (!moves.some((m) => m?.id === 'dragonascent') || set.item.endsWith(' Z'))) ||
      (g.items.get(toID(set.item))?.megaStone &&
        !Object.hasOwn(g.items.get(toID(set.item))!.megaStone!, species))
    ) {
      invalid.push(index + 1);
      continue;
    }
    seen.add(form.num);
    if (set.item) items.add(set.item);
    const stats = (kind: 'evs' | 'ivs') =>
      STAT_KEYS.flatMap((k) => {
        const n = s[kind][k];
        return n === undefined || n === (kind === 'ivs' ? 31 : 0)
          ? []
          : [n + ' ' + { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' }[k]];
      }).join(' / ');
    lines.push(
      [
        species + (set.item ? ' @ ' + set.item : ''),
        'Ability: ' + ability,
        'Level: ' + set.level,
        set.teraType && 'Tera Type: ' + set.teraType,
        stats('evs') && 'EVs: ' + stats('evs'),
        set.nature + ' Nature',
        rules.game !== 'champions' && stats('ivs') && 'IVs: ' + stats('ivs'),
        ...moves.map((m) => '- ' + m!.name),
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  return { invalid, text: invalid.length || lines.length > 6 ? '' : lines.join('\n\n') };
}
