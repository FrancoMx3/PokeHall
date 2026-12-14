import type { SpriteGeom } from '@pokehall/shared';
import { useState, type CSSProperties } from 'react';
import { spriteFor, useDex } from '../lib/dex';
import { spriteLayout } from '../lib/sprite-layout';

/**
 * Sprite de Pokémon con cadena de respaldo: animado (Showdown) → estático → silueta propia.
 * Los sprites se descargan al repo, así que no hay peticiones a terceros desde el navegador.
 *
 * Con la geometría que calcula el recolector (caja de píxeles visibles y número de fotogramas):
 * - se encuadra el Pokémon por lo que se VE, no por el lienzo (cada imagen trae márgenes distintos);
 * - con `suelo` sus pies se apoyan a esa altura del recuadro (plataformas, plintos); sin él, se centra;
 * - solo se reproducen los fotogramas disponibles de Showdown.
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
  /** Altura de los pies sobre el borde inferior, en fracción del tamaño (0.1 = 10 %). */
  suelo?: number;
}

function SpriteInner({ especie, size = 64, animated = true, className = '', suelo }: SpriteProps) {
  const dex = useDex();
  const sp = spriteFor(dex, especie);
  const sources: { src: string; geom: SpriteGeom | null }[] = [];
  if (animated && sp.animated) sources.push({ src: sp.animated, geom: sp.animatedGeom });
  if (!animated && sp.animated && sp.animatedGeom?.[6] === 1)
    sources.push({ src: sp.animated, geom: sp.animatedGeom });
  if (sp.still) sources.push({ src: sp.still, geom: sp.stillGeom });
  const [index, setIndex] = useState(0);
  const actual = sources[index];
  if (!dex)
    return (
      <span
        className={`skeleton inline-block ${className}`}
        style={{ width: size, height: size }}
      />
    );
  if (!actual) return <Silhouette especie={especie} size={size} className={className} />;
  const { src, geom } = actual;
  // Solo el pixel art de gen5 se escala sin suavizado (la ilustración dex/ y los GIF, no).
  const pixel = /(^|\/)gen5\//.test(src) ? 'sprite-static' : '';
  const img = {
    src,
    alt: especie,
    title: especie,
    loading: 'lazy' as const,
    decoding: 'async' as const,
    draggable: false,
    onError: () => setIndex((i) => i + 1),
  };
  if (!geom) {
    // Datos antiguos sin geometría: comportamiento anterior (lienzo ajustado al recuadro).
    return (
      <img
        {...img}
        className={`object-contain ${pixel} ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  const l = spriteLayout(geom, size, suelo);
  const style: CSSProperties = {
    position: 'absolute',
    left: l.left,
    top: l.top,
    width: l.width,
    height: l.height,
    maxWidth: 'none',
    transformOrigin: l.origin,
  };
  return (
    <span
      className={`relative inline-block shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <img {...img} className={pixel} style={style} />
    </span>
  );
}

function Silhouette({
  especie,
  size,
  className,
}: {
  especie: string;
  size: number;
  className: string;
}) {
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
