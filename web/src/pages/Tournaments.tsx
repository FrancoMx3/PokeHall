import type { Manifest, TorneoResumen } from '@pokehall/shared';
import { toId } from '@pokehall/shared';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { IconChevron, IconSearch, IconUser } from '../components/Icons';
import { Sprite } from '../components/Sprite';
import { EmptyState, ErrorState, Loading, PageTitle } from '../components/States';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { formatDate, formatNumber } from '../lib/format';

export default function TournamentsPage() {
  const { t, lang } = useI18n();
  const { data, error, loading } = useData<TorneoResumen[]>('torneos.json');
  const manifest = useData<Manifest>('manifest.json').data;
  const [q, setQ] = useState('');
  const [reg, setReg] = useState('');
  const [minPlayers, setMinPlayers] = useState(false);

  const grouped = useMemo(() => {
    const query = toId(q);
    const list = (data ?? []).filter(
      (x) => (!reg || x.regulacion === reg) && (!query || toId(x.nombre).includes(query)) && (!minPlayers || (x.jugadores ?? 0) >= 100),
    );
    const byMonth = new Map<string, TorneoResumen[]>();
    for (const x of list) byMonth.set(x.fecha.slice(0, 7), [...(byMonth.get(x.fecha.slice(0, 7)) ?? []), x]);
    return [...byMonth.entries()];
  }, [data, q, reg, minPlayers]);

  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} />;
  return (
    <div>
      <PageTitle title={t('torneos.titulo')} subtitle={t('torneos.sub')} />
      <div className="mx-auto mb-8 flex max-w-4xl flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <label htmlFor="buscar-torneo" className="sr-only">
            {t('torneos.buscar')}
          </label>
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
          <input id="buscar-torneo" className="input !pl-10" placeholder={t('torneos.buscar')} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <label className="sr-only" htmlFor="reg-torneos">
          {t('buscar.regulacion')}
        </label>
        <select id="reg-torneos" className="input !w-auto" value={reg} onChange={(e) => setReg(e.target.value)}>
          <option value="">{t('buscar.todas')}</option>
          {manifest?.regulaciones
            .filter((r) => r.torneos > 0)
            .map((r) => (
              <option key={r.id} value={r.id}>
                {r.nombre}
              </option>
            ))}
        </select>
        <button type="button" className="chip cursor-pointer" aria-pressed={minPlayers} onClick={() => setMinPlayers((m) => !m)}>
          <IconUser size={14} /> 100+
        </button>
      </div>
      {grouped.length === 0 ? (
        <EmptyState title={t('torneo.noEncontrado')} />
      ) : (
        <div className="mx-auto max-w-4xl space-y-8">
          {grouped.map(([month, list]) => (
            <section key={month} aria-label={month}>
              <h2 className="mb-3 font-display text-lg capitalize text-[var(--accent)]">
                {formatDate(`${month}-15`, lang, { month: 'long', year: 'numeric' })}
              </h2>
              <ul className="marble divide-y divide-[var(--border)] overflow-hidden rounded-2xl">
                {list.map((x) => (
                  <li key={x.id}>
                    <Link to={`/torneo/${x.id}`} className="flex items-center gap-4 px-4 py-3 transition hover:bg-[rgb(212_166_42/0.06)]">
                      <time dateTime={x.fecha} className="w-14 shrink-0 text-center">
                        <span className="block font-display text-xl leading-none">{x.fecha.slice(8)}</span>
                        <span className="text-[10px] uppercase text-[var(--text-faint)]">{formatDate(x.fecha, lang, { month: 'short' })}</span>
                      </time>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{x.nombre}</span>
                        <span className="block truncate text-xs text-[var(--text-muted)]">
                          {x.regulacion.toUpperCase()}
                          {x.jugadores ? ` · ${t('torneo.jugadores', { n: formatNumber(x.jugadores, lang) })}` : ''}
                          {x.campeon ? ` · ${t('torneos.campeon')}: ${x.campeon.jugador_nombre}` : ''}
                        </span>
                      </span>
                      <span className="hidden gap-0.5 md:flex" aria-hidden>
                        {x.campeon?.especies.map((e, i) => <Sprite key={`${e}-${i}`} especie={e} size={34} animated={false} />)}
                      </span>
                      <IconChevron size={16} className="shrink-0 text-[var(--text-faint)]" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
