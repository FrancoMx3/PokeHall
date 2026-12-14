import { normalizeSpecies, toId, type DexLite, type Equipo } from '@pokehall/shared';

// Una lista acredita la configuración disponible, nunca el uso efectivo en combate.
export function resolveCompetitiveForms(teams: Equipo[], dex: DexLite) {
  for (const team of teams)
    for (const p of team.pokemon) {
      let name = p.especie;
      if (
        toId(name) === 'rayquaza' &&
        ['vgc16', 'vgc19'].includes(team.regulacion) &&
        p.movimientos.some((m) => ['dragonascent', 'ascensodraco'].includes(toId(m))) &&
        (team.regulacion === 'vgc16' || (p.objeto && !toId(p.objeto).endsWith('z'))) &&
        dex.species.rayquazamega
      )
        name = 'Rayquaza-Mega';
      // El objeto puede llegar de otra fuente al fusionar. Confirmar que pertenece a esa especie.
      const form = normalizeSpecies(name, { dex, item: p.objeto });
      if (form.display !== p.especie && dex.species[toId(form.display)]) {
        p.especie = form.display;
        p.especie_id = form.id;
        p.forma = form.forma;
      }
    }
}
