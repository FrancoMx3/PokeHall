import type { JugadorResumen } from '@pokehall/shared';
import { toId } from '@pokehall/shared';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { Crown, IconSearch } from '../components/Icons';
import { Medal } from '../components/Medal';
import { Sprite } from '../components/Sprite';
import { EmptyState, ErrorState, Loading, PageTitle } from '../components/States';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { flag, formatNumber } from '../lib/format';

const PAGE = 60;

export default function PlayersPage() {
  const { t, lang } = useI18n();
  const { data, error, loading } = useData<JugadorResumen[]>('jugadores.json');
  const [q, setQ] = useState('');
  const [division, setDivision] = useState<string>('masters');
  const [visible, setVisible] = useState(PAGE);
  const list = useMemo(() => {
    const query = toId(q);
    return (data ?? []).filter((j) => (!division || j.division === division) && (!query || toId(j.nombre).includes(query) || j.id.includes(query)));
  }, [data, q, division]);

  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} />;
  return (
    <div>
      <PageTitle title={t('jugadores.titulo')} subtitle={t('jugadores.sub')} />
      <div className="mx-auto mb-6 flex max-w-3xl flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <label htmlFor="buscar-jugador" className="sr-only">
            {t('jugadores.buscar')}
          </label>
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
          <input id="buscar-jugador" className="input !pl-10" placeholder={t('jugadores.buscar')} value={q} onChange={(e) => { setQ(e.target.value); setVisible(PAGE); }} />
        </div>
        <div className="flex gap-1.5" role="group" aria-label={t('buscar.division')}>
          {['masters', 'senior', 'junior', ''].map((d) => (
            <button key={d || 'todas'} type="button" className="chip cursor-pointer" aria-pressed={division === d} onClick={() => setDivision(d)}>
              {d ? t(`division.${d}` as 'division.masters') : t('buscar.todas')}
            </button>
          ))}
        </div>
      </div>
      <p className="mb-3 text-center text-xs text-[var(--text-faint)]">{t('jugadores.ranking')}</p>
      {list.length === 0 ? (
        <EmptyState title={t('jugador.noEncontrado')} />
      ) : (
        <ol className="marble mx-auto max-w-4xl divide-y divide-[var(--border)] overflow-hidden rounded-2xl">
          {list.slice(0, visible).map((j, i) => {
            const row = (
              <>
                <span className="w-8 shrink-0 text-right font-display text-sm text-[var(--text-faint)]">{i + 1}</span>
                <Medal puesto={j.mejor} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {j.pais && <span aria-hidden className="mr-1.5">{flag(j.pais)}</span>}
                    {j.nombre}
                  </span>
                  <span className="block text-xs text-[var(--text-muted)]">
                    {j.regulaciones.slice(0, 4).join(' · ').toUpperCase()}
                  </span>
                </span>
                <span className="hidden gap-0.5 sm:flex" aria-hidden>
                  {j.especies_top.map((e) => <Sprite key={e} especie={e} size={34} animated={false} />)}
                </span>
                <span className="flex w-28 shrink-0 items-center justify-end gap-3 text-sm tabular-nums">
                  <span className="inline-flex items-center gap-1" title={t('jugador.titulos')}>
                    <Crown size={14} /> {formatNumber(j.titulos, lang)}
                  </span>
                  <span className="text-[var(--text-muted)]" title={t('jugador.top5')}>
                    {formatNumber(j.top5, lang)}
                  </span>
                </span>
              </>
            );
            return (
              <li key={j.id}>
                {j.perfil ? (
                  <Link to={`/jugador/${j.id}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-[rgb(212_166_42/0.06)]">
                    {row}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 px-4 py-3" title={t('jugador.limitado')}>
                    {row}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {visible < list.length && (
        <div className="mt-6 text-center">
          <button type="button" className="btn btn-gold" onClick={() => setVisible((v) => v + PAGE)}>
            {t('buscar.masResultados')} ({formatNumber(list.length - visible, lang)})
          </button>
        </div>
      )}
    </div>
  );
}
