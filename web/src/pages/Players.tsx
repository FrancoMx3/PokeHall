import type { JugadorResumen, Manifest } from '@pokehall/shared';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Combobox } from '../components/Combobox';
import { Crown, IconSearch } from '../components/Icons';
import { RegMultiPicker } from '../components/RegMultiPicker';
import { Sprite } from '../components/Sprite';
import { EmptyState, ErrorState, Loading, PageTitle } from '../components/States';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { countryName, flag, formatNumber } from '../lib/format';
import { ORDENES, rankPlayers, type Orden } from '../lib/ranking';

const PAGE = 60;
const DIVISIONES = ['masters', 'senior', 'junior', ''] as const;

export default function PlayersPage() {
  const { t, lang } = useI18n();
  const { data, error, loading } = useData<JugadorResumen[]>('jugadores.json');
  const manifest = useData<Manifest>('manifest.json').data;
  const [params, setParams] = useSearchParams();
  const [visible, setVisible] = useState(PAGE);

  // Los filtros viven en la URL: se pueden compartir y sobreviven a recargar la página.
  const division = params.get('div') ?? 'masters';
  const paisesSel = (params.get('pais') ?? '').split(',').filter(Boolean);
  const q = params.get('q') ?? '';
  const regs = (params.get('regs') ?? '').split(',').filter(Boolean);
  const ordenParam = params.get('orden');
  const orden: Orden = ORDENES.includes(ordenParam as Orden) ? (ordenParam as Orden) : 'titulos';
  const set = (cambios: Record<string, string | null>) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(cambios)) {
      if (
        v === null ||
        v === '' ||
        (k === 'div' && v === 'masters') ||
        (k === 'orden' && v === 'titulos')
      )
        p.delete(k);
      else p.set(k, v);
    }
    // «Todas las divisiones» se guarda explícitamente para distinguirla del valor por defecto.
    if (cambios.div === '') p.set('div', 'todas');
    setParams(p, { replace: true });
    setVisible(PAGE);
  };
  const div = division === 'todas' ? '' : division;

  const corto = useMemo(
    () => new Map(manifest?.regulaciones.map((r) => [r.id, r.corto])),
    [manifest],
  );
  const lista = useMemo(
    () => rankPlayers(data ?? [], { regs, paises: paisesSel, division: div, q, orden }),
    [data, regs, paisesSel, div, q, orden],
  );

  // Países con jugadores en la división elegida, con su número de jugadores.
  const paises = useMemo(() => {
    const n = new Map<string, number>();
    for (const j of data ?? [])
      if (j.pais && (!div || j.division === div)) n.set(j.pais, (n.get(j.pais) ?? 0) + 1);
    const otro = lang === 'es' ? 'en' : 'es';
    return [...n]
      .map(([cc, c]) => ({ cc, c, nombre: countryName(cc, lang), otro: countryName(cc, otro) }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, lang));
  }, [data, div, lang]);
  const opcionesPais = useMemo(
    () =>
      paises.map((p) => ({
        value: p.cc,
        label: p.nombre,
        hint: String(p.c),
        icon: <span aria-hidden>{flag(p.cc)}</span>,
        buscar: `${p.otro} ${p.cc}`,
      })),
    [paises],
  );

  if (loading) return <Loading />;
  if (error) return <ErrorState error={error} />;
  const hayFiltros = Boolean(
    paisesSel.length || regs.length || q || division !== 'masters' || orden !== 'titulos',
  );

  return (
    <div>
      <PageTitle title={t('jugadores.titulo')} subtitle={t('jugadores.sub')} />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className="space-y-6 lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
          <Campo titulo={t('jugadores.buscar')} oculto>
            <div className="relative">
              <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
              <input
                id="buscar-jugador"
                aria-label={t('jugadores.buscar')}
                className="input !pl-10"
                placeholder={t('jugadores.buscar')}
                value={q}
                onChange={(e) => set({ q: e.target.value })}
              />
            </div>
          </Campo>
          <Combobox
            label={t('jugadores.pais')}
            placeholder={paisesSel.length ? t('jugadores.otroPais') : t('jugadores.escribePais')}
            options={opcionesPais}
            values={paisesSel}
            onChange={(v) => set({ pais: v.join(',') })}
            max={300}
          />
          <Campo titulo={t('buscar.division')}>
            <div className="flex flex-wrap gap-1.5">
              {DIVISIONES.map((d) => (
                <button
                  key={d || 'todas'}
                  type="button"
                  className="chip cursor-pointer"
                  aria-pressed={div === d}
                  onClick={() => set({ div: d })}
                >
                  {d ? t(`division.${d}` as 'division.masters') : t('buscar.todas')}
                </button>
              ))}
            </div>
          </Campo>
          <Campo titulo={t('jugadores.formatos')}>
            <p className="-mt-1 mb-2.5 text-xs text-[var(--text-faint)]">
              {t('jugadores.formatos.ayuda')}
            </p>
            <RegMultiPicker
              manifest={manifest}
              value={regs}
              onChange={(r) => set({ regs: r.join(',') })}
            />
          </Campo>
          {hayFiltros && (
            <button
              type="button"
              className="btn btn-ghost w-full justify-center"
              onClick={() => setParams(new URLSearchParams(), { replace: true })}
            >
              {t('jugadores.limpiar')}
            </button>
          )}
        </aside>

        <section aria-live="polite">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text-strong)]">
                {t('jugadores.resultado', { n: formatNumber(lista.length, lang) })}
              </span>
              {paisesSel.length > 0 && (
                <>
                  {' · '}
                  {paisesSel.map((cc) => `${flag(cc)} ${countryName(cc, lang)}`).join(', ')}
                </>
              )}
            </p>
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label={t('jugadores.orden')}
            >
              <span className="mr-1 text-xs text-[var(--text-faint)]">{t('jugadores.orden')}</span>
              {ORDENES.map((o) => (
                <button
                  key={o}
                  type="button"
                  className="chip cursor-pointer"
                  aria-pressed={orden === o}
                  onClick={() => set({ orden: o })}
                >
                  {t(`jugadores.orden.${o}` as 'jugadores.orden.titulos')}
                </button>
              ))}
            </div>
          </div>
          {orden === 'prestigio' && (
            <p className="mb-4 text-sm text-[var(--text-muted)]">{t('jugadores.prestigio')}</p>
          )}
          {lista.length === 0 ? (
            <EmptyState title={t('jugadores.vacio')} />
          ) : (
            <ol className="panel divide-y divide-[var(--border)] overflow-hidden rounded-2xl">
              <li
                aria-hidden
                className="hidden items-center gap-3 bg-[var(--surface-sunken)] px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-faint)] sm:flex"
              >
                <span className="w-7" />
                <span className="flex-1" />
                <span className="w-[134px]" />
                <span className="w-12 text-right">{t('jugador.titulos')}</span>
                <span className="w-12 text-right">{t('jugador.podios')}</span>
                <span className="w-12 text-right">{t('jugador.top5')}</span>
              </li>
              {lista.slice(0, visible).map((f, i) => {
                const { j } = f;
                const fila = (
                  <>
                    <span
                      className={`dex-no w-7 shrink-0 text-right text-sm font-semibold ${i < 3 && f.titulos > 0 ? '!text-[var(--accent)]' : ''}`}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-[var(--text-strong)]">
                        {j.pais && (
                          <span aria-hidden className="mr-1.5" title={countryName(j.pais, lang)}>
                            {flag(j.pais)}
                          </span>
                        )}
                        {j.nombre}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1">
                        {orden === 'prestigio' && (
                          <strong className="text-sm tabular-nums text-[var(--accent)]">
                            {formatNumber(f.prestigio, lang)} pts
                          </strong>
                        )}
                        {f.ganadas.length > 0 ? (
                          f.ganadas.slice(0, 8).map((r) => (
                            <span
                              key={r}
                              className="inline-flex items-center gap-0.5 rounded-md bg-[var(--hover)] px-1.5 py-px text-[11px] font-semibold text-[var(--accent)]"
                            >
                              <Crown size={10} /> {corto.get(r) ?? r.toUpperCase()}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-[var(--text-faint)]">
                            {j.regulaciones
                              .slice(0, 5)
                              .map((r) => corto.get(r) ?? r.toUpperCase())
                              .join(' · ')}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="hidden w-[134px] justify-end sm:flex" aria-hidden>
                      {j.especies_top.map((e) => (
                        <Sprite key={e} especie={e} size={44} animated={false} />
                      ))}
                    </span>
                    <Num v={f.titulos} fuerte titulo={t('jugador.titulos')} lang={lang} />
                    <Num v={f.podios} titulo={t('jugador.podios')} lang={lang} />
                    <Num v={f.top5} titulo={t('jugador.top5')} lang={lang} />
                  </>
                );
                return (
                  <li key={j.id}>
                    {j.perfil ? (
                      <Link
                        to={`/jugador/${j.id}`}
                        className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--hover)]"
                      >
                        {fila}
                      </Link>
                    ) : (
                      <div
                        className="flex items-center gap-3 px-4 py-2.5"
                        title={t('jugador.limitado')}
                      >
                        {fila}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {orden === 'titulos' && (
            <p className="mt-3 text-xs text-[var(--text-faint)]">{t('jugadores.ranking')}</p>
          )}
          {visible < lista.length && (
            <div className="mt-6 text-center">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setVisible((v) => v + PAGE)}
              >
                {t('buscar.masResultados')} ({formatNumber(lista.length - visible, lang)})
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Campo({
  titulo,
  htmlFor,
  oculto = false,
  children,
}: {
  titulo: string;
  htmlFor?: string;
  oculto?: boolean;
  children: ReactNode;
}) {
  const Etiqueta = htmlFor ? 'label' : 'p';
  return (
    <div role={htmlFor ? undefined : 'group'} aria-label={htmlFor ? undefined : titulo}>
      {!oculto && (
        <Etiqueta className="label" {...(htmlFor ? { htmlFor } : {})}>
          {titulo}
        </Etiqueta>
      )}
      {children}
    </div>
  );
}

function Num({
  v,
  titulo,
  fuerte = false,
  lang,
}: {
  v: number;
  titulo: string;
  fuerte?: boolean;
  lang: 'es' | 'en';
}) {
  return (
    <span
      title={titulo}
      className={`num w-12 shrink-0 text-right tabular-nums ${fuerte ? 'font-display text-lg font-semibold text-[var(--text-strong)]' : 'text-sm text-[var(--text-muted)]'}`}
    >
      {formatNumber(v, lang)}
    </span>
  );
}
