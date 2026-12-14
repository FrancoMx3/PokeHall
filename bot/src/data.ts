/**
 * Lectura de los índices JSON publicados en la web (DATA_BASE_URL) con dos niveles de caché:
 * memoria del isolate (rápida, por instancia) y la caché del borde de Cloudflare (cf.cacheTtl).
 * El bot nunca calcula nada pesado: solo filtra listas pequeñas ya preparadas.
 */
const TTL_MS = 5 * 60_000;
const memory = new Map<string, { at: number; value: Promise<unknown> }>();

export class DataNotFound extends Error {}

export type Loader = <T>(path: string) => Promise<T>;

export function createLoader(baseUrl: string, fetchImpl: typeof fetch = fetch): Loader {
  const base = baseUrl.replace(/\/+$/, '');
  return <T>(path: string): Promise<T> => {
    const url = `${base}/${path}`;
    const hit = memory.get(url);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.value as Promise<T>;
    const value = fetchImpl(url, { cf: { cacheTtl: 300, cacheEverything: true } } as RequestInit).then(async (res) => {
      const type = res.headers.get('content-type') ?? '';
      if (res.status === 404 || type.includes('text/html')) throw new DataNotFound(path);
      if (!res.ok) throw new Error(`HTTP ${res.status} al leer ${path}`);
      return res.json();
    });
    value.catch(() => memory.delete(url));
    memory.set(url, { at: Date.now(), value });
    return value as Promise<T>;
  };
}

export function clearMemoryCache() {
  memory.clear();
}
