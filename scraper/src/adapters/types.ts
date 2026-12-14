import type { CandidatoEquipo, DexLite } from '@pokehall/shared';
import type { LoadedConfig } from '../config';
import type { PoliteHttp } from '../http';
import type { Logger } from '../log';
import type { State } from '../state';

export interface AdapterContext {
  http: PoliteHttp;
  config: LoadedConfig;
  dex: DexLite | null;
  log: Logger;
  state: State;
  env: Record<string, string | undefined>;
  /** Carpeta de caché persistente (data/cache). */
  cacheDir: string;
  /** Instante de la ejecución (inyectable en tests). */
  now: Date;
  /** Candidatos válidos ya obtenidos por las fuentes que corrieron antes (para enriquecer). */
  candidatosPrevios: CandidatoEquipo[];
}

export interface AdapterResult {
  /** Candidatos crudos (se validan con Zod después, fuera del adaptador). */
  candidatos: unknown[];
  /** 'reemplazar': la fuente devuelve todo su contenido; 'agregar': solo lo nuevo (incremental). */
  modo: 'reemplazar' | 'agregar';
  revisados: number;
  torneosRevisados: number;
  avisos: string[];
  /** Ids de torneo/elemento a marcar como procesados en state.json si todo sale bien. */
  procesados?: string[];
  /** Marcas de "revisado hasta" por clave (p. ej. formato de Limitless) para listados incrementales. */
  cursores?: Record<string, string>;
  omitida?: boolean;
}

export class AdapterError extends Error {}
