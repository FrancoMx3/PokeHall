import { useState } from 'react';
import { spriteFor, useDex } from '../lib/dex';

/**
 * Sprite de Pokémon con cadena de respaldo: animado (Showdown) → estático → silueta propia.
 * Los sprites se descargan al repo, así que no hay peticiones a terceros desde el navegador.
 */
export function Sprite(props: SpriteProps) {
  // La clave reinicia la cadena de respaldo cuando cambia la especie.
  return <SpriteInner key={props.especie} {...props} />;
}

interface SpriteProps {
  especie: string;
  size?: number;
  animated?: boolean;
  className?: string;
}

function SpriteInner({
  especie,
  size = 64,
  animated = true,
  className = '',
}: {
  especie: string;
  size?: number;
  animated?: boolean;
  className?: string;
}) {
  const dex = useDex();
  const { animated: ani, still } = spriteFor(dex, especie);
  const sources = [animated ? ani : null, still].filter((s): s is string => Boolean(s));
  const [index, setIndex] = useState(0);
  const src = sources[index];
  if (!dex) return <span className={`skeleton inline-block ${className}`} style={{ width: size, height: size }} />;
  if (!src) return <Silhouette especie={especie} size={size} className={className} />;
  return (
    <img
      src={src}
      alt={especie}
      title={especie}
      loading="lazy"
      decoding="async"
      onError={() => setIndex((i) => i + 1)}
      className={`object-contain ${src.endsWith('.png') ? 'sprite-static' : ''} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

function Silhouette({ especie, size, className }: { especie: string; size: number; className: string }) {
  return (
    <span
      role="img"
      aria-label={especie}
      title={especie}
      className={`inline-grid place-items-center rounded-full border border-dashed border-[var(--border-strong)] text-[var(--text-faint)] ${className}`}
      style={{ width: size * 0.8, height: size * 0.8, margin: size * 0.1 }}
    >
      <span className="eyebrow" style={{ fontSize: Math.max(9, size * 0.16) }}>
        {especie.slice(0, 3).toUpperCase()}
      </span>
    </span>
  );
}
