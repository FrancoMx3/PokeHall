import type { JugadorDetalle, JugadorResumen, Manifest, TorneoResumen } from '@pokehall/shared';
import { motion } from 'framer-motion';
import { useEffect, useMemo } from 'react';
import { Link, useParams } from 'react-router';
import { IconExternal, Laurel, SocialIcon } from '../components/Icons';
import { Medal } from '../components/Medal';
import { regInfo } from '../components/RegChip';
import { Sprite } from '../components/Sprite';
import { EmptyState, Loading, NotFound } from '../components/States';
import { fromEquipo, teamPath } from '../components/TeamCard';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { countryName, flag, formatDate, formatNumber } from '../lib/format';
import { SITE } from '../lib/site';

export default function PlayerPage() {
  const { id = '' } = useParams();
  const { t } = useI18n();
  const detalle = useData<JugadorDetalle>(`jugador/${id}.json`);
  const jugadores = useData<JugadorResumen[]>(detalle.error ? 'jugadores.json' : null);

  if (detalle.loading || jugadores.loading) return <Loading />;
  if (detalle.data) return <Plaque d={detalle.data} />;
  // Sin placa detallada: menores (Junior/Senior) o jugador inexistente.
  const resumen = jugadores.data?.find((j) => j.id === id);
  if (resumen && !resumen.perfil)
    return (
      <EmptyState title={resumen.nombre}>
        <p>{t('jugador.limitado')}</p>
        <p className="mt-2">
          {t('jugador.titulos')}: {resumen.titulos} · {t('jugador.top5')}: {resumen.top5}
        </p>
      </EmptyState>
    );
  return <NotFound message={t('jugador.noEncontrado')} />;
}

