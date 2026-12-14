import type { Equipo, EquipoRef } from '@pokehall/shared';
import { motion } from 'framer-motion';
import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { flag, formatDate } from '../lib/format';
import { EASE, useTilt } from '../lib/motion';
import { Medal, rankTone } from './Medal';
import { RegChip } from './RegChip';
import { Sprite } from './Sprite';

export interface CardData {
  id: string;
  reg: string;
  torneoId: string;
  torneo: string;
  fecha: string;
  puesto: number;
  etiqueta: string | null;
  jugador: string;
  division: string;
  pais: string | null;
  especies: string[];
  objetos: (string | null)[];
}

export function fromEquipo(e: Equipo, torneoNombre: string): CardData {
  return {
    id: e.id,
    reg: e.regulacion,
    torneoId: e.torneo_id,
    torneo: torneoNombre,
    fecha: e.fecha,
    puesto: e.puesto,
    etiqueta: e.etiqueta_puesto ?? null,
    jugador: e.jugador_nombre,
    division: e.division,
    pais: e.pais ?? null,
    especies: e.pokemon.map((p) => p.especie),
    objetos: e.pokemon.map((p) => p.objeto),
  };
}

export function fromRef(r: EquipoRef): CardData {
  return {
    id: r.id,
    reg: r.r,
    torneoId: r.t,
    torneo: r.tn,
    fecha: r.f,
    puesto: r.p,
    etiqueta: null,
    jugador: r.j,
    division: r.d,
    pais: null,
    especies: r.e,
    objetos: [],
  };
}

export function teamPath(reg: string, id: string) {
  return `/equipo/${reg}/${id}`;
}

/**
 * Tarjeta de equipo: una inscripción del Hall con medalla, filete del metal del puesto y los 6
 * sprites. Se inclina levemente siguiendo al puntero y los sprites "saltan" en cascada.
 */
export function TeamCard({ data, index = 0, showTournament = true }: { data: CardData; index?: number; showTournament?: boolean }) {
  const { t, lang } = useI18n();
  const tone = rankTone(data.puesto);
  const tilt = useTilt(3);
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: Math.min(index, 12) * 0.035, ease: EASE }}
      className="group relative"
    >
      <motion.div style={tilt.style} {...tilt.handlers}>
        <Link
          to={teamPath(data.reg, data.id)}
          aria-label={t('equipo.abrir', { jugador: data.jugador, torneo: data.torneo })}
          className="panel lift relative block overflow-hidden rounded-2xl p-4"
        >
          {/* Filete superior del metal del puesto */}
          <span aria-hidden className="absolute inset-x-0 top-0 h-[2px]" style={{ background: tone.color, opacity: data.puesto === 1 ? 1 : 0.55 }} />
          <div className="flex items-start gap-3">
            <Medal puesto={data.puesto} etiqueta={data.etiqueta} size={36} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[1.2rem] font-semibold leading-tight text-[var(--text-strong)]" title={data.jugador}>
                {data.pais && (
                  <span className="mr-1.5 text-base" aria-hidden>
                    {flag(data.pais)}
                  </span>
                )}
                {data.jugador}
              </p>
              {showTournament && (
                <p className="mt-0.5 truncate text-sm text-[var(--text-muted)]" title={data.torneo}>
                  {data.torneo}
                </p>
              )}
              <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-faint)]">
                <time dateTime={data.fecha} className="num">
                  {formatDate(data.fecha, lang)}
                </time>
                {data.division !== 'masters' && (
                  <>
                    <span aria-hidden>·</span>
                    <span>{t(`division.${data.division}` as 'division.senior')}</span>
                  </>
                )}
              </p>
            </div>
            <RegChip id={data.reg} />
          </div>
          <ul className="mt-4 grid grid-cols-6 gap-1 rounded-xl bg-[var(--surface-sunken)] px-1 pb-1 pt-2" aria-label={data.especies.join(', ')}>
            {data.especies.map((e, i) => (
              <li key={`${e}-${i}`} className="hop grid place-items-center" style={{ '--i': i } as CSSProperties}>
                <span title={data.objetos[i] ? `${e} @ ${data.objetos[i]}` : e}>
                  <Sprite especie={e} size={52} />
                </span>
              </li>
            ))}
          </ul>
        </Link>
      </motion.div>
    </motion.article>
  );
}

export function TeamCardSkeleton() {
  return <div className="skeleton h-[168px]" />;
}
