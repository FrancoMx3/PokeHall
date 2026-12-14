import type { EquipoRef, Manifest, MetaStats, Recientes } from '@pokehall/shared';
import { motion } from 'framer-motion';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { IconChevron } from '../components/Icons';
import { BallOutline } from '../components/Logo';
import { Medal } from '../components/Medal';
import { OmniSearch } from '../components/OmniSearch';
import { RegChip } from '../components/RegChip';
import { Sprite } from '../components/Sprite';
import { TeamCard, TeamCardSkeleton, fromRef, teamPath, useTypeStrip } from '../components/TeamCard';
import { TournamentRow } from '../components/TournamentRow';
import { TypeBadge } from '../components/TypeBadge';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { typeColor, typesOf, useDex } from '../lib/dex';
import { flag, formatDate, formatNumber } from '../lib/format';
import { EASE } from '../lib/motion';
import { groupRegs, juegoName, regName } from '../lib/regs';

/** Fila del índice ligero de jugadores (bot/jugadores.json): [id, nombre, perfil, títulos, top5, país]. */
type IndiceJugador = [string, string, 0 | 1, number, number, string | null];

/*
 * Nota: las secciones NO usan animaciones "al entrar en pantalla" (whileInView): dejaban huecos en
 * blanco si el navegador no disparaba el observador (capturas, impresión, pestañas en segundo plano).
 */
