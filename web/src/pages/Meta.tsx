import { toId } from '@pokehall/shared';
import type { Equipo, EspecieStats, Manifest, MetaStats } from '@pokehall/shared';
import { frequentCores } from '../lib/cores';
import { Strategy } from '../components/Strategy';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { Crown, IconSearch } from '../components/Icons';
import { SamplePicker, SampleRanking, useSamples, UsageSources } from '../components/MetaSamples';
import { Sprite } from '../components/Sprite';
import { EmptyState, ErrorState, Loading, NotFound, PageTitle } from '../components/States';
import { TypeBadge } from '../components/TypeBadge';
import { useI18n } from '../i18n';
import {
  formatShare,
  niceMax,
  pointsDelta,
  previousRegulation,
  seriesDelta,
  MUESTRA_PEQUENA,
  pointsPerTeam,
  trendSeries,
  usageIn,
  visibleSections,
  type PuntoSerie,
} from '../lib/meta-series';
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
  const [query, setQuery] = useState('');
  const { t, lang } = useI18n();
  const manifest = useData<Manifest>('manifest.json');
  const reg = regParam ?? defaultReg(manifest.data);
  const { data, error, loading } = useData<MetaStats>(reg ? `meta/${reg}.json` : null);
  const samples = useSamples(reg);
  const [sel, setSel] = useState<string | null>(null);

  // Al cambiar de regulación se selecciona el Pokémon pedido en ?pk= o, si no, el más usado.
  useEffect(() => {
    setSel((data?.especies.find((e) => e.id === pk) ?? data?.especies[0])?.id ?? null);
  }, [data, pk]);

  const grupos = useMemo(() => groupRegs(manifest.data, () => true), [manifest.data]);
  const selected = data?.especies.find((e) => e.id === sel) ?? null;
  const maxPct = data?.especies[0]?.pct ?? 100;
  // Los ids de compañeros y núcleos conservan la forma: se traducen con el propio ranking.
  const names = useMemo(() => new Map(data?.especies.map((e) => [e.id, e.especie])), [data]);
  // Regulación anterior del mismo juego, para comparar el uso de cada Pokémon (M-C → M-D).
  const anterior = useMemo(
    () => (reg && manifest.data ? previousRegulation(manifest.data.regulaciones, reg) : null),
    [manifest.data, reg],
  );
  const previous = useData<MetaStats>(anterior ? 'meta/' + anterior.id + '.json' : null);
  const metaAnterior = previous.data;
  const actual = manifest.data?.regulaciones.find((r) => r.id === reg);
  const juegoActual = manifest.data?.juegos.find((j) => j.id === actual?.juego);
  const comparacion = {
    anterior:
      anterior && !previous.error
        ? {
            corto: anterior.corto,
            meta: metaAnterior?.regulacion === anterior.id ? metaAnterior : null,
          }
        : null,
    actual: actual?.corto ?? '',
    juego: juegoActual ? juegoName(juegoActual, lang) : '',
  };

  return (
    <div>
      <PageTitle title={t('meta.titulo')} subtitle={t('meta.sub')} />
      <nav
        className="mx-auto mb-5 flex max-w-4xl flex-wrap items-center justify-center gap-3"
        aria-label={t('buscar.regulacion')}
      >
        <select
          className="input !w-auto max-w-full"
          value={actual?.juego ?? ''}
          aria-label={t('buscar.juego')}
          onChange={(event) => {
            const r = grupos.find((g) => g.juego.id === event.target.value)?.regs[0];
            if (r)
              navigate(
                '/meta/' +
                  r.id +
                  (samples.selected === 'top' ? '' : '?muestra=' + samples.selected),
              );
          }}
        >
          {grupos.map(({ juego }) => (
            <option key={juego.id} value={juego.id}>
              {juegoName(juego, lang)}
            </option>
          ))}
        </select>
        <div className="flex flex-wrap justify-center gap-1.5">
          {grupos
            .find((g) => g.juego.id === actual?.juego)
            ?.regs.map((r) => {
              const sameSample = samples.selected !== 'top';
              return (
                <button
                  key={r.id}
                  type="button"
                  className="chip cursor-pointer"
                  aria-pressed={r.id === reg}
                  onClick={() =>
                    navigate('/meta/' + r.id + (sameSample ? '?muestra=' + samples.selected : ''))
                  }
                  title={regName(r, lang)}
                >
                  {r.corto}
                </button>
              );
            })}
        </div>
      </nav>

      <SamplePicker sources={samples} />
      {manifest.loading || loading || (data && data.regulacion !== reg) ? (
        <Loading />
      ) : error?.name === 'NotFoundError' ? (
        <NotFound message={t('meta.sinDatos')} />
      ) : error ? (
        <ErrorState error={error} />
      ) : data && samples.selected !== 'top' ? (
        <SampleRanking key={reg + samples.selected} sources={samples} meta={data} />
      ) : !data || data.especies.length === 0 ? (
        <EmptyState title={t('meta.sinDatos')} />
      ) : (
        <>
          <p className="mb-6 text-center text-sm text-[var(--text-muted)]">
            {t('meta.nEquipos', { n: formatNumber(data.equipos, lang) })} ·{' '}
            {t('meta.nTorneos', { n: formatNumber(data.torneos, lang) })}
            <span className="block mt-1">
              {lang === 'es'
                ? 'Victorias por combate: sin datos. Los títulos cuentan torneos ganados.'
                : 'Match win rate unavailable. Titles count tournament wins.'}
            </span>
          </p>
          {data.equipos < MUESTRA_PEQUENA && (
            <p
              role="note"
              className="mx-auto -mt-3 mb-6 max-w-xl rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-center text-sm text-[var(--text-muted)]"
            >
              <strong className="text-[var(--text)]">{t('meta.muestraPequena')}</strong>{' '}
              {t('meta.muestraPequenaDetalle', {
                n: data.equipos,
                pts: formatNumber(pointsPerTeam(data.equipos), lang),
              })}
            </p>
          )}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            {/* Ranking de uso: una sola serie (magnitud) en un único tono dorado. */}
            <section aria-labelledby="ranking" className="panel rounded-2xl p-3 sm:p-4">
              <h2 id="ranking" className="mb-2 px-2 font-display text-lg text-[var(--accent)]">
                {t('meta.ranking')}
              </h2>
              <input
                type="search"
                className="input mb-2"
                aria-label={lang === 'es' ? 'Buscar una forma' : 'Search for a form'}
                placeholder={lang === 'es' ? 'Buscar entre todas las formas…' : 'Search all forms…'}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              {query && !data.especies.some((e) => e.id.includes(toId(query))) && (
                <p className="p-3 text-sm">{t('meta.sinDatos')}</p>
              )}
              <ol className="space-y-0.5 max-h-[65vh] overflow-y-auto">
                {data.especies
                  .filter((e) => e.id.includes(toId(query)))
                  .slice(0, query ? undefined : TOP)
                  .map((e, i) => (
                    <li key={e.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setSel(e.id);
                          navigate('/meta/' + reg + '?pk=' + e.id, { replace: true });
                          if (window.innerWidth < 1024)
                            document
                              .getElementById('detalle-meta')
                              ?.scrollIntoView({ block: 'start' });
                        }}
                        aria-pressed={e.id === sel}
                        title={`${e.especie}: ${t('meta.usos', { usos: e.usos, total: data.equipos })} · ${t('meta.titulos', { n: e.titulos })}`}
                        className="group flex w-full items-center gap-2 rounded-xl px-2 py-1 text-left transition hover:bg-[var(--hover)] aria-pressed:bg-[var(--tint)]"
                      >
                        <span className="w-6 shrink-0 text-right text-xs tabular-nums text-[var(--text-faint)]">
                          {query ? data.especies.indexOf(e) + 1 : i + 1}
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
                            transition={{
                              duration: 0.8,
                              delay: Math.min(i, 15) * 0.03,
                              ease: EASE,
                            }}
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

            <div id="detalle-meta" className="scroll-mt-24 lg:sticky lg:top-24 lg:self-start">
              <AnimatePresence mode="wait">
                {selected && (
                  <motion.div
                    key={reg + '-' + selected.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.3 }}
                  >
                    <SpeciesDetail
                      e={selected}
                      meta={data}
                      game={actual?.juego}
                      reg={reg!}
                      names={names}
                      comparacion={comparacion}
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
              <CoreList key={data.regulacion} meta={data} names={names} />
            </section>
          )}
        </>
      )}
    </div>
  );
}

