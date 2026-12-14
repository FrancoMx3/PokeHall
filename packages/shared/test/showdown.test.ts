import { describe, expect, it } from 'vitest';
import { exportShowdownTeam, parseShowdownSet, parseShowdownTeam } from '../src';

const PASTE = `Kangaskhan-Mega @ Kangaskhanite
Ability: Scrappy
Level: 50
EVs: 32 HP / 32 Atk / 2 SpD
Adamant Nature
- Fake Out
- Double-Edge
- Hammer Arm
- Sucker Punch

Flutter (Flutter Mane) (F) @ Booster Energy
Ability: Protosynthesis
Level: 50
Tera Type: Fairy
EVs: 4 HP / 252 SpA / 252 Spe
Timid Nature
IVs: 0 Atk
- Moonblast
- Shadow Ball
- Icy Wind
- Protect

Incineroar @ Safety Goggles
Ability: Intimidate
Shiny: Yes
- Fake Out
- Parting Shot
- Knock Off
- Flare Blitz

Rillaboom @ Assault Vest
Ability: Grassy Surge
- Fake Out
- Grassy Glide
- Wood Hammer
- U-turn

Amoonguss
Ability: Regenerator
- Spore
- Rage Powder
- Pollen Puff
- Protect

Urshifu-Rapid-Strike @ Focus Sash
Ability: Unseen Fist
- Surging Strikes
- Close Combat
- Aqua Jet
- Detect
`;

describe('parser Showdown', () => {
  it('lee un equipo completo de PokéPaste', () => {
    const { sets, warnings } = parseShowdownTeam(PASTE);
    expect(warnings).toEqual([]);
    expect(sets).toHaveLength(6);
    const [kanga, flutter, inci, , amoong] = sets;
    expect(kanga).toMatchObject({
      especie: 'Kangaskhan-Mega',
      especie_id: 'kangaskhan',
      objeto: 'Kangaskhanite',
      habilidad: 'Scrappy',
      nivel: 50,
      naturaleza: 'Adamant',
      evs: { hp: 32, atk: 32, spd: 2 },
      movimientos: ['Fake Out', 'Double-Edge', 'Hammer Arm', 'Sucker Punch'],
    });
    expect(flutter).toMatchObject({ especie: 'Flutter Mane', apodo: 'Flutter', teratipo: 'Fairy', ivs: { atk: 0 } });
    expect(inci!.evs).toBeNull();
    expect(amoong!.objeto).toBeNull();
  });

  it('avisa si no hay 6 Pokémon', () => {
    expect(parseShowdownTeam('Pikachu @ Light Ball\n- Thunderbolt').warnings[0]).toMatch(/6 Pokémon/);
  });

  it('acepta "@" sin objeto y género', () => {
    expect(parseShowdownSet('Gardevoir (F) @\nAbility: Trace')).toMatchObject({ especie: 'Gardevoir', objeto: null, habilidad: 'Trace' });
  });

  it('exporta y vuelve a leer sin perder datos (ida y vuelta)', () => {
    const { sets } = parseShowdownTeam(PASTE);
    const text = exportShowdownTeam(sets);
    // Las Megas se exportan como especie base + piedra, que es lo que importa Showdown.
    expect(text.startsWith('Kangaskhan @ Kangaskhanite')).toBe(true);
    const again = parseShowdownTeam(text).sets;
    expect(again.map((s) => s.especie_id)).toEqual(sets.map((s) => s.especie_id));
    expect(again.map((s) => s.movimientos)).toEqual(sets.map((s) => s.movimientos));
    expect(again[1]!.evs).toEqual(sets[1]!.evs);
  });
});
