import type { ReactNode } from 'react';

/**
 * Plinto de piedra con filete metálico: el Pokémon se apoya encima y proyecta una sombra suave.
 * `lit` resalta el filete (p. ej. durante la ceremonia de un equipo). Arte 100 % CSS.
 */
export function Pedestal({
  children,
  lit = true,
  tone = 'var(--brass)',
  height = 28,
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
      <div className="relative z-10 flex min-h-[64px] items-end justify-center">{children}</div>
      <div aria-hidden className="relative -mt-1.5 w-full">
        <div className="mx-auto h-2 w-[70%] rounded-[50%] bg-black/35 blur-[3px]" />
        <div
          className="mx-auto -mt-1 w-[82%] rounded-t-[3px] border-t-2 transition-[border-color,opacity] duration-700"
          style={{
            height,
            borderColor: lit ? tone : 'var(--border-strong)',
            background: 'linear-gradient(180deg, var(--surface-strong), var(--surface-sunken))',
          }}
        />
      </div>
    </div>
  );
}
