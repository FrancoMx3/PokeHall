import { useI18n } from '../i18n';
import { Crown } from './Icons';

/** Estilo por puesto: 1º oro con corona, 2º plata, 3º–4º bronce, 5º sobrio. */
export function rankTone(puesto: number) {
  if (puesto === 1)
    return {
      ring: 'from-[#fff1c2] via-[#f0c75a] to-[#9a6c12]',
      text: 'text-[#1a1305]',
      border: 'border-gold-400/70',
      glow: 'shadow-[0_0_30px_-6px_rgb(240_199_90/0.55)]',
      color: '#f0c75a',
    };
  if (puesto === 2)
    return {
      ring: 'from-[#ffffff] via-[#cfd6e2] to-[#7d8798]',
      text: 'text-[#141821]',
      border: 'border-[#cfd6e2]/50',
      glow: 'shadow-[0_0_22px_-8px_rgb(207_214_226/0.5)]',
      color: '#cfd6e2',
    };
  if (puesto <= 4)
    return {
      ring: 'from-[#f5c79a] via-[#d08a4c] to-[#7a4a22]',
      text: 'text-[#1e1208]',
      border: 'border-[#d08a4c]/45',
      glow: 'shadow-[0_0_18px_-8px_rgb(208_138_76/0.45)]',
      color: '#d08a4c',
    };
  return {
    ring: 'from-[#c4ccda] via-[#8995ab] to-[#4d566a]',
    text: 'text-[#0d1018]',
    border: 'border-[#8995ab]/35',
    glow: '',
    color: '#8995ab',
  };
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
  const label = etiqueta === 'Top 4' ? t('puesto.top4') : t(`puesto.${puesto}` as 'puesto.1');
  return (
    <span className="inline-flex items-center gap-2" title={label}>
      <span className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
        {puesto === 1 && (
          <Crown size={Math.round(size * 0.55)} className="absolute -top-[42%] left-1/2 -translate-x-1/2 drop-shadow" />
        )}
        <span
          className={`grid h-full w-full place-items-center rounded-full bg-gradient-to-b ${tone.ring} ${tone.glow} ring-1 ring-black/20`}
        >
          <span className={`pixel ${tone.text}`} style={{ fontSize: size * 0.34 }}>
            {etiqueta === 'Top 4' ? 'T4' : puesto}
          </span>
        </span>
        <span className="sr-only">{label}</span>
      </span>
      {showLabel && <span className="text-sm font-semibold" style={{ color: tone.color }}>{label}</span>}
    </span>
  );
}
