import type { JugadorDetalle, JugadorResumen, Manifest, TorneoResumen } from '@pokehall/shared';
import { motion } from 'framer-motion';
import { useEffect, useMemo, type CSSProperties } from 'react';
import { Link, useParams } from 'react-router';
import { IconExternal, SocialIcon } from '../components/Icons';
import { Medal } from '../components/Medal';
import { juegoInfo, regInfo } from '../components/RegChip';
import { EASE } from '../lib/motion';
import { regName } from '../lib/regs';
import { Sprite } from '../components/Sprite';
import { EmptyState, Loading, NotFound } from '../components/States';
import { fromEquipo, teamPath, useTypeStrip } from '../components/TeamCard';
import { BallOutline } from '../components/Logo';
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
  const favoritos = d.pokemon_top.slice(0, 3).map((p) => p.especie);
  const strip = useTypeStrip(d.pokemon_top.slice(0, 6).map((p) => p.especie));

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
      {/* Ficha de entrenador: datos a la izquierda, sus Pokémon más usados sobre plataformas a la derecha */}
      <motion.header
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: EASE }}
        className="panel relative isolate overflow-hidden rounded-[2rem]"
      >
        <span aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: strip }} />
        <BallOutline size={420} className="pointer-events-none absolute -right-28 -top-24 -z-10 text-[var(--border)]" />
        <div className="grid items-center gap-8 px-6 py-9 sm:px-10 md:grid-cols-[minmax(0,1fr)_auto]">
          <div className="min-w-0">
            <p className="eyebrow text-[var(--accent)]">{t('jugador.placa')}</p>
            <div className="mt-4 flex items-center gap-4">
              <Medal puesto={r.mejor} size={52} />
              <h1 id="nombre-jugador" className="min-w-0 break-words text-[2.6rem] font-semibold leading-none sm:text-6xl">
                {j.nombre}
              </h1>
            </div>
            <p className="mt-3 text-sm text-[var(--text-muted)]">
              {j.pais && (
                <span>
                  <span aria-hidden>{flag(j.pais)}</span> {countryName(j.pais, lang)} ·{' '}
                </span>
              )}
              {t(`division.${j.division}`)}
              {j.alias.length > 0 && <> · {j.alias.join(' · ')}</>}
            </p>
            <dl className="mt-7 flex flex-wrap gap-x-8 gap-y-4">
              {stats.map((s) => (
                <div key={s.l} className="border-l-2 border-[var(--border)] pl-3.5">
                  <dd className="num font-display text-[2.4rem] font-semibold leading-none text-[var(--text-strong)]">{formatNumber(s.n, lang)}</dd>
                  <dt className="mt-1 text-xs text-[var(--text-muted)]">{s.l}</dt>
                </div>
              ))}
            </dl>
            {redes.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-2" aria-label={t('jugador.redes')}>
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
          {favoritos.length > 0 && (
            <ol className="flex items-end justify-center gap-1 md:justify-end" aria-label={t('jugador.pokemonTop')}>
              {favoritos.map((e, i) => (
                <li key={e} className={`hop plate ${i === 0 ? 'h-[124px] w-[124px]' : 'h-[96px] w-[96px]'}`} style={{ '--i': i } as CSSProperties} title={e}>
                  <span className="relative">
                    <Sprite especie={e} size={i === 0 ? 120 : 92} />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </motion.header>

      {/* Resultados por regulación */}
      <section aria-labelledby="por-reg">
        <h2 id="por-reg" className="ink mb-4 text-2xl font-semibold">
          {t('jugador.porRegulacion')}
        </h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {d.por_regulacion.map((pr) => {
            const info = regInfo(manifest, pr.regulacion);
            return (
              <li key={pr.regulacion}>
                <Link to={`/buscar?reg=${pr.regulacion}&jugador=${encodeURIComponent(j.nombre)}`} className="panel lift flex items-center gap-4 rounded-2xl p-4">
                  <Medal puesto={pr.mejor} size={40} />
                  <div className="min-w-0">
                    <p className="font-display text-lg font-semibold text-[var(--text-strong)]">{info ? regName(info, lang) : pr.regulacion}</p>
                    <p className="text-xs text-[var(--text-muted)]">
                      {juegoInfo(manifest, info?.juego)?.corto} · {t('cuenta.top5', { n: pr.equipos })} · {t('cuenta.titulos', { n: pr.titulos })}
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
        <h2 id="pk-top" className="ink mb-4 text-2xl font-semibold">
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
              className="panel flex flex-col items-center rounded-2xl p-3"
            >
              <Sprite especie={p.especie} size={72} />
              <p className="mt-1 truncate text-sm font-semibold">{p.especie}</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-sunken)]" aria-hidden>
                <div className="h-full rounded-full bg-[var(--bar)]" style={{ width: `${(p.usos / maxUso) * 100}%` }} />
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
        <h2 id="linea" className="ink mb-6 text-2xl font-semibold">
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
                <Link to={teamPath(e.regulacion, e.id)} className="panel block rounded-2xl p-4 transition lift">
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
