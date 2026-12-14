import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { formatDate } from '../lib/format';
import { IconChevron } from './Icons';
import { RegChip } from './RegChip';
import { Sprite } from './Sprite';

/** Fila de torneo reutilizable (portada y listado de torneos). */
export function TournamentRow({
  id,
  fecha,
  nombre,
  reg,
  campeon,
  especies,
  extra,
}: {
  id: string;
  fecha: string;
  nombre: string;
  reg: string;
  campeon?: string;
  especies?: string[];
  extra?: ReactNode;
}) {
  const { t, lang } = useI18n();
  return (
    <Link to={`/torneo/${id}`} className="group flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-[var(--hover)]">
      <time dateTime={fecha} className="num w-24 shrink-0 text-xs text-[var(--text-faint)]">
        {formatDate(fecha, lang)}
      </time>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-medium text-[var(--text-strong)]">{nombre}</span>
          <RegChip id={reg} />
        </span>
        {(campeon || extra) && (
          <span className="block truncate text-xs text-[var(--text-muted)]">
            {campeon && `${t('torneos.campeon')}: ${campeon}`}
            {extra}
          </span>
        )}
      </span>
      <span className="hidden gap-0.5 sm:flex">
        {especies?.map((e, i) => (
          <span key={`${e}-${i}`} className="hop" style={{ '--i': i } as CSSProperties}>
            <Sprite especie={e} size={34} animated={false} />
          </span>
        ))}
      </span>
      <IconChevron size={16} className="nudge shrink-0 text-[var(--text-faint)]" />
    </Link>
  );
}
