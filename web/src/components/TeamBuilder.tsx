import { toId, type DexData } from '@pokehall/shared';
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import {
  abilities,
  coverage,
  generation,
  emptySet,
  natures,
  type Rules,
  type ToolSet,
} from '../lib/tools-engine';
import { entrySpecies, exportTeam, stoneFor } from '../lib/team-export';
import { toID } from '@smogon/calc';
import { z } from 'zod';
import { Combobox } from './Combobox';
import { CopyButton } from './CopyButton';
import { Sprite } from './Sprite';
import { TypeBadge } from './TypeBadge';

const KEY = 'pokehall:constructor:v1';
type Stored = { sets: ToolSet[]; reg: string };
function blank() {
  return Array.from({ length: 6 }, () => emptySet(''));
}
const points = z.record(z.string(), z.number().int());
const saved = z.object({
  reg: z.string(),
  sets: z
    .array(
      z.object({
        species: z.string(),
        ability: z.string(),
        item: z.string(),
        nature: z.string(),
        level: z.number(),
        evs: points,
        ivs: points,
        teraType: z.string().optional(),
        moves: z.array(z.string()).max(4),
      }),
    )
    .length(6),
});
function read(reg: string): Stored {
  try {
    const v = saved.parse(
      JSON.parse(localStorage.getItem(KEY + ':' + reg) ?? localStorage.getItem(KEY) ?? 'null'),
    );
    if (v.reg === reg) return { sets: v.sets.map((s) => ({ ...emptySet(''), ...s })), reg };
  } catch {
    /* Un borrador dañado no debe bloquear el editor. */
  }
  return { sets: blank(), reg };
}
export function TeamBuilder({ rules, dex }: { rules: Rules; dex: DexData }) {
  const { lang } = useI18n(),
    es = lang === 'es';
  const [state, setState] = useState<Stored>(() => read(rules.reg));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try {
      localStorage.setItem(KEY + ':' + state.reg, JSON.stringify(state));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [state]);
  const sets = state.sets,
    g = generation(rules);
  const options = [...g.species]
    .filter((s) => dex.species[s.id]?.bs)
    .map((s) => ({
      value: s.id,
      label: s.name,
      icon: <Sprite especie={s.name} size={28} animated={false} />,
    }));
  const moves = [...g.moves]
    .filter((m) => !m.isZ && !m.isMax)
    .map((m) => ({ value: m.id, label: m.name }));
  const items = [...g.items].map((i) => ({ value: i.id, label: i.name }));
  const naturas = natures;
  const valid = sets.filter((s) => s.species);
  const { text: exportText, invalid } = exportTeam(sets, rules, dex);
  const errors = invalid.map((n) =>
    es
      ? `Integrante ${n}: añade un movimiento y revisa el reparto, habilidad, objeto y especies repetidas.`
      : `Member ${n}: add a move and check spread, ability, item and duplicate species.`,
  );
  const attacks = Object.fromEntries(
    sets.filter((s) => s.species).map((s) => [toId(s.species), s.moves]),
  );
  const rows = coverage(
    sets.filter((s) => s.species).map((s) => toId(s.species)),
    dex,
    rules.gen,
    attacks,
  );
  function choose(index: number, id: string) {
    const next = emptySet(dex.species[id]?.n ?? '');
    next.item = stoneFor(next.species, rules) ?? '';
    setState((s) => ({ ...s, sets: s.sets.map((old, i) => (i === index ? next : old)) }));
  }
  function update<K extends keyof ToolSet>(index: number, key: K, value: ToolSet[K]) {
    setState((s) => ({
      ...s,
      sets: s.sets.map((set, i) => (i === index ? { ...set, [key]: value } : set)),
    }));
  }
  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <button
          className="btn btn-ghost"
          onClick={() => setState({ sets: blank(), reg: rules.reg })}
        >
          {es ? 'Vaciar equipo' : 'Clear team'}
        </button>
        {exportText && (
          <CopyButton
            text={exportText}
            label={es ? 'Copiar para Showdown' : 'Copy for Showdown'}
            done={es ? 'Copiado' : 'Copied'}
          />
        )}
      </div>
      {failed && (
        <p role="alert">
          {es
            ? 'No se pudo guardar. Copia el equipo antes de salir.'
            : 'Could not save. Copy your team before leaving.'}
        </p>
      )}
      <p className="mb-4 text-sm text-[var(--text-muted)]">
        {es
          ? 'Un borrador por formato en este dispositivo. No aporta estadísticas. Comprueba la legalidad de los movimientos y del equipo en Showdown.'
          : 'One local draft per format. Excluded from statistics. Check moves and team legality in Showdown.'}
      </p>
      <div className="grid gap-4 xl:grid-cols-2">
        {sets.map((s, i) => (
          <section key={i} className="panel rounded-2xl p-4">
            <h2 className="label">
              {es ? 'Integrante' : 'Member'} {i + 1}
            </h2>
            <Combobox
              label="Pokémon"
              options={options}
              values={s.species ? [toId(s.species)] : []}
              multiple={false}
              onChange={(v) => choose(i, v[0] ?? '')}
            />
            {s.species && (
              <>
                <div className="mt-2 flex justify-center">
                  <Sprite especie={s.species} size={62} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label>
                    {es ? 'Nivel' : 'Level'}
                    <input
                      className="input"
                      type="number"
                      disabled={rules.game === 'champions'}
                      min={1}
                      max={100}
                      value={s.level}
                      onChange={(e) => update(i, 'level', Number(e.target.value))}
                    />
                  </label>
                  <label>
                    {es ? 'Naturaleza' : 'Nature'}
                    <select
                      className="input"
                      value={s.nature}
                      onChange={(e) => update(i, 'nature', e.target.value)}
                    >
                      {naturas.map((n) => (
                        <option key={n}>{n}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {es ? 'Habilidad inicial' : 'Initial ability'}
                    <select
                      className="input"
                      value={s.ability}
                      onChange={(e) => update(i, 'ability', e.target.value)}
                    >
                      <option value="">{es ? 'Automática' : 'Automatic'}</option>
                      {abilities(entrySpecies(s.species, rules), dex, rules).map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {es ? 'Objeto' : 'Item'}
                    <select
                      className="input"
                      value={toId(s.item)}
                      onChange={(e) =>
                        update(i, 'item', g.items.get(toID(e.target.value))?.name ?? '')
                      }
                    >
                      <option value="">{es ? 'Ninguno' : 'None'}</option>
                      {items.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  {rules.game === 'sv' && (
                    <label>
                      Tera
                      <select
                        className="input"
                        value={s.teraType ?? ''}
                        onChange={(e) => update(i, 'teraType', e.target.value || undefined)}
                      >
                        <option value="">—</option>
                        {[...g.types]
                          .filter((t) => t.name !== '???')
                          .map((t) => (
                            <option key={t.name}>{t.name}</option>
                          ))}
                      </select>
                    </label>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {(['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const).map((k) => (
                    <label key={k} className="text-xs">
                      {k.toUpperCase()}
                      <input
                        className="input"
                        type="number"
                        min={0}
                        max={rules.game === 'champions' ? 32 : 252}
                        value={s.evs[k] ?? 0}
                        onChange={(e) =>
                          update(i, 'evs', { ...s.evs, [k]: Number(e.target.value) })
                        }
                      />
                    </label>
                  ))}
                </div>
                {rules.game !== 'champions' && (
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const).map((k) => (
                      <label key={k} className="text-xs">
                        IV {k.toUpperCase()}
                        <input
                          className="input"
                          type="number"
                          min={0}
                          max={31}
                          value={s.ivs[k] ?? 31}
                          onChange={(e) =>
                            update(i, 'ivs', { ...s.ivs, [k]: Number(e.target.value) })
                          }
                        />
                      </label>
                    ))}
                  </div>
                )}
                <div className="mt-2">
                  <Combobox
                    label={es ? 'Movimientos' : 'Moves'}
                    options={moves}
                    values={s.moves.map(toId)}
                    onChange={(v) =>
                      update(
                        i,
                        'moves',
                        v.slice(0, 4).map((m) => g.moves.get(toID(m))!.name),
                      )
                    }
                  />
                </div>
              </>
            )}
          </section>
        ))}
      </div>
      {errors.length > 0 && (
        <ul role="alert" className="mt-4 text-sm text-[var(--accent)]">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <section className="panel mt-5 overflow-x-auto rounded-2xl p-4">
        <h2 className="ink mb-3 text-xl">{es ? 'Coberturas del equipo' : 'Team coverage'}</h2>
        <table className="w-full min-w-[480px] text-center text-sm">
          <thead>
            <tr>
              <th>{es ? 'Tipo' : 'Type'}</th>
              <th>{es ? 'Débiles' : 'Weak'}</th>
              <th>{es ? 'Resisten' : 'Resist'}</th>
              <th>{es ? 'Inmunes' : 'Immune'}</th>
              <th>{es ? 'Cobertura' : 'Coverage'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.type} className="border-t border-[var(--border)]">
                <td className="py-1 text-left">
                  <TypeBadge type={r.type} small />
                </td>
                <td>{r.weak}</td>
                <td>{r.resist}</td>
                <td>{r.immune}</td>
                <td>
                  {r.covered}/{valid.length}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
