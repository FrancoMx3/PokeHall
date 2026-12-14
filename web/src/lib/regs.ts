import type { JuegoResumen, Manifest, RegResumen } from '@pokehall/shared';
import type { Lang } from '../i18n';

export interface GrupoJuego {
  juego: JuegoResumen;
  regs: RegResumen[];
}

/** Regulaciones con equipos agrupadas por juego, en el orden del manifest (más reciente primero). */
export function groupRegs(manifest: Manifest | null, keep: (r: RegResumen) => boolean = (r) => r.equipos > 0): GrupoJuego[] {
  if (!manifest) return [];
  return manifest.juegos
    .map((juego) => ({ juego, regs: manifest.regulaciones.filter((r) => r.juego === juego.id && keep(r)) }))
    .filter((g) => g.regs.length > 0);
}

export const regName = (r: Pick<RegResumen, 'nombre' | 'nombre_en'>, lang: Lang) => (lang === 'en' ? r.nombre_en : r.nombre);
export const juegoName = (j: Pick<JuegoResumen, 'nombre' | 'nombre_en'>, lang: Lang) => (lang === 'en' ? j.nombre_en : j.nombre);
