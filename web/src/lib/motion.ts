import { useMotionValue, useReducedMotion, useSpring, useTransform, type MotionStyle } from 'framer-motion';
import type { PointerEvent } from 'react';

/** Curva "ceremonia": arranque rápido y frenado largo. */
export const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Inclinación 3D sutil que sigue al puntero (máx. `max` grados). Solo transforma, así que no
 * provoca reflujo; se desactiva con prefers-reduced-motion y en pantallas táctiles.
 */
export function useTilt(max = 4) {
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spring = { stiffness: 220, damping: 22, mass: 0.6 };
  const rotateX = useSpring(useTransform(py, [0, 1], [max, -max]), spring);
  const rotateY = useSpring(useTransform(px, [0, 1], [-max, max]), spring);
  if (reduce) return { style: {} as MotionStyle, handlers: {} };
  return {
    style: { rotateX, rotateY, transformPerspective: 900 } as MotionStyle,
    handlers: {
      onPointerMove(e: PointerEvent<HTMLElement>) {
        if (e.pointerType !== 'mouse') return;
        const r = e.currentTarget.getBoundingClientRect();
        px.set((e.clientX - r.left) / r.width);
        py.set((e.clientY - r.top) / r.height);
      },
      onPointerLeave() {
        px.set(0.5);
        py.set(0.5);
      },
    },
  };
}
