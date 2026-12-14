/**
 * Emblema original de PokeHall: un arco de salón de honor con columnas y un trofeo
 * bajo un destello. Sin elementos oficiales de la franquicia.
 */
export function LogoMark({ size = 36, title = 'PokeHall' }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={title}>
      <defs>
        <linearGradient id="lg-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1c2" />
          <stop offset="0.45" stopColor="#f0c75a" />
          <stop offset="1" stopColor="#9a6c12" />
        </linearGradient>
        <radialGradient id="lg-glow" cx="0.5" cy="0.35" r="0.6">
          <stop offset="0" stopColor="#ffe9a8" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ffe9a8" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="30" r="28" fill="url(#lg-glow)" />
      {/* Arco */}
      <path d="M10 56V26a22 22 0 0 1 44 0v30" fill="none" stroke="url(#lg-gold)" strokeWidth="3.5" />
      {/* Columnas */}
      <path d="M15 56V30M49 56V30" stroke="url(#lg-gold)" strokeWidth="2" opacity="0.8" />
      <path d="M6 58h52" stroke="url(#lg-gold)" strokeWidth="3.5" strokeLinecap="round" />
      {/* Trofeo */}
      <path d="M24 24h16v6a8 8 0 0 1-16 0v-6Z" fill="url(#lg-gold)" />
      <path d="M24 26h-4a4 4 0 0 0 4 5M40 26h4a4 4 0 0 1-4 5" fill="none" stroke="url(#lg-gold)" strokeWidth="2" />
      <path d="M32 38v6M26 50h12l-2-6h-8l-2 6Z" fill="url(#lg-gold)" stroke="url(#lg-gold)" strokeWidth="1.5" strokeLinejoin="round" />
      {/* Destello */}
      <path d="M32 9l1.6 4.4L38 15l-4.4 1.6L32 21l-1.6-4.4L26 15l4.4-1.6Z" fill="#fff4cf" />
    </svg>
  );
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span className={`font-display text-xl font-bold tracking-[0.08em] gold-text ${className}`}>PokeHall</span>
  );
}
