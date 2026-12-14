import type { Equipo, EquipoRef } from '@pokehall/shared';
import { motion } from 'framer-motion';
import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { flag, formatDate } from '../lib/format';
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

/** Tarjeta de equipo: una "inscripción de honor" con medalla según el puesto y los 6 sprites. */
export function TeamCard({ data, index = 0, showTournament = true }: { data: CardData; index?: number; showTournament?: boolean }) {
  const { t, lang } = useI18n();
  const tone = rankTone(data.puesto);
  const champion = data.puesto === 1;
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: Math.min(index, 12) * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="group relative"
    >
      <Link
        to={teamPath(data.reg, data.id)}
        aria-label={t('equipo.abrir', { jugador: data.jugador, torneo: data.torneo })}
        className={`marble relative block overflow-hidden rounded-2xl border p-4 transition duration-300 hover:-translate-y-1 ${tone.border} ${champion ? tone.glow : ''}`}
      >
        {champion && (
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-60"
            style={{ background: 'radial-gradient(ellipse 70% 50% at 50% 0%, rgb(240 199 90 / 0.18), transparent 70%)' }}
          />
        )}
        <div className="relative flex items-start gap-3">
          <Medal puesto={data.puesto} etiqueta={data.etiqueta} size={38} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base font-semibold" title={data.jugador}>
              {data.pais && <span className="mr-1.5" aria-hidden>{flag(data.pais)}</span>}
              {data.jugador}
            </p>
            {showTournament && (
              <p className="truncate text-sm text-[var(--text-muted)]" title={data.torneo}>
                {data.torneo}
              </p>
            )}
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-faint)]">
              <time dateTime={data.fecha}>{formatDate(data.fecha, lang)}</time>
              <RegChip id={data.reg} />
              {data.division !== 'masters' && <span>{t(`division.${data.division}` as 'division.senior')}</span>}
            </p>
          </div>
        </div>
        <div className="gold-rule relative my-3 opacity-60" />
        <ul className="relative grid grid-cols-6 gap-1" aria-label={data.especies.join(', ')}>
          {data.especies.map((e, i) => (
            <li key={`${e}-${i}`} className="flex flex-col items-center">
              <span
                title={data.objetos[i] ? `${e} @ ${data.objetos[i]}` : e}
                className="grid aspect-square w-full place-items-center rounded-xl bg-[radial-gradient(circle_at_50%_70%,rgb(212_166_42/0.12),transparent_70%)] transition group-hover:bg-[radial-gradient(circle_at_50%_70%,rgb(212_166_42/0.22),transparent_70%)]">
                <Sprite especie={e} size={52} />
              </span>
            </li>
          ))}
        </ul>
      </Link>
    </motion.article>
  );
}

export function TeamCardSkeleton() {
  return <div className="skeleton h-[170px]" />;
}
