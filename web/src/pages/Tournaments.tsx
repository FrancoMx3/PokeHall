import type { Manifest, TorneoResumen } from '@pokehall/shared';
import { toId } from '@pokehall/shared';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { IconChevron, IconSearch, IconUser } from '../components/Icons';
import { RegChip } from '../components/RegChip';
import { Sprite } from '../components/Sprite';
import { EmptyState, ErrorState, Loading, PageTitle } from '../components/States';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { formatDate, formatNumber } from '../lib/format';
import { groupRegs, juegoName, regName } from '../lib/regs';

/** Torneos que se pintan de una vez (el resto con "Mostrar más"). */
const PAGE = 150;

export default function TournamentsPage() {
  const { t, lang } = useI18n();
  const { data, error, loading } = useData<TorneoResumen[]>('torneos.json');
  const manifest = useData<Manifest>('manifest.json').data;
  const [q, setQ] = useState('');
  const [reg, setReg] = useState('');
  const [minPlayers, setMinPlayers] = useState(false);
  const [visible, setVisible] = useState(PAGE);
  const grupos = useMemo(() => groupRegs(manifest, (r) => r.torneos > 0), [manifest]);

  // "reg" admite una regulación ("m-d") o un juego completo ("juego:sv").
  const { grouped, total } = useMemo(() => {
    const query = toId(q);
    const juego = reg.startsWith('juego:') ? reg.slice(6) : null;
    const regsJuego = new Set(grupos.find((g) => g.juego.id === juego)?.regs.map((r) => r.id));
    const list = (data ?? []).filter(
      (x) =>
        (!reg || (juego ? regsJuego.has(x.regulacion) : x.regulacion === reg)) &&
        (!query || toId(x.nombre).includes(query)) &&
        (!minPlayers || (x.jugadores ?? 0) >= 100),
    );
    const byMonth = new Map<string, TorneoResumen[]>();
    for (const x of list.slice(0, visible)) byMonth.set(x.fecha.slice(0, 7), [...(byMonth.get(x.fecha.slice(0, 7)) ?? []), x]);
    return { grouped: [...byMonth.entries()], total: list.length };
  }, [data, q, reg, minPlayers, grupos, visible]);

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
          <input id="buscar-torneo" className="input !pl-10" placeholder={t('torneos.buscar')} value={q} onChange={(e) => {
              setQ(e.target.value);
              setVisible(PAGE);
            }} />
        </div>
        <label className="sr-only" htmlFor="reg-torneos">
          {t('buscar.regulacion')}
        </label>
        <select
          id="reg-torneos"
          className="input !w-auto max-w-full"
          value={reg}
          onChange={(e) => {
            setReg(e.target.value);
            setVisible(PAGE);
          }}
        >
          <option value="">{t('buscar.todosJuegos')}</option>
          {grupos.map(({ juego, regs }) => (
            <optgroup key={juego.id} label={juegoName(juego, lang)}>
              <option value={`juego:${juego.id}`}>{t('buscar.juegoCompleto', { juego: juegoName(juego, lang) })}</option>
              {regs.map((r) => (
                <option key={r.id} value={r.id}>
                  {regName(r, lang)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button type="button" className="chip cursor-pointer" aria-pressed={minPlayers} onClick={() => {
            setMinPlayers((m) => !m);
            setVisible(PAGE);
          }}>
          <IconUser size={14} /> 100+
        </button>
      </div>
      {grouped.length === 0 ? (
        <EmptyState title={t('torneo.noEncontrado')} />
      ) : (
        <div className="mx-auto max-w-4xl space-y-8">
          {grouped.map(([month, list]) => (
            <section key={month} aria-label={month}>
              <h2 className="mb-3 text-2xl first-letter:uppercase">
                {/* Solo la inicial: «Diciembre de 2026», no «Diciembre De 2026». */}
                {formatDate(`${month}-15`, lang, { month: 'long', year: 'numeric' })}
              </h2>
              <ul className="panel divide-y divide-[var(--border)] overflow-hidden rounded-2xl">
                {list.map((x) => (
                  <li key={x.id}>
                    <Link to={`/torneo/${x.id}`} className="group flex items-center gap-4 px-4 py-3 transition-colors hover:bg-[var(--hover)]">
                      <time dateTime={x.fecha} className="w-14 shrink-0 text-center">
                        <span className="num block font-display text-2xl font-semibold leading-none text-[var(--text-strong)]">{x.fecha.slice(8)}</span>
                        <span className="text-[10px] uppercase text-[var(--text-faint)]">{formatDate(x.fecha, lang, { month: 'short' })}</span>
                      </time>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate font-medium text-[var(--text-strong)]">{x.nombre}</span>
                          <RegChip id={x.regulacion} />
                        </span>
                        <span className="block truncate text-xs text-[var(--text-muted)]">
                          {x.jugadores ? t('torneo.jugadores', { n: formatNumber(x.jugadores, lang) }) : ''}
                          {x.campeon ? `${x.jugadores ? ' · ' : ''}${t('torneos.campeon')}: ${x.campeon.jugador_nombre}` : ''}
                        </span>
                      </span>
                      <span className="hidden gap-0.5 md:flex" aria-hidden>
                        {x.campeon?.especies.map((e, i) => <Sprite key={`${e}-${i}`} especie={e} size={34} animated={false} />)}
                      </span>
                      <IconChevron size={16} className="nudge shrink-0 text-[var(--text-faint)]" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {visible < total && (
            <div className="text-center">
              <button type="button" className="btn btn-ghost" onClick={() => setVisible((v) => v + PAGE)}>
                {t('buscar.masResultados')} ({formatNumber(total - visible, lang)})
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
