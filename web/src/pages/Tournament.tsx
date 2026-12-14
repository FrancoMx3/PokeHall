import type { TorneoDetalle } from '@pokehall/shared';
import { motion } from 'framer-motion';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { IconCalendar, IconExternal, IconUser } from '../components/Icons';
import { Medal, rankTone } from '../components/Medal';
import { Pedestal } from '../components/Pedestal';
import { juegoInfo, regInfo, RegChip, useManifest } from '../components/RegChip';
import { Sprite } from '../components/Sprite';
import { ErrorState, Loading, NotFound } from '../components/States';
import { TeamCard, fromEquipo, teamPath } from '../components/TeamCard';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { EASE } from '../lib/motion';
import { formatDate, formatNumber } from '../lib/format';

export default function TournamentPage() {
  const { id = '' } = useParams();
  const { t, lang } = useI18n();
  const manifest = useManifest().data;
  const { data, error, loading } = useData<TorneoDetalle>(`torneo/${id}.json`);

  useEffect(() => {
    if (data) document.title = `${data.torneo.nombre} · PokeHall`;
    return () => {
      document.title = 'PokeHall';
    };
  }, [data]);

  if (loading) return <Loading />;
  if (error?.name === 'NotFoundError' || (!data && !error)) return <NotFound message={t('torneo.noEncontrado')} />;
  if (error || !data) return <ErrorState error={error!} />;

  const { torneo, equipos } = data;
  const masters = equipos.filter((e) => e.division === 'masters');
  const otros = equipos.filter((e) => e.division !== 'masters');
  // Podio clásico: 2º a la izquierda, 1º al centro (más alto), 3º a la derecha.
  const podio = [2, 1, 3].map((p) => masters.find((e) => e.puesto === p)).filter(Boolean) as typeof masters;

  return (
    <article className="mx-auto max-w-6xl" aria-labelledby="nombre-torneo">
      <header className="text-center">
        <p className="eyebrow text-[var(--brass)]">{juegoInfo(manifest, regInfo(manifest, torneo.regulacion)?.juego)?.corto ?? 'VGC'}</p>
        <h1 id="nombre-torneo" className="ink mt-2 text-4xl font-semibold sm:text-6xl">
          {torneo.nombre}
        </h1>
        <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <IconCalendar size={16} />
            <time dateTime={torneo.fecha}>{formatDate(torneo.fecha, lang, { dateStyle: 'long' })}</time>
          </span>
          <RegChip id={torneo.regulacion} long />
          {torneo.jugadores ? (
            <span className="inline-flex items-center gap-1.5">
              <IconUser size={16} /> {t('torneo.jugadores', { n: formatNumber(torneo.jugadores, lang) })}
            </span>
          ) : null}
          {torneo.online !== null && torneo.online !== undefined && <span>{torneo.online ? t('torneo.online') : t('torneo.presencial')}</span>}
          {torneo.organizador && (
            <span>
              {t('torneo.organizador')}: {torneo.organizador}
            </span>
          )}
          {torneo.fuente_url && (
            <a href={torneo.fuente_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline">
              {t('torneo.fuente')} <IconExternal size={14} />
            </a>
          )}
        </p>
      </header>

      {podio.length > 0 && (
        <section className="mt-12" aria-label="Podio">
          <ol className="mx-auto grid max-w-4xl grid-cols-3 items-end gap-3 sm:gap-6">
            {podio.map((e, i) => {
              const tone = rankTone(e.puesto);
              const height = e.puesto === 1 ? 90 : e.puesto === 2 ? 60 : 40;
              return (
                <motion.li
                  key={e.id}
                  initial={{ opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, delay: [0.3, 0, 0.6][i], ease: EASE }}
                >
                  <Link to={teamPath(e.regulacion, e.id)} className="group block text-center">
                    <Pedestal tone={tone.color} height={height}>
                      <div className="flex flex-col items-center pb-2">
                        <Medal puesto={e.puesto} etiqueta={e.etiqueta_puesto} size={e.puesto === 1 ? 44 : 36} />
                        <p className="mt-2 max-w-full truncate px-1 font-display text-sm font-semibold sm:text-lg">{e.jugador_nombre}</p>
                        <div className="mt-2 grid grid-cols-3 gap-0.5">
                          {e.pokemon.map((p, k) => (
                            <Sprite key={`${p.especie}-${k}`} especie={p.especie} size={e.puesto === 1 ? 52 : 42} />
                          ))}
                        </div>
                      </div>
                    </Pedestal>
                  </Link>
                </motion.li>
              );
            })}
          </ol>
        </section>
      )}

      <section className="mt-14" aria-labelledby="top5">
        <h2 id="top5" className="ink mb-4 text-2xl font-semibold">
          {t('torneo.equipos')}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {masters.map((e, i) => (
            <TeamCard key={e.id} data={fromEquipo(e, torneo.nombre)} index={i} showTournament={false} />
          ))}
        </div>
        {otros.length > 0 && (
          <>
            <h3 className="mb-3 mt-10 font-display text-xl text-[var(--text-muted)]">
              {t('division.senior')} / {t('division.junior')}
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {otros.map((e, i) => (
                <TeamCard key={e.id} data={fromEquipo(e, torneo.nombre)} index={i} showTournament={false} />
              ))}
            </div>
          </>
        )}
      </section>
    </article>
  );
}
