import type { SpriteGeom } from '@pokehall/shared';

/** Fracción del recuadro que puede ocupar el Pokémon (deja aire para la sombra y el salto). */
const LLENADO = 0.94;

export interface SpriteLayout {
  left: number;
  top: number;
  width: number;
  height: number;
  /** transform-origin: los pies del Pokémon, para que la animación de reposo no lo despegue del suelo. */
  origin: string;
}

/**
 * Coloca una imagen de lienzo W×H cuya parte visible es (x, y, w, h) dentro de un recuadro de `size`:
 * escala para que lo VISIBLE quepa, lo centra en horizontal y, con `suelo`, apoya su borde inferior a
 * esa altura (fracción de `size`); sin `suelo`, lo centra también en vertical.
 */
export function spriteLayout(geom: SpriteGeom, size: number, suelo?: number): SpriteLayout {
  const [W, H, x, y, w, h] = geom;
  const altoUtil =
    suelo === undefined ? size * LLENADO : size * (1 - suelo) - (size * (1 - LLENADO)) / 2;
  const k = Math.min((size * LLENADO) / w, altoUtil / h);
  const left = size / 2 - (x + w / 2) * k;
  const top = suelo === undefined ? size / 2 - (y + h / 2) * k : size * (1 - suelo) - (y + h) * k;
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    left: r(left),
    top: r(top),
    width: r(W * k),
    height: r(H * k),
    origin: `${r(((x + w / 2) / W) * 100)}% ${r(((y + h) / H) * 100)}%`,
  };
}
