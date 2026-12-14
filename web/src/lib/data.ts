import { DATA_VERSION } from '@pokehall/shared';
import { useEffect, useState } from 'react';

/** Base de los JSON publicados por el recolector (misma web, carpeta /data). */
export const DATA_BASE = `${import.meta.env.BASE_URL}data/`;

const cache = new Map<string, Promise<unknown>>();

export class NotFoundError extends Error {
  override name = 'NotFoundError';
}

/** Descarga un JSON de /data con caché en memoria (una sola petición por archivo y sesión). */
export function fetchData<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(DATA_BASE + path + '?schema=' + DATA_VERSION).then(async (res) => {
      if (res.status === 404) throw new NotFoundError(path);
      if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${path}`);
      // Cloudflare Pages sirve index.html para rutas inexistentes: lo detectamos como 404.
      const type = res.headers.get('content-type') ?? '';
      if (type.includes('text/html')) throw new NotFoundError(path);
      return res.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p as Promise<T>;
}

export interface DataState<T> {
  data: T | null;
  error: Error | null;
  loading: boolean;
}

/** Hook de carga de un JSON; `path = null` no carga nada. */
export function useData<T>(path: string | null): DataState<T> {
  const [state, setState] = useState<DataState<T>>({ data: null, error: null, loading: Boolean(path) });
  useEffect(() => {
    if (!path) {
      setState({ data: null, error: null, loading: false });
      return;
    }
    let alive = true;
    setState((s) => ({ data: s.data, error: null, loading: true }));
    fetchData<T>(path).then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (error: Error) => alive && setState({ data: null, error, loading: false }),
    );
    return () => {
      alive = false;
    };
  }, [path]);
  return state;
}

/** Carga varios JSON a la vez (p. ej. los equipos de varias regulaciones). */
export function useDataMany<T>(paths: string[]): DataState<T[]> {
  const key = paths.join('|');
  const [state, setState] = useState<DataState<T[]>>({ data: null, error: null, loading: true });
  useEffect(() => {
    let alive = true;
    const list = key ? key.split('|') : [];
    setState((s) => ({ data: s.data, error: null, loading: true }));
    Promise.all(list.map((p) => fetchData<T>(p))).then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (error: Error) => alive && setState({ data: null, error, loading: false }),
    );
    return () => {
      alive = false;
    };
  }, [key]);
  return state;
}