function CoreList({ meta, names }: { meta: MetaStats; names: Map<string, string> }) {
  const { lang } = useI18n();
  const [size, setSize] = useState<2 | 3 | 4>(2);
  const teams = useData<Equipo[]>(size === 2 ? null : `equipos/${meta.regulacion}.json`);
  const rows = useMemo(
    () =>
      size === 2
        ? meta.nucleos.slice(0, 12).map(({ a, b, usos, pct }) => ({ ids: [a, b], usos, pct }))
        : frequentCores(teams.data ?? [], size),
    [meta, size, teams.data],
  );
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        {([2, 3, 4] as const).map((n, i) => (
          <button
            key={n}
            className="chip cursor-pointer"
            aria-pressed={n === size}
            onClick={() => setSize(n)}
          >
            {
              (lang === 'es' ? ['Parejas', 'Tríos', 'Cuartetos'] : ['Pairs', 'Trios', 'Quartets'])[
                i
              ]
            }
          </button>
        ))}
      </div>
      {size !== 2 && teams.error ? (
        <ErrorState error={teams.error} />
      ) : size !== 2 && !teams.data ? (
        <Loading />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {rows.map((row) => (
            <Core key={row.ids.join()} {...row} reg={meta.regulacion} names={names} />
          ))}
        </ul>
      )}
    </>
  );
}

