import type { EquipoRef, Manifest, Recientes } from '@pokehall/shared';
import { motion } from 'framer-motion';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { IconChevron } from '../components/Icons';
import { Medal } from '../components/Medal';
import { OmniSearch } from '../components/OmniSearch';
import { Pedestal } from '../components/Pedestal';
import { RegChip } from '../components/RegChip';
import { Sprite } from '../components/Sprite';
import { TeamCard, TeamCardSkeleton, fromRef, teamPath } from '../components/TeamCard';
import { TournamentRow } from '../components/TournamentRow';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { formatDate, formatNumber } from '../lib/format';
import { EASE, useTilt } from '../lib/motion';
import { groupRegs, juegoName, regName } from '../lib/regs';

/** Aparición al entrar en pantalla, una sola vez. */
const reveal = (delay = 0) => ({
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: '-60px' },
  transition: { duration: 0.7, delay, ease: EASE },
});

export function HomePage() {
  const { t } = useI18n();
  const manifest = useData<Manifest>('manifest.json').data;
  const recientes = useData<Recientes>('recientes.json').data;
  const [destacado, ...resto] = recientes?.campeones ?? [];

  return (
    <div className="space-y-24">
      <Hero manifest={manifest} destacado={destacado ?? null} />

      <section aria-labelledby="campeones">
        <SectionHeader n="01" id="campeones" title={t('home.campeones')} subtitle={t('home.campeones.sub')} to="/buscar?puesto=1" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {recientes
            ? resto.slice(0, 9).map((c, i) => <TeamCard key={c.id} data={fromRef(c)} index={i} />)
            : Array.from({ length: 6 }, (_, i) => <TeamCardSkeleton key={i} />)}
        </div>
      </section>

      {manifest && <Archivo manifest={manifest} />}

      {recientes && (
        <section aria-labelledby="torneos-recientes">
          <SectionHeader n="03" id="torneos-recientes" title={t('home.torneos')} to="/torneos" />
          <motion.ul {...reveal()} className="panel divide-y divide-[var(--border)] overflow-hidden rounded-2xl">
            {recientes.torneos.slice(0, 8).map((tr) => (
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
          </motion.ul>
        </section>
      )}
    </div>
  );
}

function Hero({ manifest, destacado }: { manifest: Manifest | null; destacado: EquipoRef | null }) {
  const { t, lang } = useI18n();
  const stats = manifest
    ? [
        { n: manifest.totales.equipos, l: t('home.stats.equipos') },
        { n: manifest.totales.torneos, l: t('home.stats.torneos') },
        { n: manifest.totales.jugadores, l: t('home.stats.jugadores') },
        { n: manifest.juegos.length, l: t('home.stats.juegos') },
      ]
    : [];
  return (
    <section className="grid items-center gap-12 pt-4 lg:grid-cols-[1.15fr_0.85fr] lg:pt-10" aria-labelledby="titulo-hall">
      <div>
        <motion.p
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, ease: EASE }}
          className="eyebrow flex items-center gap-3 text-[var(--brass)]"
        >
          <span aria-hidden className="h-px w-10 bg-[var(--brass)]" />
          {t('home.eyebrow')}
        </motion.p>
        <motion.h1
          id="titulo-hall"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9, delay: 0.1, ease: EASE }}
          className="mt-5 text-[3.2rem] leading-[0.95] font-semibold tracking-[-0.02em] sm:text-7xl xl:text-[5.4rem]"
        >
          {t('home.titulo.a')} <em className="ink-accent font-medium">{t('home.titulo.b')}</em>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.3 }}
          className="mt-6 max-w-xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg"
        >
          {t('home.descripcion')}
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.4, ease: EASE }}
          className="mt-8 max-w-xl"
        >
          <OmniSearch />
          <p className="mt-3 pl-5 text-xs text-[var(--text-faint)]">{t('home.buscar.ayuda')}</p>
        </motion.div>
        {stats.length > 0 && (
          <dl className="mt-12 grid max-w-xl grid-cols-2 gap-y-6 sm:grid-cols-4">
            {stats.map((s, i) => (
              <motion.div
                key={s.l}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.55 + i * 0.08, ease: EASE }}
                className="border-l border-[var(--border-strong)] pl-4"
              >
                <dt className="sr-only">{s.l}</dt>
                <dd className="num font-display text-4xl font-semibold leading-none text-[var(--text-strong)]">{formatNumber(s.n, lang)}</dd>
                <dd className="mt-1.5 text-xs text-[var(--text-muted)]">{s.l}</dd>
              </motion.div>
            ))}
          </dl>
        )}
      </div>
      {destacado ? <Destacado c={destacado} /> : <div className="skeleton hidden h-[420px] lg:block" />}
    </section>
  );
}

