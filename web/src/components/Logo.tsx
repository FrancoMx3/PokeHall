/**
 * Emblema original de PokeHall: un portal de salón de honor (arco en vino) con un monograma
 * "H" formado por dos columnas, una clave de bóveda en latón y un peldaño de mármol.
 * Colores planos, sin brillos; sin elementos oficiales de la franquicia.
 */
export const LOGO_COLORS = { vino: '#82213a', laton: '#dcc38c', marfil: '#f4eadb' } as const;

export function LogoMark({ size = 36, title = 'PokeHall' }: { size?: number; title?: string }) {
  const { vino, laton, marfil } = LOGO_COLORS;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={title}>
      {/* Portal */}
      <path d="M11 57V27.5C11 15.6 20.4 6 32 6s21 9.6 21 21.5V57Z" fill={vino} />
      <path d="M15.5 57V28c0-9.4 7.4-17.2 16.5-17.2S48.5 18.6 48.5 28V57" fill="none" stroke={laton} strokeWidth="1.1" opacity="0.9" />
      {/* Columnas con capitel y basa: la "H" */}
      <g fill={marfil}>
        <rect x="19.5" y="24" width="8.5" height="2.2" rx="0.4" />
        <rect x="21" y="26.2" width="5.5" height="22.6" />
        <rect x="19.5" y="48.8" width="8.5" height="2.2" rx="0.4" />
        <rect x="36" y="24" width="8.5" height="2.2" rx="0.4" />
        <rect x="37.5" y="26.2" width="5.5" height="22.6" />
        <rect x="36" y="48.8" width="8.5" height="2.2" rx="0.4" />
        <rect x="26.5" y="35.6" width="11" height="3" />
      </g>
      {/* Clave de bóveda */}
      <path d="M32 13.2l1.25 3.05 3.05 1.25-3.05 1.25L32 21.8l-1.25-3.05-3.05-1.25 3.05-1.25Z" fill={laton} />
      {/* Peldaño */}
      <rect x="7" y="56.2" width="50" height="3.2" rx="1" fill={laton} />
    </svg>
  );
}

/** Logotipo tipográfico: "Poke" recto y "Hall" en cursiva vino. */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-display text-[1.55rem] font-semibold leading-none tracking-[-0.01em] text-[var(--text-strong)] ${className}`}>
      Poke<span className="font-medium italic text-[var(--accent)]">Hall</span>
    </span>
  );
}