export function HomePage() {
  const { t } = useI18n();
  const manifest = useData<Manifest>('manifest.json').data;
  const recientes = useData<Recientes>('recientes.json').data;
  const [destacado, ...resto] = recientes?.campeones ?? [];
  const actual = manifest?.regulaciones.find((r) => r.actual && r.equipos > 0) ?? manifest?.regulaciones.find((r) => r.equipos > 0);

  return (
    <div className="space-y-20 sm:space-y-24">
      <Hero manifest={manifest} destacado={destacado ?? null} />

      {actual && <MetaActual reg={actual.id} corto={actual.corto} />}

      <section aria-labelledby="campeones">
        <SectionHeader id="campeones" title={t('home.campeones')} subtitle={t('home.campeones.sub')} to="/buscar?puesto=1" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {recientes
            ? resto.slice(0, 9).map((c, i) => <TeamCard key={c.id} data={fromRef(c)} index={i} />)
            : Array.from({ length: 6 }, (_, i) => <TeamCardSkeleton key={i} />)}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-16 lg:grid-cols-[1fr_1.35fr] lg:gap-10">
        <TopJugadores />
        {recientes && (
          <section aria-labelledby="torneos-recientes">
            <SectionHeader id="torneos-recientes" title={t('home.torneos')} to="/torneos" />
            <ul className="panel divide-y divide-[var(--border)] overflow-hidden rounded-2xl">
              {recientes.torneos.slice(0, 7).map((tr) => (
                <li key={tr.id}>
                  <TournamentRow
                    id={tr.id}
                    fecha={tr.fecha}
                    nombre={tr.nombre}
                    reg={tr.regulacion}
                    campeon={tr.campeon?.jugador_nombre}
                    especies={tr.campeon?.especies}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {manifest && <PorJuego manifest={manifest} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Hero({ manifest, destacado }: { manifest: Manifest | null; destacado: EquipoRef | null }) {
  const { t, lang } = useI18n();
  const stats = manifest
    ? [
        { n: manifest.totales.equipos, l: t('home.stats.equipos') },
        { n: manifest.totales.torneos, l: t('home.stats.torneos') },
        { n: manifest.totales.jugadores, l: t('home.stats.jugadores') },
        { n: manifest.totales.especies, l: t('home.stats.especies') },
      ]
    : [];
  return (
    <section className="relative isolate grid grid-cols-1 items-center gap-12 pt-2 lg:grid-cols-[1.05fr_0.95fr] lg:pt-8" aria-labelledby="titulo-portada">
      {/* Silueta de Poké Ball en línea fina, detrás de todo el contenido */}
      <BallOutline size={760} className="pointer-events-none absolute -left-[22rem] -top-72 -z-10 hidden text-[var(--border)] opacity-60 md:block" />
      <div>
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: EASE }}
          className="eyebrow text-[var(--accent)]"
        >
          {t('home.eyebrow')}
        </motion.p>
        <motion.h1
          id="titulo-portada"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.05, ease: EASE }}
          className="mt-4 text-[2.6rem] leading-[1.04] font-semibold tracking-[-0.03em] text-balance sm:text-6xl xl:text-[4.2rem]"
        >
          {t('home.titulo.a')}
          <span className="block font-light italic text-[var(--accent)]">{t('home.titulo.b')}</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="mt-6 max-w-xl text-base leading-relaxed text-[var(--text-muted)] sm:text-[1.05rem]"
        >
          {manifest
            ? t('home.descripcion', { equipos: formatNumber(manifest.totales.equipos, lang), torneos: formatNumber(manifest.totales.torneos, lang) })
            : ' '}
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.3, ease: EASE }}
          className="mt-8 max-w-xl"
        >
          <OmniSearch />
          <p className="mt-3 pl-5 text-xs text-[var(--text-faint)]">{t('home.buscar.ayuda')}</p>
        </motion.div>
        {stats.length > 0 && (
          <dl className="mt-10 grid max-w-xl grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.l} className="border-l-2 border-[var(--border)] pl-3.5">
                <dt className="sr-only">{s.l}</dt>
                <dd className="num font-display text-[1.9rem] font-semibold leading-none text-[var(--text-strong)]">{formatNumber(s.n, lang)}</dd>
                <dd className="mt-1.5 text-xs text-[var(--text-muted)]">{s.l}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {destacado ? <Party c={destacado} /> : <div className="skeleton hidden h-[440px] lg:block" />}
    </section>
  );
}

/**
 * El último equipo campeón como la pantalla de equipo de los juegos: seis casillas con el sprite
 * sobre su plataforma, el nombre y los tipos.
 */
function Party({ c }: { c: EquipoRef }) {
  const { t, lang } = useI18n();
  const dex = useDex();
  const strip = useTypeStrip(c.e);
  return (
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.15, ease: EASE }}>
      <Link to={teamPath(c.r, c.id)} className="panel lift group relative block overflow-hidden rounded-[28px] p-5 sm:p-6">
        <span aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: strip }} />
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow text-[var(--text-faint)]">{t('home.destacado')}</p>
          <RegChip id={c.r} />
        </div>
        <div className="mt-4 flex items-center gap-3.5">
          <Medal puesto={1} size={44} />
          <div className="min-w-0">
            <p className="truncate font-display text-[1.75rem] font-semibold leading-tight text-[var(--text-strong)]">{c.j}</p>
            <p className="truncate text-sm text-[var(--text-muted)]">
              {c.tn} · <time dateTime={c.f}>{formatDate(c.f, lang, { dateStyle: 'long' })}</time>
            </p>
          </div>
        </div>
        <ol className="mt-5 grid grid-cols-2 gap-2.5">
          {c.e.map((e, i) => {
            const tipos = typesOf(dex, e);
            return (
              <motion.li
                key={`${e}-${i}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.35 + i * 0.06, ease: EASE }}
                className="relative flex items-center gap-2.5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-sunken)] py-1.5 pl-2 pr-3"
              >
                {/* Acento del tipo principal a la izquierda de cada casilla */}
                <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: typeColor(tipos[0]) }} />
                <span className="hop plate h-14 w-14 shrink-0" style={{ '--i': i } as CSSProperties}>
                  <span className="relative">
                    <Sprite especie={e} size={56} />
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-[var(--text-strong)]">{e}</span>
                  <span className="mt-1 flex gap-1">
                    {tipos.map((ty) => (
                      <TypeBadge key={ty} type={ty} small />
                    ))}
                  </span>
                </span>
              </motion.li>
            );
          })}
        </ol>
        <p className="mt-5 flex items-center justify-end gap-1 text-sm font-medium text-[var(--accent)]">
          {t('home.verEquipo')} <IconChevron size={14} className="nudge" />
        </p>
      </Link>
    </motion.div>
  );
}

/** Los Pokémon más usados en la regulación actual, como fichas de Pokédex. */
function MetaActual({ reg, corto }: { reg: string; corto: string }) {
  const { t, lang } = useI18n();
  const dex = useDex();
  const meta = useData<MetaStats>(`meta/${reg}.json`).data;
  const top = meta?.especies.slice(0, 8) ?? [];
  return (
    <section aria-labelledby="meta-actual">
      <SectionHeader id="meta-actual" title={t('home.meta', { reg: corto })} subtitle={t('home.meta.sub')} to={`/meta/${reg}`} toLabel={t('home.meta.ver')} />
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {meta
          ? top.map((e, i) => {
              const tipos = typesOf(dex, e.especie);
              return (
                <li key={e.id}>
                  <Link
                    to={`/meta/${reg}?pk=${e.id}`}
                    className="panel lift group relative block overflow-hidden rounded-2xl p-4"
                    title={t('meta.usos', { usos: e.usos, total: meta.equipos })}
                  >
                    <span aria-hidden className="absolute inset-x-0 top-0 h-[3px]" style={{ background: typeColor(tipos[0]) }} />
                    <div className="flex items-start justify-between">
                      <span className="dex-no text-xs font-semibold">#{String(i + 1).padStart(2, '0')}</span>
                      <span className="num font-display text-xl font-semibold leading-none text-[var(--text-strong)]">
                        {formatNumber(e.pct, lang)}
                        <span className="text-sm text-[var(--text-muted)]">%</span>
                      </span>
                    </div>
                    <div className="hop plate mx-auto mt-1 h-[86px] w-[96px]" style={{ '--i': i } as CSSProperties}>
                      <span className="relative">
                        <Sprite especie={e.especie} size={84} />
                      </span>
                    </div>
                    <p className="mt-1 truncate text-center font-semibold text-[var(--text-strong)]">{e.especie}</p>
                    <div className="mt-1.5 flex justify-center gap-1">
                      {tipos.map((ty) => (
                        <TypeBadge key={ty} type={ty} small />
                      ))}
                    </div>
                    <div className="mt-3 h-1 overflow-hidden rounded-full bg-[var(--surface-sunken)]" aria-hidden>
                      <div className="h-full rounded-full bg-[var(--bar)]" style={{ width: `${Math.min(100, e.pct)}%` }} />
                    </div>
                  </Link>
                </li>
              );
            })
          : Array.from({ length: 8 }, (_, i) => <li key={i} className="skeleton h-[214px]" />)}
      </ol>
    </section>
  );
}

/** Ranking breve de jugadores por títulos (índice ligero que ya usa el buscador). */
function TopJugadores() {
  const { t, lang } = useI18n();
  const data = useData<IndiceJugador[]>('bot/jugadores.json').data;
  const top = data ? [...data].sort((a, b) => b[3] - a[3] || b[4] - a[4]).slice(0, 7) : null;
  return (
    <section aria-labelledby="top-jugadores">
      <SectionHeader id="top-jugadores" title={t('home.jugadores')} subtitle={t('home.jugadores.sub')} to="/jugadores" toLabel={t('home.jugadores.ver')} />
      <ol className="panel divide-y divide-[var(--border)] overflow-hidden rounded-2xl">
        {top
          ? top.map(([id, nombre, perfil, titulos, top5, pais], i) => {
              const fila = (
                <>
                  <span className="dex-no w-6 text-right text-sm font-semibold">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-[var(--text-strong)]">
                    {pais && (
                      <span aria-hidden className="mr-1.5">
                        {flag(pais)}
                      </span>
                    )}
                    {nombre}
                  </span>
                  <span className="num hidden text-sm text-[var(--text-muted)] sm:inline">{t('cuenta.top5', { n: formatNumber(top5, lang) })}</span>
                  <span className="num w-10 text-right font-display text-xl font-semibold text-[var(--text-strong)]" title={t('cuenta.titulos', { n: titulos })}>
                    {titulos}
                  </span>
                </>
              );
              return (
                <li key={id}>
                  {perfil ? (
                    <Link to={`/jugador/${id}`} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--hover)]">
                      {fila}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 px-4 py-3">{fila}</div>
                  )}
                </li>
              );
            })
          : Array.from({ length: 7 }, (_, i) => <li key={i} className="h-[49px]" />)}
      </ol>
    </section>
  );
}

/** Archivo por juego: cada juego con su Pokémon emblema (el más usado) y sus regulaciones. */
function PorJuego({ manifest }: { manifest: Manifest }) {
  const { t, lang } = useI18n();
  const grupos = groupRegs(manifest);
  return (
    <section aria-labelledby="por-juego">
      <SectionHeader id="por-juego" title={t('home.juegos')} subtitle={t('home.juegos.sub')} to="/buscar" />
      <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {grupos.map(({ juego, regs }) => (
          <li key={juego.id} className="panel relative flex gap-4 overflow-hidden rounded-2xl p-4">
            <Link to={`/buscar?juego=${juego.id}`} className="plate h-[84px] w-[84px] shrink-0" aria-label={juegoName(juego, lang)}>
              {juego.emblema && (
                <span className="relative">
                  <Sprite especie={juego.emblema} size={80} />
                </span>
              )}
            </Link>
            <div className="min-w-0 flex-1">
              <p className="eyebrow text-[var(--text-faint)]">{t('home.generacion', { n: juego.generacion })}</p>
              <Link
                to={`/buscar?juego=${juego.id}`}
                className="mt-1 block font-display text-xl font-semibold leading-snug text-[var(--text-strong)] transition-colors hover:text-[var(--accent)]"
              >
                {juegoName(juego, lang)}
              </Link>
              <p className="num mt-0.5 text-xs text-[var(--text-muted)]">
                {t('home.juego.resumen', { equipos: formatNumber(juego.equipos, lang), torneos: formatNumber(juego.torneos, lang) })}
              </p>
              <ul className="mt-2.5 flex flex-wrap gap-1.5">
                {regs.map((r) => (
                  <li key={r.id}>
                    <Link
                      to={`/buscar?reg=${r.id}`}
                      title={`${regName(r, lang)} · ${formatNumber(r.equipos, lang)}`}
                      className={`chip transition-colors hover:border-[var(--accent)] ${r.actual ? '!border-[var(--accent)] text-[var(--accent)]' : ''}`}
                    >
                      {r.corto}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function SectionHeader({ id, title, subtitle, to, toLabel }: { id: string; title: string; subtitle?: string; to?: string; toLabel?: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div className="min-w-0">
        <h2 id={id} className="text-[1.9rem] leading-tight sm:text-[2.3rem]">
          {title}
        </h2>
        {subtitle && <p className="mt-1 text-sm text-[var(--text-muted)]">{subtitle}</p>}
      </div>
      {to && (
        <Link to={to} className="group flex shrink-0 items-center gap-1 text-sm font-medium text-[var(--accent)]">
          <span className="link-grow">{toLabel ?? t('home.verTodo')}</span> <IconChevron size={14} className="nudge" />
        </Link>
      )}
    </div>
  );
}
