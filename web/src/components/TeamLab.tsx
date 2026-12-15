import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  STAT_KEYS,
  toId,
  type DexData,
  type StatKey,
} from '@pokehall/shared';
import {
  abilities,
  coverage,
  damageRange,
  emptySet,
  generation,
  natures,
  speedStats,
  type Rules,
  type ToolField,
  type ToolSet,
} from '../lib/tools-engine';
import { exportTeam, entrySpecies, stoneFor } from '../lib/team-export';
import { toID } from '@smogon/calc';
import { Combobox } from './Combobox';
import { CopyButton } from './CopyButton';
import { Sprite } from './Sprite';
import { TypeBadge } from './TypeBadge';
import { useI18n } from '../i18n';

const INITIAL_FIELD: ToolField = {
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

const STAT_LABELS: Record<StatKey, string> = {
  hp: 'HP',
  atk: 'Atk',
  def: 'Def',
  spa: 'SpA',
  spd: 'SpD',
  spe: 'Spe',
};

export function TeamLab({
  rules,
  dex,
}: {
  rules: Rules;
  dex: DexData | null;
}) {
  const { lang, t } = useI18n(),
    es = lang === 'es';
  const [params, setParams] = useSearchParams();
  const g = generation(rules);
  const [sets, setSets] = useState<ToolSet[]>(
    Array.from({ length: 6 }, () => emptySet('')),
  );
  const [mode, setMode] = useState<'defensa' | 'ofensa'>('defensa');
  const [attacks, setAttacks] = useState<Record<string, string[]>>({});

  const teamIds = useMemo(
    () => sets.filter((s) => s.species).map((s) => toId(s.species)),
    [sets],
  );
  const rows = useMemo(
    () => coverage(teamIds, dex!, rules.gen, attacks),
    [teamIds, dex, rules.gen, attacks],
  );

  const options = useMemo(
    () =>
      [...g.species]
        .filter((s) => dex?.species[s.id]?.bs)
        .map((s) => ({
          value: s.id,
          label: s.name,
          icon: <Sprite especie={s.name} size={24} animated={false} />,
        })),
    [g.species, dex],
  );

  const moveOptions = useMemo(
    () =>
      [...g.moves]
        .filter((m) => m.category && m.category !== 'Status')
        .map((m) => ({ value: m.id, label: m.name })),
    [g.moves],
  );

  const choices = useMemo(
    () => {
      const m = new Map<string, string[]>();
      for (const s of sets) {
        if (s.species) m.set(toId(s.species), abilities(s.species, dex!, rules));
      }
      return m;
    },
    [sets, dex, rules],
  );

  const valid = sets.filter((s) => s.species);
  const { text: exportText, invalid } = exportTeam(sets, rules, dex!);
  const errors = invalid.map(
    (n) =>
      es
        ? `Integrante ${n}: añade un movimiento y revisa el reparto, habilidad, objeto y especies repetidas.`
        : `Member ${n}: add a move and check spread, ability, item and duplicate species.`,
  );

  function choose(index: number, id: string) {
    const next = emptySet(dex?.species[id]?.n ?? '');
    next.item = stoneFor(next.species, rules) ?? '';
    setSets((cur) =>
      cur.map((old, i) => (i === index ? next : old)),
    );
    setAttacks((prev) => {
      const next2 = { ...prev };
      delete next2[id];
      return next2;
    });
  }

  function update<K extends keyof ToolSet>(
    index: number,
    key: K,
    value: ToolSet[K],
  ) {
    setSets((cur) =>
      cur.map((set, i) => (i === index ? { ...set, [key]: value } : set)),
    );
  }

  function updateMoves(index: number, ids: string[]) {
    const names = ids
      .map((id) => g.moves.get(toID(id))?.name)
      .filter(Boolean) as string[];
    setSets((cur) =>
      cur.map((set, i) => {
        if (i !== index) return set;
        const species = set.species;
        if (!species) return set;
        return { ...set, moves: names };
      }),
    );
    setAttacks((prev) => {
      const next2 = { ...prev };
      const species = sets[index]?.species;
      if (species) next2[toId(species)] = names;
      return next2;
    });
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode('defensa')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${mode === 'defensa' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--hover)]'}`}
          >
            {es ? 'Cobertura defensiva' : 'Defensive coverage'}
          </button>
          <button
            type="button"
            onClick={() => setMode('ofensa')}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${mode === 'ofensa' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--hover)]'}`}
          >
            {es ? 'Cobertura ofensiva' : 'Offensive coverage'}
          </button>
        </div>
        {exportText && (
          <CopyButton text={exportText} label={es ? 'Copiar para Showdown' : 'Copy for Showdown'} done={es ? 'Copiado' : 'Copied'} />
        )}
      </div>

      {errors.length > 0 && (
        <ul role="alert" className="mb-4 text-sm text-[var(--accent)]">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      {/* Equipo: hasta 6 Pokémon con sus sets completos */}
      <section className="mb-6 panel rounded-2xl p-5">
        <h2 className="mb-4 text-xl font-semibold">
          {es ? 'Equipo (hasta 6)' : 'Team (up to 6)'}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {sets.map((s, i) => (
            <div key={i} className="panel rounded-xl p-4">
              <label className="block text-xs font-semibold text-[var(--text-muted)] mb-2">
                {es ? 'Integrante' : 'Member'} {i + 1}
              </label>
              <Combobox
                label="Pokémon"
                options={options}
                values={s.species ? [toId(s.species)] : []}
                multiple={false}
                onChange={(v) => choose(i, v[0] ?? '')}
              />
              {s.species && (
                <div className="mt-3 flex justify-center">
                  <Sprite especie={s.species} size={48} animated={false} />
                </div>
              )}
              {s.species && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <label className="text-xs">
                    {es ? 'Habilidad' : 'Ability'}
                    <select
                      className="input mt-1"
                      value={s.ability}
                      onChange={(e) => update(i, 'ability', e.target.value)}
                    >
                      <option value="">
                        {es ? 'Automática' : 'Automatic'} ·{' '}
                        {choices.get(toId(s.species))?.[0] ?? ''}
                      </option>
                      {choices.get(toId(s.species))?.map((a) => (
                        <option key={a}>{a}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs">
                    {es ? 'Objeto' : 'Item'}
                    <select
                      className="input mt-1"
                      value={s.item}
                      onChange={(e) => update(i, 'item', e.target.value)}
                    >
                      <option value="">{es ? 'Ninguno' : 'None'}</option>
                      {[...g.items].map((it) => (
                        <option key={it.id}>{it.name}</option>
                      ))}
                    </select>
                  </label>
                  {rules.game === 'sv' && (
                    <label className="text-xs col-span-2">
                      Tera
                      <select
                        className="input mt-1"
                        value={s.teraType ?? ''}
                        onChange={(e) =>
                          update(i, 'teraType', e.target.value || undefined)}
                      >
                        <option value="">{es ? 'Sin Tera' : 'Not Terastallized'}</option>
                        {[...g.types]
                          .filter((t) => t.name !== '???' && t.name !== 'Stellar')
                          .map((t) => (
                            <option key={t.name}>{t.name}</option>
                          ))}
                      </select>
                    </label>
                  )}
                </div>
              )}
              {s.species && (
                <div className="mt-3 grid grid-cols-3 gap-1">
                  {STAT_KEYS.map((k) => (
                    <label key={k} className="text-xs">
                      {STAT_LABELS[k]}
                      <input
                        className="input mt-1 w-full"
                        type="number"
                        min={0}
                        max={rules.game === 'champions' ? 32 : 252}
                        value={s.evs[k] ?? 0}
                        onChange={(e) =>
                          update(i, 'evs', { ...s.evs, [k]: Number(e.target.value) })}
                      />
                    </label>
                  ))}
                </div>
              )}
              {s.species && (
                <div className="mt-3">
                  <label className="text-xs block mb-1">
                    {es ? 'Movimientos' : 'Moves'}
                  </label>
                  <Combobox
                    label={es ? 'Movimientos' : 'Moves'}
                    options={moveOptions}
                    values={attacks[toId(s.species)] ?? s.moves.map(toId)}
                    onChange={(ids) => updateMoves(i, ids)}
                    max={4}
                  />
                </div>
              )}
            </div>
          ))}
          {sets.length < 6 && (
            <button
              type="button"
              onClick={() =>
                setSets((cur) => [...cur, emptySet('')])
              }
              className="col-span-2 sm:col-span-1 lg:col-span-1 panel border-2 border-dashed rounded-xl p-10 text-center hover:bg-[var(--hover)]"
            >
              {es ? '+ Añadir Pokémon' : '+ Add Pokémon'}
            </button>
          )}
        </div>
      </section>

      {/* Tabla de cobertura */}
      <section className="panel rounded-2xl p-5">
        <h2 className="mb-4 text-xl font-semibold">
          {mode === 'defensa'
            ? es
              ? 'Cobertura defensiva del equipo'
              : 'Team defensive coverage'
            : es
              ? 'Cobertura ofensiva del equipo'
              : 'Team offensive coverage'}
        </h2>
        <table className="w-full min-w-[600px] text-center text-sm">
          <thead>
            <tr>
              <th>{es ? 'Tipo' : 'Type'}</th>
              {mode === 'defensa' ? (
                <>
                  <th>{es ? 'Débiles' : 'Weak'}</th>
                  <th>{es ? 'Resisten' : 'Resist'}</th>
                  <th>{es ? 'Inmunes' : 'Immune'}</th>
                </>
              ) : (
                <th>{es ? 'Cobertura' : 'Coverage'}</th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const cubridores =
                mode === 'ofensa'
                  ? r.cubiertoPor.map((id) => dex!.species[id]?.n ?? id).join(', ')
                  : '';
              return (
                <tr key={r.type} className="border-t border-[var(--border)]">
                  <td className="py-2 text-left">
                    <TypeBadge type={r.type} small />
                  </td>
                  {mode === 'defensa' ? (
                    <>
                      <td>{r.weak}</td>
                      <td>{r.resist}</td>
                      <td>{r.immune}</td>
                    </>
                  ) : (
                    <td title={cubridores}>
                      {r.covered} / {teamIds.length}{' '}
                      {cubridores && (
                        <span className="text-[10px] text-[var(--text-muted)] block mt-1">
                          {es ? 'Cubre:' : 'Covers:'} {cubridores}
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-[var(--text-muted)]">
          {mode === 'defensa'
            ? es
              ? 'Debilidades, resistencias e inmunidades por tipos, sin objetos ni habilidades.'
              : 'Type-only weaknesses, resistances and immunities, without items or abilities.'
            : es
              ? 'Cada fila muestra cuántos integrantes tienen un movimiento supereficaz contra ese tipo, y qué Pokémon lo hacen.'
              : 'Each row shows how many team members have a super-effective move against that type, and which Pokémon do.'}
        </p>
      </section>

      {exportText && (
        <div className="mt-4 text-xs text-[var(--text-muted)]">
          {es
            ? 'Exporta a Showdown para validar la legalidad completa del equipo.'
            : 'Export to Showdown to validate full team legality.'}
        </div>
      )}
    </div>
  );
}
