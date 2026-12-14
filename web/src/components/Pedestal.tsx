import type { ReactNode } from 'react';

/**
 * Pedestal iluminado: haz de luz cenital, el contenido encima y una base de mármol con
 * filo dorado. Arte 100 % CSS.
 */
export function Pedestal({
  children,
  lit = true,
  tone = '#f0c75a',
  height = 34,
  className = '',
}: {
  children: ReactNode;
  lit?: boolean;
  tone?: string;
  height?: number;
  className?: string;
}) {
  return (
    <div className={`relative flex flex-col items-center ${className}`}>
      {/* Haz de luz */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-10 bottom-6 left-1/2 w-[120%] -translate-x-1/2 transition-opacity duration-700"
        style={{
          opacity: lit ? 1 : 0,
          background: `linear-gradient(180deg, transparent 0%, color-mix(in srgb, ${tone} 22%, transparent) 70%, transparent 100%)`,
          clipPath: 'polygon(38% 0, 62% 0, 100% 100%, 0 100%)',
          filter: 'blur(4px)',
        }}
      />
      <div className="relative z-10 flex min-h-[64px] items-end justify-center">{children}</div>
      {/* Base del pedestal */}
      <div aria-hidden className="relative z-0 -mt-2 w-full">
        <div
          className="mx-auto h-3 w-[88%] rounded-[50%]"
          style={{
            background: `radial-gradient(ellipse at center, color-mix(in srgb, ${tone} ${lit ? 55 : 15}%, transparent), transparent 70%)`,
          }}
        />
        <div
          className="mx-auto w-[80%] rounded-t-md border-t-2"
          style={{
            height,
            borderColor: tone,
            background:
              'linear-gradient(90deg, rgb(255 255 255 / 0.03), rgb(255 255 255 / 0.10) 50%, rgb(255 255 255 / 0.03)), linear-gradient(180deg, var(--surface-strong), var(--bg-elev))',
            boxShadow: '0 10px 30px -12px rgb(0 0 0 / 0.6)',
          }}
        />
      </div>
    </div>
  );
}
