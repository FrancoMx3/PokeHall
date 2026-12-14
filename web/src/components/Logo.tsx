/**
 * Emblema original de PokeHall: una Poké Ball de gala. Mitad superior en vino con una corona
 * recortada (el salón de la fama), mitad inferior marfil, banda y botón central con anillo de latón.
 * Colores planos, sin brillos ni degradados.
 */
export const LOGO_COLORS = { vino: '#82213a', laton: '#d9bd7e', marfil: '#f4eadb', tinta: '#1d1416' } as const;

export function LogoMark({ size = 36, title = 'PokeHall' }: { size?: number; title?: string }) {
  const { vino, laton, marfil, tinta } = LOGO_COLORS;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={title}>
      {/* Contorno */}
      <circle cx="32" cy="32" r="30" fill={tinta} />
      {/* Mitad superior (vino) y mitad inferior (marfil) */}
      <path d="M5 32a27 27 0 0 1 54 0Z" fill={vino} />
      <path d="M5 32a27 27 0 0 0 54 0Z" fill={marfil} />
      {/* Corona: tres puntas sobre una base, en latón */}
      <path d="M22 25.5 20.4 15.2l6.2 4.9L32 12l5.4 8.1 6.2-4.9L42 25.5Z" fill={laton} />
      <circle cx="20.3" cy="14.6" r="1.6" fill={laton} />
      <circle cx="32" cy="11.4" r="1.6" fill={laton} />
      <circle cx="43.7" cy="14.6" r="1.6" fill={laton} />
      {/* Banda */}
      <rect x="4" y="29" width="56" height="6" fill={tinta} />
      {/* Botón central */}
      <circle cx="32" cy="32" r="9.2" fill={tinta} />
      <circle cx="32" cy="32" r="6.2" fill={marfil} />
      <circle cx="32" cy="32" r="6.2" fill="none" stroke={laton} strokeWidth="1.2" />
    </svg>
  );
}

/** Logotipo tipográfico: "Poke" en tinta y "Hall" en vino. */
export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-display text-[1.5rem] font-semibold leading-none tracking-[-0.02em] text-[var(--text-strong)] ${className}`}>
      Poke<span className="text-[var(--accent)]">Hall</span>
    </span>
  );
}

/**
 * Silueta de Poké Ball en línea fina para fondos (portada, estados vacíos). Decorativa: va siempre
 * DETRÁS del contenido (quien la use debe darle -z-10 dentro de un contenedor `isolate`).
 */
export function BallOutline({ size = 520, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className={className} fill="none" stroke="currentColor">
      <circle cx="50" cy="50" r="48" strokeWidth="0.5" />
      <circle cx="50" cy="50" r="41" strokeWidth="0.25" strokeDasharray="0.6 1.8" />
      <path d="M2 50h33M65 50h33" strokeWidth="0.5" />
      <circle cx="50" cy="50" r="15" strokeWidth="0.5" />
      <circle cx="50" cy="50" r="9" strokeWidth="0.5" />
    </svg>
  );
}
