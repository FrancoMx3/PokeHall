import { readJson, writeJson } from './fsutil';

/** Estado incremental del recolector (data/state.json). */
export interface State {
  version: 1;
  ultima_ejecucion: string | null;
  /** Por fuente: ids ya procesados (torneos de Limitless, etc.) y hash del último contenido. */
  fuentes: Record<
    string,
    { procesados: Record<string, string>; hash?: string; actualizado?: string; cursores?: Record<string, string> }
  >;
  /** Sprites que no existen en Showdown: id -> fecha del último intento (se reintenta cada 7 días). */
  sprites_faltantes: Record<string, string>;
}

export const EMPTY_STATE: State = { version: 1, ultima_ejecucion: null, fuentes: {}, sprites_faltantes: {} };

export async function loadState(path: string): Promise<State> {
  const s = await readJson<State>(path, EMPTY_STATE);
  return { ...EMPTY_STATE, ...s, fuentes: { ...s.fuentes }, sprites_faltantes: { ...s.sprites_faltantes } };
}

export async function saveState(path: string, state: State): Promise<void> {
  await writeJson(path, state, true);
}

export function sourceState(state: State, id: string) {
  state.fuentes[id] ??= { procesados: {} };
  return state.fuentes[id]!;
}
