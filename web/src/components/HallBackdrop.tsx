import { useReducedMotion } from 'framer-motion';
import { useMemo } from 'react';

/**
 * Ambiente del salón: columnas laterales, haces de luz cenitales y destellos dorados.
 * Todo es CSS/SVG propio, decorativo (aria-hidden) y se detiene con prefers-reduced-motion.
 */
export function HallBackdrop() {
  const reduce = useReducedMotion();
  const sparkles = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        left: `${(i * 37 + 11) % 100}%`,
        top: `${(i * 53 + 7) % 70}%`,
        delay: `${(i * 0.73) % 5}s`,
        duration: `${4 + (i % 4)}s`,
        size: 2 + (i % 3),
      })),
    [],
  );
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {/* Haces de luz */}
      {[
        { left: '18%', rot: '-14deg', w: 180, delay: '0s' },
        { left: '50%', rot: '0deg', w: 260, delay: '1.5s' },
        { left: '80%', rot: '13deg', w: 170, delay: '3s' },
      ].map((b) => (
        <div
          key={b.left}
          className="absolute -top-24 h-[85vh] origin-top"
          style={
            {
              left: b.left,
              width: b.w,
              marginLeft: -b.w / 2,
              '--rot': b.rot,
              transform: `rotate(${b.rot})`,
              background: 'linear-gradient(180deg, var(--beam) 0%, transparent 85%)',
              clipPath: 'polygon(42% 0, 58% 0, 100% 100%, 0 100%)',
              filter: 'blur(6px)',
              animation: reduce ? undefined : `beam-sway 14s ease-in-out ${b.delay} infinite`,
            } as React.CSSProperties
          }
        />
      ))}
      {/* Columnas */}
      <Column className="left-0 hidden lg:block" />
      <Column className="right-0 hidden lg:block" />
      {/* Destellos */}
      {!reduce &&
        sparkles.map((s, i) => (
          <span
            key={i}
            className="absolute rounded-full"
            style={{
              left: s.left,
              top: s.top,
              width: s.size,
              height: s.size,
              background: 'radial-gradient(circle, #fff6d5 0%, #f0c75a 60%, transparent 70%)',
              boxShadow: '0 0 8px 2px rgb(240 199 90 / 0.35)',
              opacity: 0,
              animation: `twinkle ${s.duration} ease-in-out ${s.delay} infinite`,
            }}
          />
        ))}
      {/* Suelo pulido */}
      <div
        className="absolute inset-x-0 bottom-0 h-48"
        style={{ background: 'linear-gradient(0deg, rgb(212 166 42 / 0.05), transparent)' }}
      />
    </div>
  );
}

function Column({ className }: { className: string }) {
  return (
    <svg className={`absolute top-0 h-full w-24 opacity-[0.22] ${className}`} viewBox="0 0 96 800" preserveAspectRatio="none">
      <defs>
        <linearGradient id="col-g" x1="0" x2="1">
          <stop offset="0" stopColor="#3a3220" />
          <stop offset="0.5" stopColor="#c9a24a" />
          <stop offset="1" stopColor="#3a3220" />
        </linearGradient>
      </defs>
      <rect x="8" y="0" width="80" height="26" fill="url(#col-g)" />
      <rect x="16" y="26" width="64" height="748" fill="url(#col-g)" opacity="0.55" />
      {[26, 38, 50, 62, 74].map((x) => (
        <line key={x} x1={x - 4} y1="30" x2={x - 4} y2="770" stroke="#000" strokeOpacity="0.25" strokeWidth="2" />
      ))}
      <rect x="8" y="774" width="80" height="26" fill="url(#col-g)" />
    </svg>
  );
}
