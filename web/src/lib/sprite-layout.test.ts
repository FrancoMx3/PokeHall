import { describe, expect, it } from 'vitest';
import { spriteLayout } from './sprite-layout';

describe('encuadre de sprites', () => {
  // Raichu-Mega-Y (Showdown): lienzo 89×90, visible en (0, 9) con 87×79.
  const raichu: [number, number, number, number, number, number, number] = [
    89, 90, 0, 9, 87, 79, 1,
  ];

  it('apoya los pies a la altura del suelo y centra lo visible en horizontal', () => {
    const l = spriteLayout(raichu, 100, 0.1);
    const k = l.width / 89;
    // Borde inferior visible = top + (9 + 79)·k = 90 (10 % sobre el fondo).
    expect(l.top + 88 * k).toBeCloseTo(90, 1);
    // Centro visible = left + (0 + 87/2)·k = 50.
    expect(l.left + 43.5 * k).toBeCloseTo(50, 1);
  });

  it('sin suelo, centra lo visible en los dos ejes y no se sale del recuadro', () => {
    const l = spriteLayout(raichu, 100);
    const k = l.width / 89;
    expect(l.top + (9 + 79 / 2) * k).toBeCloseTo(50, 1);
    expect(87 * k).toBeLessThanOrEqual(100);
    expect(79 * k).toBeLessThanOrEqual(100);
  });

  it('un sprite muy ancho (Salamence-Mega) se limita por el ancho', () => {
    const l = spriteLayout([217, 71, 0, 0, 217, 71, 59], 100, 0.1);
    expect(l.width).toBeCloseTo(94, 0);
  });

  it('el origen de la animación está en los pies', () => {
    expect(spriteLayout(raichu, 100, 0.1).origin).toBe('48.88% 97.78%');
  });
});
