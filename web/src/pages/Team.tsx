import type { Equipo, PokemonSet, TorneoResumen } from '@pokehall/shared';
import { exportShowdownTeam } from '@pokehall/shared';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { CopyButton } from '../components/CopyButton';
import { IconCalendar, IconExternal, IconReplay, IconTrophy, IconUser } from '../components/Icons';
import { Medal, rankTone } from '../components/Medal';
import { Pedestal } from '../components/Pedestal';
import { RegChip } from '../components/RegChip';
import { SetPanel } from '../components/SetPanel';
import { Sprite } from '../components/Sprite';
import { ErrorState, Loading, NotFound } from '../components/States';
import { TeamActions } from '../components/TeamActions';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { EASE } from '../lib/motion';
import { flag, formatDate } from '../lib/format';

const STEP_MS = 420;

export default function TeamPage() {
  const { reg = '', id = '' } = useParams();
  const { t } = useI18n();
  const { data, error, loading } = useData<Equipo[]>(`equipos/${reg}.json`);
  const torneos = useData<TorneoResumen[]>('torneos.json').data;
  const equipo = useMemo(() => data?.find((e) => e.id === id) ?? null, [data, id]);

  if (loading) return <Loading />;
  if (error && error.name !== 'NotFoundError') return <ErrorState error={error} />;
  if (!equipo) return <NotFound message={t('equipo.noEncontrado')} />;
  const torneo = torneos?.find((x) => x.id === equipo.torneo_id);
  return <TeamView key={equipo.id} equipo={equipo} torneo={torneo} />;
}

