import type { SVGProps } from 'react';

/** Iconos propios (trazos simples) para no depender de librerías ni de logos oficiales. */
type P = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 18, ...rest }: P) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    ...rest,
  };
}

export const IconSearch = (p: P) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);
export const IconSun = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);
export const IconMoon = (p: P) => (
  <svg {...base(p)}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </svg>
);
export const IconGlobe = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
  </svg>
);
export const IconCopy = (p: P) => (
  <svg {...base(p)}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V5a2 2 0 0 1 2-2h8" />
  </svg>
);
export const IconCheck = (p: P) => (
  <svg {...base(p)}>
    <path d="m5 12 5 5L20 7" />
  </svg>
);
export const IconMenu = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);
export const IconClose = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
);
export const IconExternal = (p: P) => (
  <svg {...base(p)}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </svg>
);
export const IconFilter = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 5h16l-6 8v5l-4 2v-7L4 5Z" />
  </svg>
);
export const IconLink = (p: P) => (
  <svg {...base(p)}>
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  </svg>
);
export const IconScale = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7ZM19 7l-3 7a3 3 0 0 0 6 0l-3-7Z" />
  </svg>
);
export const IconImage = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <circle cx="9" cy="10" r="2" />
    <path d="m21 16-5-5-9 9" />
  </svg>
);
export const IconReplay = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);
export const IconChevron = (p: P) => (
  <svg {...base(p)}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);
export const IconUser = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 21a8 8 0 0 1 16 0" />
  </svg>
);
export const IconCalendar = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="5" width="18" height="16" rx="2" />
    <path d="M3 10h18M8 3v4M16 3v4" />
  </svg>
);
export const IconTrophy = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6v4H9z" />
  </svg>
);
export const IconChart = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
  </svg>
);

/** Corona del campeón (relleno dorado). */
export function Crown({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className={className}>
      <defs>
        <linearGradient id="crown-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff1c2" />
          <stop offset="0.5" stopColor="#f0c75a" />
          <stop offset="1" stopColor="#a87a12" />
        </linearGradient>
      </defs>
      <path d="M3 18 2 7l5.5 4L12 4l4.5 7L22 7l-1 11H3Z" fill="url(#crown-g)" stroke="#7a5510" strokeWidth="0.8" />
      <rect x="3" y="18.5" width="18" height="2.5" rx="1" fill="url(#crown-g)" />
    </svg>
  );
}

/** Rama de laurel (se refleja para formar la corona de laurel). */
export function Laurel({ size = 40, flip = false, color = 'currentColor' }: { size?: number; flip?: boolean; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden style={{ transform: flip ? 'scaleX(-1)' : undefined }}>
      <path d="M30 36C18 32 10 22 12 6" fill="none" stroke={color} strokeWidth="1.4" />
      {[8, 13, 18, 23, 28].map((y, i) => (
        <g key={y} fill={color} opacity={0.9 - i * 0.08}>
          <ellipse cx={12 + i * 1.6} cy={y} rx="2.2" ry="4.6" transform={`rotate(-35 ${12 + i * 1.6} ${y})`} />
          <ellipse cx={17 + i * 2.2} cy={y + 3} rx="2" ry="4.2" transform={`rotate(55 ${17 + i * 2.2} ${y + 3})`} />
        </g>
      ))}
    </svg>
  );
}

/** Iconos genéricos de redes (siluetas simples, no logos oficiales). */
export function SocialIcon({ kind, size = 18 }: { kind: 'twitter' | 'youtube' | 'twitch' | 'bluesky'; size?: number }) {
  const b = base({ size });
  switch (kind) {
    case 'twitter':
      return (
        <svg {...b}>
          <path d="M4 4l16 16M20 4 4 20" />
        </svg>
      );
    case 'youtube':
      return (
        <svg {...b}>
          <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
          <path d="m10 9 5 3-5 3V9Z" fill="currentColor" />
        </svg>
      );
    case 'twitch':
      return (
        <svg {...b}>
          <path d="M4 3h16v11l-5 5h-4l-3 3v-3H4V3Z" />
          <path d="M11 8v4M15 8v4" />
        </svg>
      );
    case 'bluesky':
      return (
        <svg {...b}>
          <path d="M12 11c-2-4-6-7-8-6s1 7 4 8c-3 1-3 4 0 5s4-3 4-7c0 4 1 8 4 7s3-4 0-5c3-1 6-7 4-8s-6 2-8 6Z" />
        </svg>
      );
  }
}
