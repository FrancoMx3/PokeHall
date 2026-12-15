import { toId, type Equipo, type DexData } from '@pokehall/shared';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { formatShare } from '../lib/meta-series';
import { battleSet, damage, defensiveChart, profile, spread } from '../lib/strategy';
import { ErrorState, Loading } from './States';
import type { StrategyProps } from './Strategy';
import { TypeBadge } from './TypeBadge';

export default function StrategyPanel({ game, id, reg }: StrategyProps) {
  const { lang } = useI18n();
  const es = lang === 'es';
  const teams = useData<Equipo[]>(`equipos/${reg}.json`);
  const dex = useData<DexData>('dex.json');
  const error = teams.error ?? dex.error;
  if (error) return <ErrorState error={error} />;
  if (!teams.data || !dex.data) return <Loading />;
  const species = dex.data.species[id];
  const info = profile(teams.data, id, game, species?.bs?.spe);
  const chart = defensiveChart(species?.t ?? []);
  return (
    <div className="mt-4 space-y-4">
      <p className="text-xs text-[var(--text-muted)]">
        {es ? 'Sets válidos por dato sobre' : 'Valid sets per metric out of'} {info.total} · Top 5
      </p>
      <Distribution title={es ? 'Naturalezas' : 'Natures'} data={info.natures} />
      <Distribution
        title={game === 'sv' ? 'EVs' : es ? 'Puntos de Champions' : 'Champions points'}
        data={info.spreads}
        hint={
          es ? 'PS / Atq / Def / At. Esp. / Def. Esp. / Vel' : 'HP / Atk / Def / SpA / SpD / Spe'
        }
      />
      <Distribution
        title={es ? 'Velocidad · Nv. 50' : 'Speed · Lv. 50'}
        data={info.speeds}
        hint={
          es
            ? game === 'sv'
              ? 'Sin modificadores de combate. IV omitido = 31.'
              : 'Sin modificadores de combate. Cálculo para los repartos publicados de Champions.'
            : game === 'sv'
              ? 'Before battle modifiers. Missing IV = 31.'
              : 'Before battle modifiers. Based on published Champions spreads.'
        }
      />
      <section>
        <h3 className="label">{es ? 'Cobertura defensiva' : 'Defensive coverage'}</h3>
        <p className="my-1 text-xs">
          {es
            ? 'Solo tipos, sin habilidades, objetos ni teracristalización.'
            : 'Types only, without abilities, items or Tera.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {chart.map(({ type, factor }) => (
            <span key={type} className="text-xs">
              <TypeBadge type={type} small /> ×{factor}
            </span>
          ))}
          {!chart.length && (es ? 'Sin datos de tipos' : 'No type data')}
        </div>
      </section>
      {game === 'sv' && <DamagePanel teams={teams.data} id={id} />}
    </div>
  );
}

function Distribution({
  title,
  data,
  hint,
}: {
  title: string;
  data: ReturnType<typeof profile>['natures'];
  hint?: string;
}) {
  const { lang } = useI18n();
  const [all, setAll] = useState(false);
  return (
    <section>
      <h3 className="label">
        {title} · {data.total}
      </h3>
      {hint && <p className="text-xs text-[var(--text-muted)]">{hint}</p>}
      {!data.total && <p>{lang === 'es' ? 'Sin datos suficientes' : 'Insufficient data'}</p>}
      <ul className="mt-1 space-y-1 tabular-nums">
        {data.rows.slice(0, all ? undefined : 4).map(([label, count]) => (
          <li key={label} className="flex flex-wrap justify-between gap-x-2">
            <span>{label}</span>
            <span>
              {count} · {formatShare(count, data.total)}%
            </span>
          </li>
        ))}
      </ul>
      {data.rows.length > 4 && (
        <button
          className="cursor-pointer text-xs text-[var(--accent)]"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all
            ? lang === 'es'
              ? 'Ver menos'
              : 'Show less'
            : lang === 'es'
              ? 'Ver todo'
              : 'Show all'}
        </button>
      )}
    </section>
  );
}

