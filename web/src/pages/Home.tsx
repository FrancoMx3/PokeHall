import type { Manifest, Recientes } from '@pokehall/shared';
import { toId } from '@pokehall/shared';
import { motion } from 'framer-motion';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { IconChevron, IconSearch, Laurel } from '../components/Icons';
import { LogoMark } from '../components/Logo';
import { Medal } from '../components/Medal';
import { Pedestal } from '../components/Pedestal';
import { Sprite } from '../components/Sprite';
import { TeamCard, TeamCardSkeleton, fromRef, teamPath } from '../components/TeamCard';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { formatDate, formatNumber } from '../lib/format';

type Especies = [string, string, number][];

export function HomePage() {
  const { t, lang } = useI18n();
  const manifest = useData<Manifest>('manifest.json').data;
  const recientes = useData<Recientes>('recientes.json').data;
  const especies = useData<Especies>('bot/especies.json').data;

  return (
    <div className="space-y-20">
      <Hero manifest={manifest} especies={especies} />

      {/* Últimos campeones */}
      <section aria-labelledby="campeones">
        <SectionHeader id="campeones" title={t('home.campeones')} subtitle={t('home.campeones.sub')} to="/buscar?puesto=1" />
        {recientes ? (
          <>
            <div className="mb-10 grid gap-6 md:grid-cols-3">
              {recientes.campeones.slice(0, 3).map((c, i) => (
                <motion.div
                  key={c.id}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.7, delay: i * 0.15, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Link
                    to={teamPath(c.r, c.id)}
                    className="marble group block rounded-3xl p-5 transition hover:-translate-y-1 hover:shadow-[0_0_40px_-10px_rgb(240_199_90/0.5)]"
                  >
                    <div className="flex items-center gap-3">
                      <Medal puesto={1} size={34} />
                      <div className="min-w-0">
                        <p className="truncate font-display text-lg font-semibold">{c.j}</p>
                        <p className="truncate text-sm text-[var(--text-muted)]">
                          {c.tn} · {formatDate(c.f, lang)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 grid grid-cols-3 gap-x-2 gap-y-1">
                      {c.e.map((e, k) => (
                        <Pedestal key={`${e}-${k}`} height={12}>
                          <Sprite especie={e} size={64} />
                        </Pedestal>
                      ))}
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {recientes.campeones.slice(3, 12).map((c, i) => (
                <TeamCard key={c.id} data={fromRef(c)} index={i} />
              ))}
            </div>
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <TeamCardSkeleton key={i} />
            ))}
          </div>
        )}
      </section>

      {/* Regulaciones */}
      {manifest && (
        <section aria-labelledby="regulaciones">
          <SectionHeader id="regulaciones" title={t('home.regulaciones')} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {manifest.regulaciones
              .filter((r) => r.equipos > 0)
              .map((r, i) => (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, scale: 0.96 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.05 }}
                >
                  <Link
                    to={`/buscar?reg=${r.id}`}
                    className="marble group flex h-full flex-col rounded-2xl p-5 transition hover:border-[var(--border-strong)]"
                  >
                    <span className="flex items-center justify-between">
                      <span className="pixel text-xs text-[var(--accent)]">{r.juego.toUpperCase()}</span>
                      {r.actual && <span className="chip !py-0 text-[10px]">{t('home.actual')}</span>}
                    </span>
                    <span className="mt-2 font-display text-xl font-semibold">{r.nombre}</span>
                    <span className="mt-1 text-sm text-[var(--text-muted)]">
                      {formatNumber(r.equipos, lang)} {t('home.stats.equipos')} · {formatNumber(r.torneos, lang)} {t('home.stats.torneos')}
                    </span>
                    <span className="mt-auto flex items-center gap-1 pt-3 text-sm text-[var(--accent)] opacity-80 group-hover:opacity-100">
                      {t('nav.buscar')} <IconChevron size={14} />
                    </span>
                  </Link>
                </motion.div>
              ))}
          </div>
        </section>
      )}

      {/* Torneos recientes */}
      {recientes && (
        <section aria-labelledby="torneos-recientes">
          <SectionHeader id="torneos-recientes" title={t('home.torneos')} to="/torneos" />
          <ul className="marble divide-y divide-[var(--border)] overflow-hidden rounded-2xl">
            {recientes.torneos.slice(0, 8).map((tr) => (
              <li key={tr.id}>
                <Link to={`/torneo/${tr.id}`} className="flex items-center gap-4 px-4 py-3 transition hover:bg-[rgb(212_166_42/0.06)]">
                  <time dateTime={tr.fecha} className="w-24 shrink-0 text-xs text-[var(--text-faint)]">
                    {formatDate(tr.fecha, lang)}
                  </time>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{tr.nombre}</span>
                    {tr.campeon && (
                      <span className="block truncate text-xs text-[var(--text-muted)]">
                        {t('torneos.campeon')}: {tr.campeon.jugador_nombre}
                      </span>
                    )}
                  </span>
                  <span className="hidden gap-0.5 sm:flex">
                    {tr.campeon?.especies.map((e, i) => <Sprite key={`${e}-${i}`} especie={e} size={36} animated={false} />)}
                  </span>
                  <IconChevron size={16} className="shrink-0 text-[var(--text-faint)]" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Hero({ manifest, especies }: { manifest: Manifest | null; especies: Especies | null }) {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  function submit(e: FormEvent) {
    e.preventDefault();
    const query = q.trim();
    if (!query) return navigate('/buscar');
    const id = toId(query);
    const match = especies?.find(([eid, name]) => eid === id || toId(name) === id);
    navigate(match ? `/buscar?pk=${match[0]}` : `/buscar?jugador=${encodeURIComponent(query)}`);
  }
  const stats = manifest
    ? [
        { n: manifest.totales.torneos, l: t('home.stats.torneos') },
        { n: manifest.totales.equipos, l: t('home.stats.equipos') },
        { n: manifest.totales.jugadores, l: t('home.stats.jugadores') },
        { n: manifest.totales.especies, l: t('home.stats.especies') },
      ]
    : [];
  return (
    <section className="relative pt-6 text-center sm:pt-12" aria-labelledby="titulo-hall">
      <motion.div
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
        className="mx-auto mb-6 flex w-fit items-center gap-1 text-[var(--accent)]"
      >
        <Laurel size={56} />
        <div className="drop-shadow-[0_0_30px_rgb(240_199_90/0.45)]">
          <LogoMark size={96} />
        </div>
        <Laurel size={56} flip />
      </motion.div>
      <motion.p
        initial={{ opacity: 0, letterSpacing: '0.6em' }}
        animate={{ opacity: 1, letterSpacing: '0.35em' }}
        transition={{ duration: 1.2, delay: 0.2 }}
        className="font-display text-sm uppercase text-[var(--text-muted)]"
      >
        {t('home.bienvenida')}
      </motion.p>
      <motion.h1
        id="titulo-hall"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 0.35 }}
        className="gold-text mt-2 text-5xl font-bold tracking-[0.06em] sm:text-7xl"
      >
        PokeHall
      </motion.h1>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.7 }}
        className="mx-auto mt-4 max-w-2xl font-display text-lg text-[var(--text)] sm:text-xl"
      >
        {t('home.lema')}
      </motion.p>
      <p className="mx-auto mt-3 max-w-2xl text-sm text-[var(--text-muted)] sm:text-base">{t('home.descripcion')}</p>

      <form onSubmit={submit} role="search" className="mx-auto mt-8 flex max-w-xl gap-2">
        <label htmlFor="busqueda-portada" className="sr-only">
          {t('home.buscar.placeholder')}
        </label>
        <div className="relative flex-1">
          <IconSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-faint)]" />
          <input
            id="busqueda-portada"
            className="input !rounded-xl !py-3 !pl-10"
            placeholder={t('home.buscar.placeholder')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            list="especies-portada"
            autoComplete="off"
          />
          <datalist id="especies-portada">
            {especies?.slice(0, 300).map(([id, name]) => <option key={id} value={name} />)}
          </datalist>
        </div>
        <button className="btn btn-gold !rounded-xl !px-5" type="submit">
          {t('home.buscar.boton')}
        </button>
      </form>

      {stats.length > 0 && (
        <dl className="mx-auto mt-10 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((s, i) => (
            <motion.div
              key={s.l}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.9 + i * 0.1 }}
              className="marble rounded-xl px-3 py-3"
            >
              <dt className="sr-only">{s.l}</dt>
              <dd className="gold-text font-display text-2xl font-bold">{formatNumber(s.n, lang)}</dd>
              <dd className="text-xs uppercase tracking-wider text-[var(--text-muted)]">{s.l}</dd>
            </motion.div>
          ))}
        </dl>
      )}
    </section>
  );
}

function SectionHeader({ id, title, subtitle, to }: { id: string; title: string; subtitle?: string; to?: string }) {
  const { t } = useI18n();
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h2 id={id} className="text-2xl font-semibold sm:text-3xl">
          <span className="gold-text">{title}</span>
        </h2>
        {subtitle && <p className="mt-1 text-sm text-[var(--text-muted)]">{subtitle}</p>}
      </div>
      {to && (
        <Link to={to} className="flex shrink-0 items-center gap-1 text-sm text-[var(--accent)] hover:underline">
          {t('home.verTodo')} <IconChevron size={14} />
        </Link>
      )}
    </div>
  );
}
