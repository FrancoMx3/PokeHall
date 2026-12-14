import { ambiguityChecker, mergeCandidates, nameRank, type MergeInput, type MergeOutput } from './merge';
import { compileAlias, normalizePlayer, toId, type AliasConfig } from './normalize';
import type { Revision } from './schemas';

/** Alias de jugador deducido por el recolector a partir de los datos. */
export interface AliasDetectado {
  /** Nombre tal como lo escribe alguna fuente. */
  variante: string;
  /** Nombre del perfil al que se une. */
  canonico: string;
  /** Torneo y fuentes que lo prueban (mismo equipo y puesto, cada fuente lista solo un nombre). */
  torneo_id: string;
  fuentes: string[];
}

export interface MergeAutoOutput extends MergeOutput {
  aliasDetectados: AliasDetectado[];
}

/** Union-find mínimo sobre ids de jugador. */
class Grupos {
  private padre = new Map<string, string>();
  find(x: string): string {
    const p = this.padre.get(x);
    if (!p || p === x) return x;
    const r = this.find(p);
    this.padre.set(x, r);
    return r;
  }
  union(a: string, b: string): void {
    for (const x of [a, b]) if (!this.padre.has(x)) this.padre.set(x, x);
    const [ra, rb] = [this.find(a), this.find(b)];
    if (ra !== rb) this.padre.set(rb, ra);
  }
  ids(): string[] {
    return [...this.padre.keys()];
  }
}

/**
 * Fusión con **alias de jugador automáticos**. Cuando un mismo resultado (torneo + equipo + puesto)
 * llega con dos nombres y ninguna fuente lista a los dos, son la misma persona: se unen sus perfiles
 * en todo el histórico y se vuelve a fusionar hasta que no aparecen alias nuevos.
 *
 * - Los alias de config/alias.json y de los perfiles mandan: los detectados nunca los sobrescriben.
 * - Un nombre de pila suelto («Luca») no se une globalmente: solo ese resultado va al perfil específico.
 * - El perfil toma el nombre más completo del grupo (ver `nameRank`).
 */
export function mergeWithAutoAlias(input: MergeInput, maxRondas = 4): MergeAutoOutput {
  const ambiguo = ambiguityChecker(input.candidatos.map((c) => c.jugador));
  const manual = input.alias;
  const extra: Record<string, string> = {};
  const nombresPerfil: Record<string, string> = {};
  const detectados = new Map<string, AliasDetectado>();
  let alias: AliasConfig = manual;
  let out = mergeCandidates(input);

  for (let ronda = 0; ronda < maxRondas; ronda++) {
    const pares = out.revisar.filter((r) => r.tipo === 'posible_alias' && Array.isArray(r.detalle?.nombres));
    const grupos = new Grupos();
    const nombresDe = new Map<string, Map<string, number>>();
    const prueba = new Map<string, Revision>();
    let nuevos = 0;
    for (const r of pares) {
      const [a, b] = r.detalle!.nombres as [string, string];
      if (ambiguo(a) || ambiguo(b)) continue;
      const [ia, ib] = [normalizePlayer(a, alias), normalizePlayer(b, alias)];
      if (ia === ib) continue;
      grupos.union(ia, ib);
      prueba.set(ia, r);
      prueba.set(ib, r);
      nuevos++;
    }
    if (!nuevos) break;

    // Nombres (y cuántos resultados aportan) de cada id implicado.
    for (const c of input.candidatos) {
      const id = normalizePlayer(c.jugador, alias);
      if (!prueba.has(id)) continue;
      const m = nombresDe.get(id) ?? new Map<string, number>();
      m.set(c.jugador.trim(), (m.get(c.jugador.trim()) ?? 0) + 1);
      nombresDe.set(id, m);
    }
    const porRaiz = new Map<string, string[]>();
    for (const id of grupos.ids()) porRaiz.set(grupos.find(id), [...(porRaiz.get(grupos.find(id)) ?? []), id]);
    for (const ids of porRaiz.values()) {
      const candidatos = ids.flatMap((id) => [...(nombresDe.get(id) ?? new Map<string, number>())]);
      if (!candidatos.length) continue;
      const [canonico] = candidatos.sort(
        (x, y) => nameRank(x[0]) - nameRank(y[0]) || y[1] - x[1] || y[0].length - x[0].length || x[0].localeCompare(y[0]),
      )[0]!;
      const destino = toId(canonico);
      nombresPerfil[destino] = canonico;
      for (const id of ids) {
        if (id === destino || manual.jugadores[id]) continue;
        extra[id] = canonico;
        const r = prueba.get(id)!;
        const variante = [...(nombresDe.get(id)?.keys() ?? [id])][0]!;
        detectados.set(id, { variante, canonico, torneo_id: r.torneo_id ?? '', fuentes: r.fuentes ?? [] });
      }
    }
    alias = compileAlias({ pokemon: manual.pokemon, torneos: manual.torneos, jugadores: { ...extra, ...manual.jugadores } });
    out = mergeCandidates({ ...input, alias, nombresPerfil });
  }

  const aliasDetectados = [...detectados.values()].sort((a, b) => a.canonico.localeCompare(b.canonico));
  return {
    ...out,
    revisar: [
      ...out.revisar,
      ...aliasDetectados.map(
        (d): Revision => ({
          tipo: 'alias_automatico',
          mensaje: `Perfiles unidos automáticamente: "${d.variante}" → "${d.canonico}" (mismo equipo y puesto en ${d.torneo_id}). Si no son la misma persona, añade "${d.variante}": "${d.variante}" en config/alias.json.`,
          torneo_id: d.torneo_id,
          jugador: d.variante,
          fuentes: d.fuentes,
          detalle: { canonico: d.canonico },
        }),
      ),
    ],
    aliasDetectados,
  };
}