function DamagePanel({ teams, id }: { teams: Equipo[]; id: string }) {
  const { lang } = useI18n();
  const es = lang === 'es';
  const [attack, setAttack] = useState(0);
  const [defend, setDefend] = useState(0);
  const [target, setTarget] = useState('');
  const entries = useMemo(
    () =>
      teams
        .flatMap((t) =>
          t.pokemon.flatMap((p) => {
            const set = battleSet(p);
            return set
              ? [
                  {
                    set,
                    team: t,
                    label: `${t.jugador_nombre} · ${t.fecha} · ${set.nature} · ${spread(p, 'sv')}`,
                  },
                ]
              : [];
          }),
        )
        .sort((a, b) => a.label.localeCompare(b.label)),
    [teams],
  );
  const attackers = entries.filter((e) => toId(e.set.name) === id && e.set.moves.length);
  const names = [...new Set(entries.map((e) => e.set.name))].sort((a, b) => a.localeCompare(b));
  const selected = target || names[0];
  const defenders = entries.filter((e) => e.set.name === selected);
  const a = attackers[attack],
    b = defenders[defend];
  if (!a || !b)
    return (
      <p>
        {es
          ? 'Daño: sin sets compatibles con ataques de un golpe.'
          : 'Damage: no compatible sets with single-hit attacks.'}
      </p>
    );
  function picker(
    label: string,
    options: typeof entries,
    value: number,
    change: (n: number) => void,
  ) {
    const entry = options[value]!;
    return (
      <div>
        <label className="block">
          {label}
          <select
            className="input mt-1 w-full min-w-0"
            value={value}
            onChange={(e) => change(Number(e.target.value))}
          >
            {options.map((o, i) => (
              <option key={i} value={i}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <p className="mt-1 text-xs">{entry.label}</p>
        <Link
          className="text-xs text-[var(--accent)] underline"
          to={`/torneo/${entry.team.torneo_id}`}
        >
          {entry.set.name} · {entry.set.item} · {entry.set.ability}
        </Link>
      </div>
    );
  }
  return (
    <section className="space-y-2 border-t border-[var(--border)] pt-3">
      <h3 className="label">{es ? 'Daño estimado · Dobles' : 'Estimated damage · Doubles'}</h3>
      <p className="text-xs">
        {es
          ? 'Sets del Top 5 a nivel 50, PS completos, IV omitidos a 31, sin Tera ni efectos iniciales de campo. Solo ataques de potencia positiva y un golpe.'
          : 'Top 5 sets at level 50, full HP, missing IVs at 31, no Tera or initial field effects. Positive-power single hits only.'}
      </p>
      {picker(es ? 'Atacante' : 'Attacker', attackers, attack, setAttack)}
      <label className="block">
        {es ? 'Forma rival' : 'Opposing form'}
        <select
          className="input mt-1"
          value={selected}
          onChange={(e) => {
            setTarget(e.target.value);
            setDefend(0);
          }}
        >
          {names.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      {picker(es ? 'Set rival' : 'Opposing set', defenders, defend, setDefend)}
      <ul aria-live="polite">
        {a.set.moves.map((name) => {
          const result = damage(a.set, b.set, name);
          const pct = (v: number) => (result ? ((100 * v) / result.hp).toFixed(1) : '');
          return (
            <li key={name} className="flex flex-wrap justify-between gap-x-2 py-1">
              <strong>{name}</strong>
              <span className="tabular-nums">
                {result
                  ? `${result.min}–${result.max} / ${result.hp} · ${pct(result.min)}–${pct(result.max)}%`
                  : es
                    ? 'No disponible'
                    : 'Unavailable'}
              </span>
            </li>
          );
        })}
      </ul>
      <a className="text-xs underline" href="https://github.com/smogon/damage-calc">
        Smogon Damage Calculator
      </a>{' '}
      ·{' '}
      <a className="text-xs underline" href="/smogon-calc-license.txt">
        MIT
      </a>
    </section>
  );
}
