import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function readJson<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

/**
 * Escribe JSON solo si el contenido cambió (evita commits y builds innecesarios).
 * `pretty` para archivos que leen humanos (data/), compacto para los que se publican.
 */
export async function writeJson(path: string, data: unknown, pretty = false): Promise<boolean> {
  const text = (pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data)) + '\n';
  try {
    if ((await readFile(path, 'utf8')) === text) return false;
  } catch {
    /* no existe */
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text, 'utf8');
  return true;
}

export async function writeText(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text, 'utf8');
}

/** Borra los .json de un directorio que no estén en `keep` (índices obsoletos). */
export async function pruneDir(dir: string, keep: Set<string>): Promise<number> {
  let removed = 0;
  try {
    for (const f of await readdir(dir)) {
      if (f.endsWith('.json') && !keep.has(f)) {
        await rm(`${dir}/${f}`);
        removed++;
      }
    }
  } catch {
    /* directorio inexistente */
  }
  return removed;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