/** Placa del campeón más reciente: el "cuadro" principal de la portada. */
function Destacado({ c }: { c: EquipoRef }) {
  const { t, lang } = useI18n();
  const tilt = useTilt(3);
  return (
    <motion.div
      initial={{ opacity: 0, y: 24, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 1, delay: 0.25, ease: EASE }}
    >
      <motion.div style={tilt.style} {...tilt.handlers}>
        <Link to={teamPath(c.r, c.id)} className="panel lift group relative block overflow-hidden rounded-[28px] p-6 sm:p-8">
          <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-[var(--primary)]" />
          <div className="flex items-center justify-between gap-3">
            <p className="eyebrow text-[var(--brass)]">{t('home.destacado')}</p>
            <RegChip id={c.r} />
          </div>
          <div className="mt-5 flex items-center gap-4">
            <Medal puesto={1} size={46} />
            <div className="min-w-0">
              <p className="truncate font-display text-3xl font-semibold leading-tight text-[var(--text-strong)]">{c.j}</p>
              <p className="truncate text-sm text-[var(--text-muted)]">
                {c.tn} · <time dateTime={c.f}>{formatDate(c.f, lang, { dateStyle: 'long' })}</time>
              </p>
            </div>
          </div>
          <div className="rule rule-diamond my-7" />
          <div className="grid grid-cols-3 gap-x-2 gap-y-3">
            {c.e.map((e, i) => (
              <motion.div
                key={`${e}-${i}`}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.5 + i * 0.07, ease: EASE }}
              >
                <div className="hop" style={{ '--i': i } as CSSProperties}>
                  <Pedestal height={14}>
                    <Sprite especie={e} size={76} />
                  </Pedestal>
                </div>
              </motion.div>
            ))}
          </div>
          <p className="mt-6 flex items-center justify-end gap-1 text-sm font-medium text-[var(--accent)]">
            {t('home.verEquipo')} <IconChevron size={14} className="nudge" />
          </p>
        </Link>
      </motion.div>
    </motion.div>
  );
}

/** Índice del archivo: cada juego con sus regulaciones (Pokémon Champions → M-A…M-D, Escarlata y Púrpura → A…J…). */
function Archivo({ manifest }: { manifest: Manifest }) {
  const { t, lang } = useI18n();
  const grupos = groupRegs(manifest);
  return (
    <section aria-labelledby="archivo">
      <SectionHeader n="02" id="archivo" title={t('home.juegos')} subtitle={t('home.juegos.sub')} to="/buscar" />
      <ol className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {grupos.map(({ juego, regs }, i) => (
          <motion.li
            key={juego.id}
            {...reveal(Math.min(i, 6) * 0.05)}
            className="grid gap-4 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:items-center"
          >
            <Link to={`/buscar?juego=${juego.id}`} className="group block">
              <p className="eyebrow text-[var(--text-faint)]">
                {t('home.generacion', { n: juego.generacion })} ·{' '}
                {t('home.juego.resumen', { equipos: formatNumber(juego.equipos, lang), torneos: formatNumber(juego.torneos, lang) })}
              </p>
              <p className="mt-1 flex items-center gap-2 font-display text-[1.9rem] font-semibold leading-tight text-[var(--text-strong)] transition-colors group-hover:text-[var(--accent)]">
                {juegoName(juego, lang)}
                <IconChevron size={18} className="nudge opacity-60" />
              </p>
            </Link>
            <ul className="flex flex-wrap gap-2 md:justify-end">
              {regs.map((r) => (
                <li key={r.id}>
                  <Link
                    to={`/buscar?reg=${r.id}`}
                    title={regName(r, lang)}
                    className="inline-flex items-baseline gap-2 rounded-full border border-[var(--border-strong)] px-3.5 py-1.5 text-sm transition-[transform,border-color,background-color] duration-300 [transition-timing-function:var(--ease-spring)] hover:-translate-y-0.5 hover:border-[var(--accent)] hover:bg-[var(--hover)] active:scale-95"
                  >
                    <span className="font-semibold text-[var(--text-strong)]">{r.corto}</span>
                    <span className="num text-xs text-[var(--text-faint)]">{formatNumber(r.equipos, lang)}</span>
                    {r.actual && <span className="h-1.5 w-1.5 self-center rounded-full bg-[var(--accent)]" title={t('home.actual')} />}
                  </Link>
                </li>
              ))}
            </ul>
          </motion.li>
        ))}
      </ol>
    </section>
  );
}

function SectionHeader({ n, id, title, subtitle, to }: { n: string; id: string; title: string; subtitle?: string; to?: string }) {
  const { t } = useI18n();
  return (
    <motion.div {...reveal()} className="mb-8 flex items-end justify-between gap-4">
      <div>
        <p className="num eyebrow text-[var(--brass)]">{n}</p>
        <h2 id={id} className="mt-1 text-3xl sm:text-[2.6rem] sm:leading-tight">
          {title}
        </h2>
        {subtitle && <p className="mt-1 text-sm text-[var(--text-muted)]">{subtitle}</p>}
      </div>
      {to && (
        <Link to={to} className="group flex shrink-0 items-center gap-1 text-sm font-medium text-[var(--accent)]">
          <span className="link-grow">{t('home.verTodo')}</span> <IconChevron size={14} className="nudge" />
        </Link>
      )}
    </motion.div>
  );
}
