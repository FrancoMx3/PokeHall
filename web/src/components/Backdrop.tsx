import type { Manifest } from '@pokehall/shared';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { useEffect, useMemo, type CSSProperties } from 'react';
import { useLocation } from 'react-router';
import { sceneFor, silhouettePool, silhouettesFor, type Hueco } from '../lib/backdrop';
import { useData } from '../lib/data';
import { spriteFor, useDex } from '../lib/dex';
import { EASE } from '../lib/motion';
import { BallOutline } from './Logo';

/**
 * Fondo vivo de toda la web, fijo detrás del contenido:
 * 1. Un degradado suave (vino en oscuro, beige en claro).
 * 2. Una gran Poké Ball de línea fina que gira muy despacio y se desliza a otra posición al cambiar de
 *    sección.
 * 3. Siluetas de los Pokémon del meta vigente, que entran y salen con cada sección.
 * Con desplazamiento y puntero hay un paralaje leve (capas a distinta profundidad). Todo es
 * decorativo: aria-hidden, sin eventos de puntero, solo transform/opacity y sin movimiento si el
 * sistema pide reducirlo.
 */
export function Backdrop() {
  const { pathname } = useLocation();
  const reduce = useReducedMotion() ?? false;
  const escena = sceneFor(pathname);
  const manifest = useData<Manifest>('manifest.json').data;
  const pool = useMemo(() => silhouettePool(manifest), [manifest]);
  const especies = silhouettesFor(escena.clave, pool);

  // Paralaje: el desplazamiento mueve las capas a distinta velocidad (limitado para no perderlas).
  const { scrollY } = useScroll();
  const lejos = useTransform(scrollY, [0, 1600], [0, reduce ? 0 : -90], { clamp: true });
  const cerca = useTransform(scrollY, [0, 1600], [0, reduce ? 0 : -200], { clamp: true });
  const puntero = usePointerDrift(reduce);

  const transicion = reduce
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 38, damping: 18, mass: 1.2 };

  return (
    <div aria-hidden className="backdrop pointer-events-none fixed inset-0 overflow-hidden">
      <div className="backdrop-wash absolute inset-0" />
      <motion.div className="absolute inset-0" style={{ y: lejos }}>
        <motion.div className="absolute inset-0" style={{ x: puntero.lejosX, y: puntero.lejosY }}>
          <motion.div
            className="absolute left-0 top-0"
            initial={false}
            animate={{
              x: `${escena.bola.x}vw`,
              y: `${escena.bola.y}vh`,
              scale: escena.bola.escala,
              rotate: escena.bola.giro,
            }}
            transition={transicion}
          >
            <BallOutline
              size={720}
              className="backdrop-ball h-[min(720px,120vw)] w-[min(720px,120vw)]"
            />
          </motion.div>
        </motion.div>
      </motion.div>
      <motion.div className="absolute inset-0" style={{ y: cerca }}>
        <motion.div className="absolute inset-0" style={{ x: puntero.cercaX, y: puntero.cercaY }}>
          <AnimatePresence initial={false}>
            {especies.map(
              (e, i) =>
                e && (
                  <Silueta
                    key={`${escena.clave}-${i}-${e}`}
                    especie={e}
                    hueco={escena.siluetas[i]!}
                    indice={i}
                    reduce={reduce}
                  />
                ),
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    </div>
  );
}

function Silueta({
  especie,
  hueco,
  indice,
  reduce,
}: {
  especie: string;
  hueco: Hueco;
  indice: number;
  reduce: boolean;
}) {
  const dex = useDex();
  // El GIF de Showdown tiene más resolución y se mueve (respira, aletea): la silueta cobra vida. Con
  // movimiento reducido se usa la imagen fija.
  const sp = spriteFor(dex, especie);
  const src = reduce ? (sp.still ?? sp.animated) : (sp.animated ?? sp.still);
  if (!src) return null;
  const deriva = hueco.espejo ? -1 : 1;
  const style = {
    left: `${hueco.x}vw`,
    top: `${hueco.y}vh`,
    '--s': hueco.escala,
    maskImage: `url("${src}")`,
    WebkitMaskImage: `url("${src}")`,
  } as CSSProperties;
  return (
    <motion.div
      // La segunda silueta solo aparece en pantallas medianas o grandes: en el móvil basta una.
      className={`backdrop-silueta absolute ${indice > 0 ? 'hidden md:block' : ''}`}
      style={style}
      initial={
        reduce ? { opacity: 0 } : { opacity: 0, x: 60 * deriva, scaleX: hueco.espejo ? -1 : 1 }
      }
      animate={{ opacity: 1, x: 0, scaleX: hueco.espejo ? -1 : 1 }}
      exit={
        reduce ? { opacity: 0 } : { opacity: 0, x: -50 * deriva, scaleX: hueco.espejo ? -1 : 1 }
      }
      transition={{ duration: reduce ? 0 : 1.1, ease: EASE, delay: reduce ? 0 : 0.12 * indice }}
    />
  );
}

/** Deriva leve hacia el puntero (solo con ratón o trackpad): las capas cercanas se mueven más. */
function usePointerDrift(
  reduce: boolean,
): Record<'lejosX' | 'lejosY' | 'cercaX' | 'cercaY', MotionValue<number>> {
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 40, damping: 20 });
  const sy = useSpring(py, { stiffness: 40, damping: 20 });
  useEffect(() => {
    if (reduce || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const mover = (ev: PointerEvent) => {
      px.set(ev.clientX / window.innerWidth - 0.5);
      py.set(ev.clientY / window.innerHeight - 0.5);
    };
    window.addEventListener('pointermove', mover, { passive: true });
    return () => window.removeEventListener('pointermove', mover);
  }, [reduce, px, py]);
  return {
    lejosX: useTransform(sx, (v) => v * -14),
    lejosY: useTransform(sy, (v) => v * -10),
    cercaX: useTransform(sx, (v) => v * -30),
    cercaY: useTransform(sy, (v) => v * -20),
  };
}