function Plaque({ d }: { d: JugadorDetalle }) {
  const { t, lang } = useI18n();
  const manifest = useData<Manifest>('manifest.json').data;
  const torneos = useData<TorneoResumen[]>('torneos.json').data;
  const nombreTorneo = useMemo(() => new Map(torneos?.map((x) => [x.id, x.nombre])), [torneos]);
  const { jugador: j, resumen: r } = d;
  const redes = (['twitter', 'youtube', 'twitch', 'bluesky'] as const).filter((k) => j.redes[k]);
  const maxUso = Math.max(1, ...d.pokemon_top.map((p) => p.usos));

  useEffect(() => {
    document.title = `${j.nombre} · ${t('jugador.placa')} · PokeHall`;
    return () => {
      document.title = 'PokeHall';
    };
  }, [j.nombre, t]);

  const stats = [
    { n: r.titulos, l: t('jugador.titulos'), p: 1 },
    { n: r.podios, l: t('jugador.podios'), p: 2 },
    { n: r.top5, l: t('jugador.top5'), p: 3 },
  ];

  return (
    <article className="mx-auto max-w-5xl space-y-12" aria-labelledby="nombre-jugador">
      {/* Placa de honor */}
      <motion.header
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
        className="relative mx-auto max-w-3xl"
      >
        <div className="rounded-[2rem] bg-gradient-to-b from-[#fff1c2] via-[#c8961e] to-[#6b4a0e] p-[2px] shadow-[0_0_60px_-15px_rgb(240_199_90/0.5)]">
          <div className="marble relative overflow-hidden rounded-[calc(2rem-2px)] !bg-[var(--surface-strong)] px-6 py-10 text-center sm:px-12">
            <div aria-hidden className="pointer-events-none absolute inset-3 rounded-[1.5rem] border border-[var(--border-strong)]" />
            <p className="pixel text-[11px] tracking-[0.3em] text-[var(--accent)]">{t('jugador.placa').toUpperCase()}</p>
            <div className="mt-4 flex items-center justify-center gap-2 text-[var(--accent)]">
              <Laurel size={44} />
              <Medal puesto={r.mejor} size={56} />
              <Laurel size={44} flip />
            </div>
            <h1 id="nombre-jugador" className="gold-text mt-4 text-4xl font-bold sm:text-5xl">
              {j.nombre}
            </h1>
            <p className="mt-2 text-sm text-[var(--text-muted)]">
              {j.pais && (
                <span>
                  <span aria-hidden>{flag(j.pais)}</span> {countryName(j.pais, lang)} ·{' '}
                </span>
              )}
              {t(`division.${j.division}`)}
              {j.alias.length > 0 && <> · {j.alias.join(' · ')}</>}
            </p>
            <dl className="mx-auto mt-8 grid max-w-md grid-cols-3 gap-3">
              {stats.map((s) => (
                <div key={s.l} className="rounded-2xl border border-[var(--border)] bg-[rgb(212_166_42/0.05)] px-2 py-3">
                  <dd className="gold-text font-display text-3xl font-bold">{formatNumber(s.n, lang)}</dd>
                  <dt className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{s.l}</dt>
                </div>
              ))}
            </dl>
            {redes.length > 0 && (
              <ul className="mt-6 flex flex-wrap justify-center gap-2" aria-label={t('jugador.redes')}>
                {redes.map((k) => (
                  <li key={k}>
                    <a href={j.redes[k]!} target="_blank" rel="noreferrer me" className="btn btn-ghost !py-1.5 text-sm capitalize">
                      <SocialIcon kind={k} size={16} /> {k === 'twitter' ? 'X / Twitter' : k}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </motion.header>

      {/* Consagraciones por regulación */}
      <section aria-labelledby="por-reg">
        <h2 id="por-reg" className="gold-text mb-4 text-2xl font-semibold">
          {t('jugador.porRegulacion')}
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.por_regulacion.map((pr) => {
            const info = regInfo(manifest, pr.regulacion);
            return (
              <li key={pr.regulacion}>
                <Link to={`/buscar?reg=${pr.regulacion}&jugador=${encodeURIComponent(j.nombre)}`} className="marble flex items-center gap-4 rounded-2xl p-4 transition hover:border-[var(--border-strong)]">
                  <Medal puesto={pr.mejor} size={40} />
                  <div className="min-w-0">
                    <p className="font-display font-semibold">{info?.nombre ?? pr.regulacion}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {info?.juego} · {pr.equipos} {t('jugador.top5')} · {pr.titulos} {t('jugador.titulos').toLowerCase()}
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Pokémon más usados */}
      <section aria-labelledby="pk-top">
        <h2 id="pk-top" className="gold-text mb-4 text-2xl font-semibold">
          {t('jugador.pokemonTop')}
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {d.pokemon_top.map((p, i) => (
            <motion.li
              key={p.especie_id}
              initial={{ opacity: 0, y: 10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.04 }}
              className="marble flex flex-col items-center rounded-2xl p-3"
            >
              <Sprite especie={p.especie} size={72} />
              <p className="mt-1 truncate text-sm font-semibold">{p.especie}</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[rgb(255_255_255/0.06)]" aria-hidden>
                <div className="h-full rounded-full bg-gradient-to-r from-[var(--color-gold-600)] to-[var(--color-gold-300)]" style={{ width: `${(p.usos / maxUso) * 100}%` }} />
              </div>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                {p.usos} / {d.equipos.length}
              </p>
            </motion.li>
          ))}
        </ul>
      </section>

      {/* Línea de tiempo */}
      <section aria-labelledby="linea">
        <h2 id="linea" className="gold-text mb-6 text-2xl font-semibold">
          {t('jugador.linea')}
        </h2>
        <ol className="relative space-y-6 border-l border-[var(--border-strong)] pl-6 sm:pl-8">
          {d.equipos.map((e, i) => {
            const c = fromEquipo(e, nombreTorneo.get(e.torneo_id) ?? e.torneo_id);
            return (
              <motion.li
                key={e.id}
                initial={{ opacity: 0, x: -12 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ duration: 0.5, delay: Math.min(i, 6) * 0.03 }}
                className="relative"
              >
                <span className="absolute -left-[38px] top-3 sm:-left-[46px]">
                  <Medal puesto={e.puesto} etiqueta={e.etiqueta_puesto} size={28} />
                </span>
                <Link to={teamPath(e.regulacion, e.id)} className="marble block rounded-2xl p-4 transition hover:-translate-y-0.5 hover:border-[var(--border-strong)]">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-display font-semibold">{c.torneo}</p>
                    <time className="text-xs text-[var(--text-faint)]" dateTime={e.fecha}>
                      {formatDate(e.fecha, lang, { dateStyle: 'long' })} · {regInfo(manifest, e.regulacion)?.corto ?? e.regulacion}
                    </time>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {c.especies.map((s, k) => (
                      <Sprite key={`${s}-${k}`} especie={s} size={44} />
                    ))}
                  </div>
                </Link>
              </motion.li>
            );
          })}
        </ol>
      </section>

      <footer className="flex flex-wrap items-center justify-center gap-3 text-sm text-[var(--text-muted)]">
        <span>{t('jugador.automatico')}</span>
        <a className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline" href={SITE.solicitarPerfil} target="_blank" rel="noreferrer">
          {t('jugador.reclamar')} <IconExternal size={14} />
        </a>
        <a className="inline-flex items-center gap-1 hover:underline" href={SITE.ocultarPerfil} target="_blank" rel="noreferrer">
          {t('jugador.ocultar')} <IconExternal size={14} />
        </a>
      </footer>
    </article>
  );
}
