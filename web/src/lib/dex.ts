import { TYPE_COLORS, toId, type DexData, type SpriteGeom } from '@pokehall/shared';
import { DATA_BASE, useData } from './data';

export function useDex(): DexData | null {
  return useData<DexData>('dex.json').data;
}

const SPRITES = `${import.meta.env.BASE_URL}sprites/`;

/** Sprites de una especie: animado, estático o ninguno (se mostrará la silueta). */
export function spriteFor(
  dex: DexData | null,
  especie: string,
): {
  animated: string | null;
  still: string | null;
  animatedGeom: SpriteGeom | null;
  stillGeom: SpriteGeom | null;
} {
  const s = dex?.sprites[toId(especie)];
  return {
    animated: s?.a ? SPRITES + s.a : null,
    still: s?.s ? SPRITES + s.s : null,
    animatedGeom: s?.am ?? null,
    stillGeom: s?.sm ?? null,
  };
}

export function typesOf(dex: DexData | null, especie: string): string[] {
  return dex?.species[toId(especie)]?.t ?? [];
}

export function moveInfo(dex: DexData | null, move: string) {
  return dex?.moves[toId(move)] ?? null;
}

export function typeColor(type: string | null | undefined): string {
  return (type && TYPE_COLORS[type]) || '#8995ab';
}

export { DATA_BASE };