export function TeamView({ equipo, torneo }: { equipo: Equipo; torneo?: TorneoResumen }) {
  const { t, lang } = useI18n();
  const reduce = useReducedMotion();
  const [revealed, setRevealed] = useState(reduce ? 6 : 0);
  const [flash, setFlash] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const tone = rankTone(equipo.puesto);

  // Secuencia de registro: un Pokémon por pedestal y destello final.
  useEffect(() => {
    if (reduce) {
      setRevealed(6);
      return;
    }
    setRevealed(0);
    setFlash(false);
    const timers = Array.from({ length: 6 }, (_, i) => setTimeout(() => setRevealed(i + 1), 500 + i * STEP_MS));
    timers.push(
      setTimeout(() => setFlash(true), 500 + 6 * STEP_MS),
      setTimeout(() => setFlash(false), 500 + 6 * STEP_MS + 900),
    );
    return () => timers.forEach(clearTimeout);
  }, [reduce, run]);

  useEffect(() => {
    document.title = `${equipo.jugador_nombre} · ${torneo?.nombre ?? equipo.torneo_id} · PokeHall`;
    return () => {
      document.title = 'PokeHall';
    };
  }, [equipo, torneo]);

  function select(i: number) {
    setSelected(i);
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' }));
  }

  const showdown = exportShowdownTeam(equipo.pokemon);
  const linkable = equipo.jugador_id !== 'oculto';
  return (
    <article className="mx-auto max-w-6xl" aria-labelledby="titulo-registro">
      {/* Inscripción */}
      <header className="text-center">
        <p className="eyebrow text-[var(--brass)]">{t('equipo.registro')}</p>
        <div className="mt-10 flex justify-center">
          <Medal puesto={equipo.puesto} etiqueta={equipo.etiqueta_puesto} size={64} />
        </div>
        <p className="eyebrow mt-4" style={{ color: tone.color }}>
          {equipo.etiqueta_puesto === 'Top 4' ? t('puesto.top4') : t(`puesto.${equipo.puesto}` as 'puesto.1')}
          {equipo.division !== 'masters' && ` · ${t(`division.${equipo.division}` as 'division.senior')}`}
        </p>
        <h1 id="titulo-registro" className="ink mt-2 text-4xl font-semibold sm:text-6xl">
          {equipo.pais && <span className="mr-2 align-middle text-3xl" aria-hidden>{flag(equipo.pais)}</span>}
          {equipo.jugador_nombre}
        </h1>
        <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-[var(--text-muted)]">
          <Link to={`/torneo/${equipo.torneo_id}`} className="link-grow inline-flex items-center gap-1.5 hover:text-[var(--text-strong)]">
            <IconTrophy size={16} /> {torneo?.nombre ?? equipo.torneo_id}
          </Link>
          <span className="inline-flex items-center gap-1.5">
            <IconCalendar size={16} />
            <time dateTime={equipo.fecha}>{formatDate(equipo.fecha, lang, { dateStyle: 'long' })}</time>
          </span>
          <RegChip id={equipo.regulacion} long />
        </p>
        {equipo.descripcion && <p className="mx-auto mt-3 max-w-2xl text-sm italic text-[var(--text-faint)]">“{equipo.descripcion}”</p>}
      </header>

      {/* Escenario de la ceremonia */}
      <section className="relative mt-10 overflow-hidden rounded-[2rem] px-2 pb-6 pt-14 sm:px-6" aria-label={equipo.pokemon.map((p) => p.especie).join(', ')}>
        <div aria-hidden className="absolute inset-0 rounded-[2rem] border border-[var(--border)]" style={{ background: 'radial-gradient(ellipse 80% 70% at 50% 0%, rgb(240 199 90 / 0.10), transparent 70%), linear-gradient(180deg, transparent, rgb(0 0 0 / 0.18))' }} />
        <ol className="relative grid grid-cols-3 gap-x-3 gap-y-10 sm:grid-cols-6">
          {equipo.pokemon.map((p, i) => {
            const shown = i < revealed;
            return (
              <li key={`${p.especie}-${i}`}>
                <Pedestal lit={shown} tone={tone.color} height={40}>
                  <AnimatePresence>
                    {shown && (
                      <motion.button
                        type="button"
                        onClick={() => select(i)}
                        aria-pressed={selected === i}
                        aria-label={`${p.especie}${p.objeto ? ` @ ${p.objeto}` : ''}`}
                        initial={{ opacity: 0, y: -30, scale: 0.6, filter: 'brightness(3)' }}
                        animate={{ opacity: 1, y: 0, scale: 1, filter: 'brightness(1)' }}
                        transition={{ duration: 0.6, ease: EASE }}
                        className={`group relative rounded-2xl p-1 transition ${selected === i ? 'bg-[var(--tint)] ring-2 ring-[var(--accent)]' : 'hover:bg-[var(--hover)]'}`}
                      >
                        <Sprite especie={p.especie} size={96} suelo={0.02} />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </Pedestal>
                <p className={`mt-2 truncate text-center text-xs font-semibold transition-opacity duration-500 sm:text-sm ${shown ? 'opacity-100' : 'opacity-0'}`}>
                  {p.especie}
                </p>
                {p.objeto && (
                  <p className={`truncate text-center text-[11px] text-[var(--text-faint)] transition-opacity duration-500 ${shown ? 'opacity-100' : 'opacity-0'}`}>
                    @ {p.objeto}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
        {/* Destello al completar el registro */}
        <AnimatePresence>
          {flash && (
            <motion.div
              aria-hidden
              className="pointer-events-none absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 0.9, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.9, times: [0, 0.25, 1] }}
              style={{ background: 'radial-gradient(circle at 50% 45%, rgb(255 244 207 / 0.75), rgb(240 199 90 / 0.25) 40%, transparent 70%)' }}
            />
          )}
        </AnimatePresence>
        {!reduce && (
          <button type="button" onClick={() => setRun((r) => r + 1)} className="btn btn-ghost absolute right-3 top-3 !px-2.5 !py-1.5 text-xs">
            <IconReplay size={14} /> <span className="hidden sm:inline">{t('equipo.repetir')}</span>
          </button>
        )}
      </section>

      {/* Acciones */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        <CopyButton text={showdown} label={t('equipo.copiar')} done={t('equipo.copiado')} primary />
        {equipo.pokepaste_url && (
          <a className="btn btn-ghost" href={equipo.pokepaste_url} target="_blank" rel="noreferrer">
            <IconExternal size={16} /> {t('equipo.pokepaste')}
          </a>
        )}
        {equipo.reporte_url && (
          <a className="btn btn-ghost" href={equipo.reporte_url} target="_blank" rel="noreferrer">
            <IconExternal size={16} /> {t('equipo.reporte')}
          </a>
        )}
        {linkable && (
          <Link className="btn btn-ghost" to={`/jugador/${equipo.jugador_id}`}>
            <IconUser size={16} /> {t('equipo.verJugador')}
          </Link>
        )}
        <TeamActions equipo={equipo} torneo={torneo} />
      </div>

      {/* Panel del set */}
      <div ref={panelRef} className="mt-8 scroll-mt-24">
        <AnimatePresence mode="wait">
          {selected !== null ? (
            <SetPanel key={selected} set={equipo.pokemon[selected] as PokemonSet} onClose={() => setSelected(null)} />
          ) : (
            <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center text-sm text-[var(--text-muted)]">
              {t('equipo.selecciona')}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* Datos del registro */}
      <dl className="panel mx-auto mt-10 grid max-w-3xl gap-4 rounded-2xl p-5 text-sm sm:grid-cols-2">
        {equipo.codigo_alquiler && (
          <div>
            <dt className="label">{t('equipo.alquiler')}</dt>
            <dd className="font-mono text-base font-semibold tracking-widest text-[var(--accent-strong)]">{equipo.codigo_alquiler}</dd>
          </div>
        )}
        <div>
          <dt className="label">{t('equipo.fuentes')}</dt>
          <dd className="flex flex-wrap gap-1.5">
            {equipo.fuentes.map((f, i) =>
              f.url ? (
                <a key={i} href={f.url} target="_blank" rel="noreferrer" className="chip hover:border-[var(--border-strong)]">
                  {f.fuente} <IconExternal size={12} />
                </a>
              ) : (
                <span key={i} className="chip">
                  {f.fuente}
                </span>
              ),
            )}
          </dd>
        </div>
      </dl>
    </article>
  );
}