function Core({
  ids,
  pct,
  usos,
  reg,
  names,
}: {
  ids: string[];
  pct: number;
  usos: number;
  reg: string;
  names: Map<string, string>;
}) {
  const dex = useDex();
  const { lang } = useI18n();
  const labels = ids.map((id) => names.get(id) ?? dex?.species[id]?.n ?? id);
  return (
    <li>
      <Link
        to={`/buscar?vista=general&reg=${reg}&pk=${ids.join(',')}`}
        className="panel flex h-full flex-wrap items-center gap-3 rounded-2xl p-3 transition hover:border-[var(--border-strong)]"
      >
        <span className="flex -space-x-3">
          {labels.map((name, i) => (
            <Sprite key={ids[i]} especie={name} size={44} animated={false} />
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block break-words text-sm font-medium">{labels.join(' + ')}</span>
          <span className="text-xs text-[var(--text-muted)]">
            {formatNumber(pct, lang)}% · {usos}
          </span>
        </span>
      </Link>
    </li>
  );
}

interface Comparacion {
  /** Regulación anterior del mismo juego (null: es la primera del juego). */
  anterior: { corto: string; meta: MetaStats | null } | null;
  actual: string;
  juego: string;
}

/**
 * Ficha de un Pokémon. Tiene SIEMPRE la misma estructura, sea cual sea la especie: cabecera, tres cifras,
 * evolución del uso y sets. Lo que no se puede calcular se explica en su sitio en lugar de desaparecer,
 * y las secciones de sets se deciden por regulación (no por especie).
 */
function SpeciesDetail({
  game,
  e,
  meta,
  reg,
  names,
  comparacion,
}: {
  game: string | undefined;
  e: EspecieStats;
  meta: MetaStats;
  reg: string;
  names: Map<string, string>;
  comparacion: Comparacion;
}) {
  const { t, lang } = useI18n();
  const dex = useDex();
  const types = typesOf(dex, e.especie);
  const provisional = dex?.species[e.id]?.p === 1;
  const serie = useMemo(() => trendSeries(meta, e.id), [meta, e.id]);
  const secciones = visibleSections(meta);
  return (
    <article className="panel rounded-2xl p-5 sm:p-6" aria-label={e.especie}>
      <header className="flex items-center gap-4">
        {/* El disco va DETRÁS: el sprite también se posiciona para quedar por encima de él. */}
        <div className="relative isolate shrink-0">
          <div
            aria-hidden
            className="absolute inset-2 -z-10 rounded-full bg-[var(--surface-sunken)]"
          />
          <Sprite especie={e.especie} size={96} suelo={0.1} className="relative" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="ink truncate text-2xl font-bold">{e.especie}</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            {types.map((ty) => (
              <TypeBadge key={ty} type={ty} small />
            ))}
            {provisional && (
              <span className="chip !py-0.5 text-[11px]" title={t('meta.provisionalAyuda')}>
                {t('meta.provisional')}
              </span>
            )}
          </div>
        </div>
      </header>

      <Cifras e={e} meta={meta} comparacion={comparacion} />
      <UsageSources id={e.id} meta={meta} />
      <Link
        to={'/herramientas?pk=' + e.id + '&reg=' + (game === 'champions' ? reg : game)}
        className="btn btn-ghost mt-3 w-full justify-center"
      >
        {lang === 'es' ? 'Abrir en Herramientas' : 'Open in Tools'}
      </Link>
      {(game === 'sv' || game === 'champions') && (
        <Strategy key={`${reg}-${e.id}`} game={game} id={e.id} reg={reg} />
      )}

      <section className="mt-6" aria-labelledby={`tendencia-${e.id}`}>
        {serie.length >= 2 ? (
          <TrendChart id={`tendencia-${e.id}`} serie={serie} unidad={meta.tendencia.unidad} />
        ) : (
          <TrendEmpty pct={e.pct} id={`tendencia-${e.id}`} />
        )}
      </section>

      <div className="mt-6 -mb-5">
        {secciones.length > 0 ? (
          // Dos columnas que se rellenan solas: sin huecos aunque una sección tenga 1 fila y otra 6.
          <div className="gap-x-6 sm:columns-2">
            {secciones.map((k) => (
              <div key={k} className="break-inside-avoid pb-5">
                <UsageList titulo={t(`meta.${k}`)} lista={e[k]} muestras={e.muestras[k]} />
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-dashed border-[var(--border-strong)] px-4 py-3 text-sm text-[var(--text-muted)]">
            {t('meta.soloEspecies')}
          </p>
        )}
      </div>

      <section className="mt-6">
        <h3 className="label mb-2">{t('meta.companeros')}</h3>
        <ul className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {e.companeros.slice(0, 8).map((c) => {
            const name = names.get(c.n) ?? dex?.species[c.n]?.n ?? c.n;
            const pct = formatShare(c.c, e.usos);
            return (
              <li key={c.n}>
                <Link
                  to={`/buscar?vista=general&reg=${reg}&pk=${e.id},${c.n}`}
                  title={t('meta.companeroAyuda', { especie: name, pct, base: e.especie })}
                  className="flex flex-col items-center rounded-xl border border-[var(--border)] px-1 pb-1 transition hover:border-[var(--border-strong)] hover:bg-[var(--hover)]"
                >
                  <Sprite especie={name} size={44} animated={false} />
                  <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{pct}%</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <Link
        to={`/buscar?vista=general&reg=${reg}&pk=${e.id}`}
        className="btn btn-primary mt-6 w-full justify-center"
      >
        <IconSearch size={16} /> {t('meta.verEquipos')}
      </Link>
      <p className="mt-3 text-center text-[11px] text-[var(--text-faint)]">
        {t('meta.base')} {t('meta.nEquipos', { n: formatNumber(meta.equipos, lang) })} ·{' '}
        {t('meta.nTorneos', { n: formatNumber(meta.torneos, lang) })}
      </p>
    </article>
  );
}

/** Tres cifras fijas: uso, títulos y variación frente a la regulación anterior. */
function Cifras({
  e,
  meta,
  comparacion,
}: {
  e: EspecieStats;
  meta: MetaStats;
  comparacion: Comparacion;
}) {
  const { t, lang } = useI18n();
  const { anterior, actual, juego } = comparacion;
  const antes = anterior?.meta ? usageIn(anterior.meta, e.id) : null;
  return (
    <dl className="mt-5 grid grid-cols-3 gap-2">
      <Cifra
        etiqueta={t('meta.uso')}
        sub={t('meta.usos', {
          usos: formatNumber(e.usos, lang),
          total: formatNumber(meta.equipos, lang),
        })}
      >
        {formatNumber(e.pct, lang)}
        <span className="text-sm">%</span>
      </Cifra>
      <Cifra
        etiqueta={t('meta.titulosEtiqueta')}
        sub={t('meta.deCampeonatos', { n: formatNumber(meta.campeones, lang) })}
      >
        {formatNumber(e.titulos, lang)}
      </Cifra>
      {!anterior ? (
        <Cifra etiqueta={t('meta.variacion')} sub={t('meta.primeraDe', { juego })}>
          <span className="text-[var(--text-faint)]">—</span>
        </Cifra>
      ) : antes === null ? (
        <Cifra etiqueta={t('meta.frente', { reg: anterior.corto })} sub={'\u00a0'}>
          <span className="skeleton inline-block h-6 w-16 rounded" />
        </Cifra>
      ) : (
        <Cifra
          etiqueta={t('meta.frente', { reg: anterior.corto })}
          sub={`${anterior.corto} ${formatNumber(antes, lang)}% → ${actual} ${formatNumber(e.pct, lang)}%`}
        >
          <Delta valor={pointsDelta(antes, e.pct)} />
        </Cifra>
      )}
    </dl>
  );
}

function Cifra({
  etiqueta,
  sub,
  children,
}: {
  etiqueta: string;
  sub: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface-sunken)]/40 px-2 sm:px-3 py-2.5">
      <dt className="label !mb-0 !tracking-normal text-balance">{etiqueta}</dt>
      <dd className="num mt-1 font-display text-base sm:text-xl font-semibold leading-tight text-[var(--text-strong)]">
        {children}
      </dd>
      <dd className="mt-0.5 text-[11px] leading-snug text-[var(--text-muted)]" title={sub}>
        {sub}
      </dd>
    </div>
  );
}

/** Variación en puntos porcentuales; el signo va en el texto y en la flecha, no solo en el color. */
function Delta({ valor }: { valor: number }) {
  const { t, lang } = useI18n();
  const flecha = valor > 0 ? '▲' : valor < 0 ? '▼' : '=';
  return (
    <span className="whitespace-nowrap" title={t('meta.deltaAyuda')}>
      <span
        aria-hidden
        className={`text-[0.7em] ${valor > 0 ? 'text-[var(--accent)]' : 'text-[var(--text-faint)]'}`}
      >
        {flecha}
      </span>{' '}
      {valor > 0 ? '+' : ''}
      {formatNumber(valor, lang)}
      <span className="text-sm font-medium text-[var(--text-muted)]"> {t('meta.pts')}</span>
    </span>
  );
}

const ALTO_GRAFICO = 'h-36';

function useEtiquetas(unidad: 'mes' | 'semana') {
  const { t, lang } = useI18n();
  return {
    corta: (p: PuntoSerie) =>
      unidad === 'mes'
        ? formatDate(p.desde, lang, { month: 'short', year: '2-digit' })
        : formatDate(p.desde, lang, { day: 'numeric', month: 'short' }),
    larga: (p: PuntoSerie) =>
      unidad === 'mes'
        ? formatDate(p.desde, lang, { month: 'long', year: 'numeric' })
        : t('meta.semanaDel', {
            fecha: formatDate(p.desde, lang, { day: 'numeric', month: 'short' }),
          }),
  };
}

/**
 * Evolución del uso: una serie, línea de 2 px, eje desde 0 con valores redondos, rejilla discreta, punto
 * por periodo y lectura al pasar el ratón (o tocar). La tabla equivalente queda para lectores de pantalla.
 */
function TrendChart({
  id,
  serie,
  unidad,
}: {
  id: string;
  serie: PuntoSerie[];
  unidad: 'mes' | 'semana';
}) {
  const { t, lang } = useI18n();
  const [hover, setHover] = useState<number | null>(null);
  const etiquetas = useEtiquetas(unidad);
  const tope = niceMax(serie.map((s) => s.pct));
  const n = serie.length;
  const x = (i: number) => (n === 1 ? 50 : (i / (n - 1)) * 100);
  const y = (v: number) => 100 - (v / tope) * 100;
  const delta = seriesDelta(serie);
  const activo = hover !== null ? (serie[hover] ?? null) : null;
  const mostrarEtiqueta = (i: number) =>
    n <= 6 || i === 0 || i === n - 1 || i === Math.floor((n - 1) / 2);
  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 id={id} className="label !mb-0">
          {t('meta.tendencia')}{' '}
          <span className="normal-case tracking-normal text-[var(--text-faint)]">
            · {t(unidad === 'mes' ? 'meta.porMes' : 'meta.porSemana')}
          </span>
        </h3>
        <span className="min-h-[1.25rem] text-xs text-[var(--text-muted)]" aria-live="polite">
          {activo ? (
            <>
              <strong className="text-[var(--text)]">{etiquetas.larga(activo)}</strong> ·{' '}
              {formatNumber(activo.pct, lang)}% ·{' '}
              {t('meta.equiposPeriodo', { n: formatNumber(activo.equipos, lang) })}
            </>
          ) : delta !== null ? (
            <>
              <Delta valor={delta} /> {t('meta.desde', { periodo: etiquetas.corta(serie[0]!) })}
            </>
          ) : null}
        </span>
      </figcaption>

      <div className={`relative mt-3 ${ALTO_GRAFICO}`} aria-hidden>
        <div className="absolute inset-y-2 left-10 right-3">
          {[tope, tope / 2, 0].map((v) => (
            <div
              key={v}
              className={`absolute inset-x-0 border-t ${v === 0 ? 'border-[var(--border-strong)]' : 'border-dashed border-[var(--border)]'}`}
              style={{ top: `${y(v)}%` }}
            >
              <span className="absolute right-full mr-2 -translate-y-1/2 text-[10px] tabular-nums text-[var(--text-faint)]">
                {formatNumber(v, lang)}%
              </span>
            </div>
          ))}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
          >
            {serie
              .slice(1)
              .map((s, i) =>
                Date.parse(s.desde) - Date.parse(serie[i]!.hasta) === 86400000 ? (
                  <line
                    key={s.desde}
                    x1={x(i)}
                    x2={x(i + 1)}
                    y1={y(serie[i]!.pct)}
                    y2={y(s.pct)}
                    stroke="var(--bar)"
                    strokeWidth={2}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                ) : null,
              )}
          </svg>
          {activo && hover !== null && (
            <div
              className="absolute inset-y-0 border-l border-dashed border-[var(--border-strong)]"
              style={{ left: `${x(hover)}%` }}
            />
          )}
          {serie.map((s, i) => (
            <span
              key={s.desde}
              className="absolute rounded-full bg-[var(--bar)] ring-2 ring-[var(--surface)] transition-[width,height]"
              style={{
                left: `${x(i)}%`,
                top: `${y(s.pct)}%`,
                width: hover === i ? 12 : 8,
                height: hover === i ? 12 : 8,
                transform: 'translate(-50%, -50%)',
              }}
            />
          ))}
          {/* Zonas de lectura más anchas que los puntos (ratón y táctil). */}
          {serie.map((s, i) => (
            <span
              key={`zona-${s.desde}`}
              className="absolute inset-y-0 cursor-crosshair"
              style={{
                left: (i === 0 ? 0 : (x(i - 1) + x(i)) / 2) + '%',
                right: (i === n - 1 ? 0 : 100 - (x(i) + x(i + 1)) / 2) + '%',
              }}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onClick={() => setHover((h) => (h === i ? null : i))}
            />
          ))}
        </div>
      </div>
      <div
        className="relative ml-10 mr-3 mt-1 h-4 text-[10px] text-[var(--text-faint)]"
        aria-hidden
      >
        {serie.map((s, i) =>
          mostrarEtiqueta(i) ? (
            <span
              key={s.desde}
              className="absolute whitespace-nowrap"
              style={{
                left: `${x(i)}%`,
                transform:
                  i === 0 ? 'none' : i === n - 1 ? 'translateX(-100%)' : 'translateX(-50%)',
              }}
            >
              {etiquetas.corta(s)}
            </span>
          ) : null,
        )}
      </div>
      <table className="sr-only">
        <caption>{t('meta.tendencia')}</caption>
        <thead>
          <tr>
            <th scope="col">{t(unidad === 'mes' ? 'meta.periodoMes' : 'meta.periodoSemana')}</th>
            <th scope="col">{t('meta.uso')}</th>
            <th scope="col">{t('meta.equiposColumna')}</th>
          </tr>
        </thead>
        <tbody>
          {serie.map((s) => (
            <tr key={s.desde}>
              <td>{etiquetas.larga(s)}</td>
              <td>{formatNumber(s.pct, lang)}%</td>
              <td>{s.equipos}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Mismo hueco que el gráfico, con la explicación de por qué aún no hay evolución. */
function TrendEmpty({ id, pct }: { id: string; pct: number }) {
  const { t } = useI18n();
  return (
    <figure>
      <figcaption className="flex min-h-[1.25rem] items-baseline">
        <h3 id={id} className="label !mb-0">
          {t('meta.tendencia')}
        </h3>
      </figcaption>
      <div
        className={`mt-3 grid ${ALTO_GRAFICO} place-items-center rounded-xl border border-dashed border-[var(--border-strong)] px-6 text-center text-sm text-[var(--text-muted)]`}
      >
        <div className="w-full max-w-sm">
          <strong className="text-[var(--text)]">
            {t('meta.uso')} · {pct}%
          </strong>
          <div className="my-3 h-2 rounded bg-[var(--surface-sunken)]">
            <div className="h-2 rounded bg-[var(--bar)]" style={{ width: pct + '%' }} />
          </div>
          <p className="text-balance">{t('meta.sinTendencia')}</p>
        </div>
      </div>
      <div className="mt-1 h-4" />
    </figure>
  );
}

/** Lista de uso de un dato del set; el porcentaje es sobre los sets que publican ese dato. */
function UsageList({
  titulo,
  lista,
  muestras,
}: {
  titulo: string;
  lista: { n: string; c: number }[];
  muestras: number;
}) {
  const { t, lang } = useI18n();
  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h3 className="label !mb-0">{titulo}</h3>
        {muestras > 0 && (
          <span className="text-[11px] text-[var(--text-faint)]" title={t('meta.muestrasAyuda')}>
            {t('meta.deSets', { n: formatNumber(muestras, lang) })}
          </span>
        )}
      </div>
      {muestras === 0 ? (
        <p className="text-sm text-[var(--text-faint)]">{t('meta.sinDatoEspecie')}</p>
      ) : (
        <ul className="space-y-1.5">
          {lista.slice(0, 6).map((x) => {
            const pct = formatShare(x.c, muestras);
            return (
              <li key={x.n} className="text-sm" title={`${x.n}: ${x.c} / ${muestras}`}>
                <div className="flex justify-between gap-2">
                  <span className="truncate">{x.n}</span>
                  <span className="tabular-nums text-[var(--text-muted)]">{pct}%</span>
                </div>
                <div className="mt-0.5 h-1 rounded-full bg-[var(--surface-sunken)]" aria-hidden>
                  <div
                    className="h-full rounded-r-[4px] bg-[var(--bar)]"
                    style={{ width: `${Math.max(1, (x.c / muestras) * 100)}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
