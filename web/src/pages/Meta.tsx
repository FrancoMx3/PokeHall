import type { EspecieStats, Manifest, MetaStats } from '@pokehall/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Crown, IconSearch } from '../components/Icons';
import { Sprite } from '../components/Sprite';
import { EmptyState, ErrorState, Loading, NotFound, PageTitle } from '../components/States';
import { TypeBadge } from '../components/TypeBadge';
import { useI18n } from '../i18n';
import { monthlySeries, previousRegulation, seriesDelta } from '../lib/meta-series';
import { useData } from '../lib/data';
import { EASE } from '../lib/motion';
import { groupRegs, juegoName, regName } from '../lib/regs';
import { typesOf, useDex } from '../lib/dex';
import { formatDate, formatNumber } from '../lib/format';

const TOP = 30;

/** Elige la regulación por defecto: la vigente con equipos, o la más reciente con equipos. */
function defaultReg(m: Manifest | null): string | null {
  if (!m) return null;
  return (
    (
      m.regulaciones.find((r) => r.actual && r.equipos > 0) ??
      m.regulaciones.find((r) => r.equipos > 0)
    )?.id ?? null
  );
}

export default function MetaPage() {
  const { reg: regParam } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const pk = params.get('pk');
  const { t, lang } = useI18n();
  const manifest = useData<Manifest>('manifest.json');
  const reg = regParam ?? defaultReg(manifest.data);
  const { data, error, loading } = useData<MetaStats>(reg ? `meta/${reg}.json` : null);
  const [sel, setSel] = useState<string | null>(null);

  // Al cambiar de regulación se selecciona el Pokémon pedido en ?pk= o, si no, el más usado.
  useEffect(() => {
    setSel((data?.especies.find((e) => e.id === pk) ?? data?.especies[0])?.id ?? null);
  }, [data, pk]);

  const grupos = useMemo(() => groupRegs(manifest.data), [manifest.data]);
  const selected = data?.especies.find((e) => e.id === sel) ?? null;
  const maxPct = data?.especies[0]?.pct ?? 100;
  // Los ids de compañeros y núcleos son de especie base: se traducen con el propio ranking.
  const names = useMemo(() => new Map(data?.especies.map((e) => [e.id, e.especie])), [data]);
  // Regulación anterior del mismo juego, para comparar el uso de cada Pokémon (M-C → M-D).
  const anterior = useMemo(
    () => (reg && manifest.data ? previousRegulation(manifest.data.regulaciones, reg) : null),
    [manifest.data, reg],
  );
  const metaAnterior = useData<MetaStats>(anterior ? `meta/${anterior.id}.json` : null).data;
  const actualCorto = manifest.data?.regulaciones.find((r) => r.id === reg)?.corto ?? '';

  return (
    <div>
      <PageTitle title={t('meta.titulo')} subtitle={t('meta.sub')} />
      {/* Regulaciones agrupadas por juego */}
      <nav
        aria-label={t('buscar.regulacion')}
        className="mb-10 flex flex-wrap justify-center gap-x-8 gap-y-4"
      >
        {grupos.map(({ juego, regs }) => (
          <div
            key={juego.id}
            role="group"
            aria-label={juegoName(juego, lang)}
            className="text-center"
          >
            <p className="eyebrow mb-2 text-[var(--text-faint)]">{juego.corto}</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {regs.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="chip cursor-pointer"
                  aria-pressed={r.id === reg}
                  onClick={() => navigate(`/meta/${r.id}`)}
                  title={`${regName(r, lang)} · ${juegoName(juego, lang)}`}
                >
                  {r.corto}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {manifest.loading || loading ? (
        <Loading />
      ) : error?.name === 'NotFoundError' ? (
        <NotFound message={t('meta.sinDatos')} />
      ) : error ? (
        <ErrorState error={error} />
      ) : !data || data.especies.length === 0 ? (
        <EmptyState title={t('meta.sinDatos')} />
      ) : (
        <>
          <p className="mb-6 text-center text-sm text-[var(--text-muted)]">
            {t('meta.resumen', {
              equipos: formatNumber(data.equipos, lang),
              torneos: formatNumber(data.torneos, lang),
            })}
          </p>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            {/* Ranking de uso: una sola serie (magnitud) en un único tono dorado. */}
            <section aria-labelledby="ranking" className="panel rounded-2xl p-3 sm:p-4">
              <h2 id="ranking" className="mb-2 px-2 font-display text-lg text-[var(--accent)]">
                {t('meta.ranking')}
              </h2>
              <ol className="space-y-0.5">
                {data.especies.slice(0, TOP).map((e, i) => (
                  <li key={e.id}>
                    <button
                      type="button"
                      onClick={() => setSel(e.id)}
                      aria-pressed={e.id === sel}
                      title={`${e.especie}: ${t('meta.usos', { usos: e.usos, total: data.equipos })} · ${t('meta.titulos', { n: e.titulos })}`}
                      className="group flex w-full items-center gap-2 rounded-xl px-2 py-1 text-left transition hover:bg-[var(--hover)] aria-pressed:bg-[var(--tint)]"
                    >
                      <span className="w-6 shrink-0 text-right text-xs tabular-nums text-[var(--text-faint)]">
                        {i + 1}
                      </span>
                      <Sprite especie={e.especie} size={36} animated={false} />
                      <span className="w-28 shrink-0 truncate text-sm font-medium sm:w-36">
                        {e.especie}
                      </span>
                      <span className="relative h-2.5 flex-1" aria-hidden>
                        <motion.span
                          className="absolute inset-y-0 left-0 rounded-r-[4px] bg-[var(--bar)]"
                          initial={{ width: 0 }}
                          animate={{ width: `${(e.pct / maxPct) * 100}%` }}
                          transition={{ duration: 0.8, delay: Math.min(i, 15) * 0.03, ease: EASE }}
                        />
                      </span>
                      <span className="w-12 shrink-0 text-right text-sm tabular-nums">
                        {formatNumber(e.pct, lang)}%
                      </span>
                      <span className="hidden w-10 shrink-0 items-center justify-end gap-0.5 text-xs text-[var(--text-muted)] sm:flex">
                        {e.titulos > 0 && (
                          <>
                            <Crown size={12} /> {e.titulos}
                          </>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>

            <div className="lg:sticky lg:top-24 lg:self-start">
              <AnimatePresence mode="wait">
                {selected && (
                  <motion.div
                    key={selected.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3 }}
                  >
                    <SpeciesDetail
                      e={selected}
                      meta={data}
                      reg={reg!}
                      names={names}
                      comparativa={
                        anterior && metaAnterior
                          ? { corto: anterior.corto, actual: actualCorto, meta: metaAnterior }
                          : null
                      }
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {data.nucleos.length > 0 && (
            <section aria-labelledby="nucleos" className="mt-12">
              <h2 id="nucleos" className="ink mb-4 text-2xl font-semibold">
                {t('meta.nucleos')}
              </h2>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {data.nucleos.slice(0, 12).map((n) => (
                  <Core
                    key={`${n.a}-${n.b}`}
                    a={n.a}
                    b={n.b}
                    pct={n.pct}
                    usos={n.usos}
                    reg={reg!}
                    names={names}
                  />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Core({
  a,
  b,
  pct,
  usos,
  reg,
  names,
}: {
  a: string;
  b: string;
  pct: number;
  usos: number;
  reg: string;
  names: Map<string, string>;
}) {
  const dex = useDex();
  const { lang } = useI18n();
  const na = names.get(a) ?? dex?.species[a]?.n ?? a;
  const nb = names.get(b) ?? dex?.species[b]?.n ?? b;
  return (
    <li>
      <Link
        to={`/buscar?reg=${reg}&pk=${a},${b}`}
        className="panel flex items-center gap-3 rounded-2xl p-3 transition hover:border-[var(--border-strong)]"
      >
        <span className="flex -space-x-3">
          <Sprite especie={na} size={44} animated={false} />
          <Sprite especie={nb} size={44} animated={false} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">
            {na} + {nb}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            {formatNumber(pct, lang)}% · {usos}
          </span>
        </span>
      </Link>
    </li>
  );
}

function SpeciesDetail({
  e,
  meta,
  reg,
  names,
  comparativa,
}: {
  e: EspecieStats;
  meta: MetaStats;
  reg: string;
  names: Map<string, string>;
  comparativa: { corto: string; actual: string; meta: MetaStats } | null;
}) {
  const { t, lang } = useI18n();
  const dex = useDex();
  const types = typesOf(dex, e.especie);
  const serie = useMemo(
    // `uso` ya viene en porcentaje del mes (ver MetaStats.timeline); antes se dividía otra vez entre los
    // equipos y la línea bajaba en los meses con más torneos aunque el uso real subiera.
    () => monthlySeries(meta, e.id),
    [meta, e.id],
  );
  const listas: [string, EspecieStats['objetos']][] = [
    [t('meta.objetos'), e.objetos],
    [t('meta.habilidades'), e.habilidades],
    [t('meta.teratipos'), e.teratipos],
    [t('meta.movimientos'), e.movimientos],
  ];
  const sinSets = e.habilidades.length === 0 && e.movimientos.length === 0;
  return (
    <article className="panel rounded-2xl p-5" aria-label={e.especie}>
      <header className="flex items-center gap-4">
        {/* El disco va DETRÁS: el sprite también se posiciona para quedar por encima de él. */}
        <div className="relative isolate shrink-0">
          <div
            aria-hidden
            className="absolute inset-2 -z-10 rounded-full bg-[var(--surface-sunken)]"
          />
          <Sprite especie={e.especie} size={96} className="relative" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="ink truncate text-2xl font-bold">{e.especie}</h2>
          <div className="mt-1 flex flex-wrap gap-1">
            {types.map((ty) => (
              <TypeBadge key={ty} type={ty} small />
            ))}
          </div>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            <strong className="text-[var(--text)]">{formatNumber(e.pct, lang)}%</strong> ·{' '}
            {t('meta.usos', { usos: e.usos, total: meta.equipos })} ·{' '}
            {t('meta.titulos', { n: e.titulos })}
          </p>
        </div>
      </header>

      {comparativa && <Comparativa e={e} {...comparativa} />}
      {serie.length > 1 && <Sparkline serie={serie} label={t('meta.evolucion')} />}

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {listas
          .filter(([, l]) => l.length > 0)
          .map(([titulo, lista]) => (
            <UsageList key={titulo} titulo={titulo} lista={lista} total={e.usos} />
          ))}
      </div>
      {sinSets && <p className="mt-4 text-xs text-[var(--text-faint)]">{t('meta.sinSets')}</p>}

      {e.companeros.length > 0 && (
        <section className="mt-5">
          <h3 className="label mb-2">{t('meta.companeros')}</h3>
          <ul className="flex flex-wrap gap-2">
            {e.companeros.slice(0, 8).map((c) => {
              const name = names.get(c.n) ?? dex?.species[c.n]?.n ?? c.n;
              return (
                <li key={c.n}>
                  <Link
                    to={`/buscar?reg=${reg}&pk=${e.id},${c.n}`}
                    title={`${name}: ${Math.round((c.c / e.usos) * 100)}%`}
                    className="flex flex-col items-center rounded-xl border border-[var(--border)] px-1.5 pb-1 transition hover:border-[var(--border-strong)]"
                  >
                    <Sprite especie={name} size={44} animated={false} />
                    <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                      {Math.round((c.c / e.usos) * 100)}%
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <Link
        to={`/buscar?reg=${reg}&pk=${e.id}`}
        className="btn btn-primary mt-6 w-full justify-center"
      >
        <IconSearch size={16} /> {t('meta.verEquipos')}
      </Link>
    </article>
  );
}

function UsageList({
  titulo,
  lista,
  total,
}: {
  titulo: string;
  lista: { n: string; c: number }[];
  total: number;
}) {
  return (
    <section>
      <h3 className="label mb-2">{titulo}</h3>
      <ul className="space-y-1.5">
        {lista.slice(0, 6).map((x) => {
          const pct = Math.round((x.c / total) * 100);
          return (
            <li key={x.n} className="text-sm" title={`${x.n}: ${x.c} / ${total}`}>
              <div className="flex justify-between gap-2">
                <span className="truncate">{x.n}</span>
                <span className="tabular-nums text-[var(--text-muted)]">{pct}%</span>
              </div>
              <div className="mt-0.5 h-1 rounded-full bg-[var(--surface-sunken)]" aria-hidden>
                <div
                  className="h-full rounded-r-[4px] bg-[var(--bar)]"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Uso en la regulación anterior frente a la actual. Las estadísticas guardan solo las 60 especies más
 * usadas: si no aparece en la anterior, se dice eso en lugar de inventar un 0 %.
 */
function Comparativa({
  e,
  corto,
  actual,
  meta,
}: {
  e: EspecieStats;
  corto: string;
  actual: string;
  meta: MetaStats;
}) {
  const { t, lang } = useI18n();
  const antes = meta.especies.find((x) => x.id === e.id)?.pct ?? null;
  const delta = antes === null ? null : Math.round((e.pct - antes) * 10) / 10;
  return (
    <dl className="mt-5 grid grid-cols-[1fr_auto_1fr_auto] items-center gap-x-3 rounded-xl border border-[var(--border)] px-4 py-3 text-sm">
      <div>
        <dt className="label !mb-0">{corto}</dt>
        <dd className="num font-display text-lg font-semibold">
          {antes === null ? '—' : `${formatNumber(antes, lang)}%`}
        </dd>
      </div>
      <span aria-hidden className="text-[var(--text-faint)]">
        →
      </span>
      <div>
        <dt className="label !mb-0">{actual}</dt>
        <dd className="num font-display text-lg font-semibold">{formatNumber(e.pct, lang)}%</dd>
      </div>
      <dd className="text-right text-[var(--text-muted)]">
        {delta === null ? t('meta.fueraTop', { reg: corto }) : <Delta valor={delta} />}
      </dd>
    </dl>
  );
}

/** Variación en puntos porcentuales con flecha; el signo va también en el texto (no solo en el color). */
function Delta({ valor }: { valor: number }) {
  const { t, lang } = useI18n();
  const flecha = valor > 0 ? '▲' : valor < 0 ? '▼' : '=';
  const texto = `${valor > 0 ? '+' : ''}${formatNumber(valor, lang)} ${t('meta.pts')}`;
  return (
    <span
      className="num whitespace-nowrap font-semibold text-[var(--text)]"
      title={t('meta.deltaAyuda')}
    >
      <span aria-hidden className={valor > 0 ? 'text-[var(--accent)]' : 'text-[var(--text-faint)]'}>
        {flecha}
      </span>{' '}
      {texto}
    </span>
  );
}

/** Uso mensual: línea fina de 2 px, un solo tono, con tooltip por punto (zona de hover ampliada). */
function Sparkline({
  serie,
  label,
}: {
  serie: { mes: string; pct: number; equipos: number }[];
  label: string;
}) {
  const { t, lang } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const delta = seriesDelta(serie);
  const W = 320;
  const H = 64;
  const P = 6;
  const max = Math.max(10, ...serie.map((s) => s.pct));
  const x = (i: number) => P + (i * (W - 2 * P)) / (serie.length - 1);
  const y = (v: number) => H - P - (v / max) * (H - 2 * P);
  const points = serie.map((s, i) => `${x(i)},${y(s.pct)}`).join(' ');
  const h = hover !== null ? serie[hover]! : null;
  const mes = (m: string) => formatDate(`${m}-15`, lang, { month: 'short', year: '2-digit' });
  return (
    <figure className="mt-5">
      <figcaption className="label mb-1 flex justify-between">
        <span>{label}</span>
        <span className="normal-case tracking-normal text-[var(--text-muted)]">
          {h ? (
            `${mes(h.mes)} · ${formatNumber(h.pct, lang)}% · ${t('meta.equiposMes', { n: h.equipos })}`
          ) : delta !== null ? (
            <>
              <Delta valor={delta} /> {t('meta.desde', { mes: mes(serie[0]!.mes) })}
            </>
          ) : (
            ''
          )}
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-16 w-full overflow-visible"
        role="img"
        aria-label={serie.map((s) => `${mes(s.mes)}: ${Math.round(s.pct)}%`).join(', ')}
        onMouseLeave={() => setHover(null)}
      >
        <line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke="var(--border)" strokeWidth={1} />
        <polyline
          points={points}
          fill="none"
          stroke="var(--bar)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {serie.map((s, i) => (
          <g key={s.mes}>
            {hover === i && (
              <line
                x1={x(i)}
                x2={x(i)}
                y1={P}
                y2={H - P}
                stroke="var(--border-strong)"
                strokeDasharray="2 3"
              />
            )}
            <circle
              cx={x(i)}
              cy={y(s.pct)}
              r={hover === i || i === serie.length - 1 ? 4 : 0}
              fill="var(--bar)"
              stroke="var(--surface-strong)"
              strokeWidth={2}
            />
            <rect
              x={x(i) - (W - 2 * P) / (serie.length - 1) / 2}
              y={0}
              width={(W - 2 * P) / (serie.length - 1)}
              height={H}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
          </g>
        ))}
      </svg>
      <div className="flex justify-between text-[10px] text-[var(--text-faint)]">
        <span>{mes(serie[0]!.mes)}</span>
        <span>{mes(serie[serie.length - 1]!.mes)}</span>
      </div>
    </figure>
  );
}
