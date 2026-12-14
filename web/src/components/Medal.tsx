import { useI18n } from '../i18n';
import { Crown } from './Icons';

export interface RankTone {
  /** Color del metal (disco, filetes). */
  color: string;
  /** Tinta legible sobre el metal. */
  ink: string;
}

/** Metal por puesto: 1.º oro viejo, 2.º plata, 3.º–4.º bronce, 5.º piedra. Todos mates. */
export function rankTone(puesto: number): RankTone {
  if (puesto === 1) return { color: 'var(--color-medal-gold)', ink: '#2a1d08' };
  if (puesto === 2) return { color: 'var(--color-medal-silver)', ink: '#1d1f23' };
  if (puesto <= 4) return { color: 'var(--color-medal-bronze)', ink: '#2a160b' };
  return { color: 'var(--color-medal-plain)', ink: '#f4ede4' };
}

export function Medal({
  puesto,
  etiqueta,
  size = 40,
  showLabel = false,
}: {
  puesto: number;
  etiqueta?: string | null;
  size?: number;
  showLabel?: boolean;
}) {
  const { t } = useI18n();
  const tone = rankTone(puesto);
  const top4 = etiqueta === 'Top 4';
  const label = top4 ? t('puesto.top4') : t(`puesto.${puesto}` as 'puesto.1');
  return (
    <span className="inline-flex items-center gap-2" title={label}>
      <span className="relative inline-grid shrink-0 place-items-center" style={{ width: size, height: size }}>
        {puesto === 1 && (
          <Crown size={Math.round(size * 0.46)} className="absolute -top-[34%] left-1/2 -translate-x-1/2 text-[var(--color-medal-gold)]" />
        )}
        <span className="grid h-full w-full place-items-center rounded-full" style={{ background: tone.color }}>
          {/* Filete interior grabado */}
          <span aria-hidden className="absolute inset-[3px] rounded-full border border-black/20" />
          <span className="num font-display font-bold leading-none" style={{ color: tone.ink, fontSize: size * (top4 ? 0.36 : 0.5) }}>
            {top4 ? 'T4' : puesto}
          </span>
        </span>
        <span className="sr-only">{label}</span>
      </span>
      {showLabel && (
        <span className="eyebrow" style={{ color: tone.color }}>
          {label}
        </span>
      )}
    </span>
  );
}
