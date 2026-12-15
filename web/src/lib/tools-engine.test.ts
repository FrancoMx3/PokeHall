import { describe, expect, it } from 'vitest';
import type { DexData } from '@pokehall/shared';
import {
  coverage,
  damageRange,
  emptySet,
  speedStats,
  type Rules,
  type ToolField,
} from './tools-engine';
import { entrySpecies, exportTeam } from './team-export';
const champion: Rules = { game: 'champions', reg: 'm-d', gen: 9 };
const field: ToolField = {
  weather: '',
  terrain: '',
  tailwindA: false,
  tailwindB: false,
  reflect: false,
  lightScreen: false,
  crit: false,
  helpingHand: false,
  doubles: true,
  legacy: false,
};
const dex = {
  species: {
    raichumegay: {
      n: 'Raichu-Mega-Y',
      num: 26,
      t: ['Electric'],
      bs: { hp: 60, atk: 100, def: 55, spa: 160, spd: 80, spe: 130 },
      a: ['No Guard'],
    },
  },
  moves: {},
  sprites: {},
} as DexData;
const set = (species: string) => emptySet(species);
const opts = (species = 'Gyarados', move = 'Thunderbolt') => ({
  attacker: set('Pikachu'),
  defender: set(species),
  move,
  rules: champion,
  field,
  dex,
});
describe('herramientas con simulación real', () => {
  it('calcula un intervalo repetible y absorbe la electricidad con Pararrayos', () => {
    const a = damageRange(opts())!,
      b = damageRange(opts())!;
    expect(a).toEqual(b);
    expect(a.max).toBeGreaterThan(a.min);
    expect(a.max).toBeGreaterThan(0);
    expect(
      damageRange({
        ...opts('Raichu'),
        defender: { ...set('Raichu'), ability: 'Lightning Rod' },
      }),
    ).toMatchObject({ min: 0, max: 0 });
  });
  it('aplica la fórmula de Champions y los límites de reparto', () => {
    const s = set('Raichu-Mega-Y');
    s.nature = 'Timid';
    expect(speedStats(s, champion, dex)).toMatchObject({ base: 165, effective: 165 });
    s.evs.spe = 32;
    expect(speedStats(s, champion, dex)).toMatchObject({ base: 200, effective: 200 });
    s.boosts.spe = 2;
    expect(speedStats(s, champion, dex, '', '', true)).toMatchObject({ effective: 800 });
    s.evs = { hp: 32, atk: 32, spe: 3 };
    expect(speedStats(s, champion, dex)).toBeNull();
  });
  it('no sustituye habilidades nuevas ni permite megas en SV', () => {
    const fresh = {
      ...dex,
      species: {
        heatranmega: { n: 'Heatran-Mega', num: 485, t: ['Fire', 'Steel'], a: ['Water Compaction'] },
        tatsugiricurlymega: {
          n: 'Tatsugiri-Curly-Mega',
          num: 978,
          t: ['Dragon', 'Water'],
          a: ['Special Order'],
        },
      },
    };
    expect(
      damageRange({ ...opts('Heatran-Mega', 'Flamethrower'), dex: fresh })?.max,
    ).toBeGreaterThan(0);
    expect(damageRange({ ...opts('Tatsugiri-Curly-Mega'), dex: fresh })).toBeNull();
    expect(
      damageRange({ ...opts('Charizard-Mega-Y'), rules: { game: 'sv', reg: 'sv', gen: 9 } }),
    ).toBeNull();
    expect(entrySpecies('Tatsugiri-Curly-Mega', champion)).toBe('Tatsugiri');
    expect(entrySpecies('Meowstic-M-Mega', champion)).toBe('Meowstic');
  });
  it('exporta Mega Rayquaza solo con Ascenso Draco y sin cristal Z', () => {
    const usum = { game: 'usum', reg: 'usum', gen: 7 };
    const ray = { ...set('Rayquaza-Mega'), moves: ['Dragon Ascent'] };
    const data = {
      ...dex,
      species: { rayquazamega: { n: ray.species, num: 384, t: ['Dragon', 'Flying'] } },
    };
    expect(exportTeam([ray], usum, data).text).toContain('Rayquaza\nAbility: Air Lock');
    expect(exportTeam([{ ...ray, item: 'Flyinium Z' }], usum, data).text).toBe('');
    expect(exportTeam([{ ...ray, moves: ['Protect'] }], usum, data).text).toBe('');
  });
  it('mantiene separadas las reglas históricas y la estimación opcional', () => {
    const old = { ...champion, game: 'usum', reg: 'usum', gen: 7 };
    const result = damageRange({
      ...opts('Magearna', 'Earthquake'),
      attacker: set('Dondozo'),
      rules: old,
    });
    expect(result).toBeNull();
    expect(damageRange({ ...opts(), rules: old })?.max).toBeGreaterThan(0);
    expect(damageRange({ ...opts('Dondozo'), rules: { ...champion, reg: 'm-c' } })).toBeNull();
    expect(damageRange(opts('Dondozo'))?.max).toBeGreaterThan(0);
    const approx = damageRange({
      ...opts(),
      rules: { ...champion },
      field: { ...field, legacy: true },
    });
    expect(approx?.approximate).toContain('estimación');
  });
  it('cuenta debilidades, resistencias e inmunidades sin perder inmunidades', () => {
    const rows = coverage(['charizardmegax', 'charizardmegay'], dex, 9, {
      charizardmegax: ['Thunder Punch', 'Thunderbolt'],
      pikachu: ['Thunderbolt'],
    });
    expect(rows.find((x) => x.type === 'Water')).toMatchObject({ weak: 1, immune: 0, covered: 1 });
    expect(rows.find((x) => x.type === 'Ground')).toMatchObject({ weak: 1, immune: 1, covered: 0 });
    expect(rows.find((x) => x.type === 'Flying')?.covered).toBe(1);
    expect(coverage(['clefable'], dex, 5).some((x) => x.type === 'Fairy')).toBe(false);
  });
  it('no trunca el daño al máximo de PS y aplica Tera, pantallas, estados y clima', () => {
    const sv = { game: 'sv', reg: 'sv', gen: 9 };
    const input = { ...opts(), rules: sv, attacker: set('Raichu') };
    const normal = damageRange(input)!;
    expect(normal.max).toBeGreaterThan(normal.hp);
    expect(
      damageRange({ ...input, defender: { ...input.defender, teraType: 'Ground' } })?.max,
    ).toBe(0);
    expect(damageRange({ ...input, field: { ...field, lightScreen: true } })!.max).toBeLessThan(
      normal.max,
    );
    expect(damageRange({ ...input, field: { ...field, crit: true } })!.max).toBeGreaterThan(
      normal.max,
    );
    const rain = { ...input, move: 'Surf' };
    expect(
      damageRange({ ...rain, field: { ...field, weather: 'raindance' } })!.max,
    ).toBeGreaterThan(damageRange(rain)!.max);
    expect(speedStats({ ...set('Pikachu'), status: 'par' }, sv, dex)?.effective).toBe(55);
    expect(
      speedStats({ ...set('Pikachu'), status: 'par' }, { game: 'xy', reg: 'xy', gen: 6 }, dex)
        ?.effective,
    ).toBe(27);
  });
  it('exporta la piedra de la forma correcta y bloquea equipos incompletos o duplicados', () => {
    const mon = { ...set('Raichu-Mega-Y'), item: 'Raichunite Y', moves: ['Thunderbolt'] };
    expect(exportTeam([mon], champion, dex).text).toContain('Raichu @ Raichunite Y');
    for (const sets of [
      [mon, mon],
      [{ ...mon, item: 'Raichunite X' }],
      [{ ...mon, moves: [] }],
      [{ ...mon, evs: { atk: 33 } }],
    ]) {
      expect(exportTeam(sets, champion, dex).text).toBe('');
    }
  });
});
