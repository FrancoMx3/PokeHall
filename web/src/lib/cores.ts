import { toId, type Equipo } from '@pokehall/shared';

/** Cada combinación sin orden aporta un voto por equipo, incluso si hay formas repetidas. */
export function frequentCores(teams: Pick<Equipo, 'pokemon'>[], size: 3 | 4) {
  const counts = new Map<string, number>();
  for (const team of teams) {
    const ids = [...new Set(team.pokemon.map((p) => toId(p.especie)))].sort();
    function visit(start: number, left: number, prefix: string) {
      if (!left) {
        counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
        return;
      }
      for (let i = start; i <= ids.length - left; i++) {
        visit(i + 1, left - 1, prefix ? `${prefix},${ids[i]}` : ids[i]!);
      }
    }
    visit(0, size, '');
  }
  return [...counts]
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .slice(0, 12)
    .map(([key, usos]) => ({
      ids: key.split(','),
      usos,
      pct: Math.round((1000 * usos) / teams.length) / 10,
    }));
}
