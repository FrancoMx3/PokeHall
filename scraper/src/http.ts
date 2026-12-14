import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isAllowed, parseRobots, type RobotsRules } from './robots';
import { sleep } from './fsutil';
import type { Logger } from './log';

/** Mapa de fixtures: URL exacta o prefijo -> archivo local (modo sin red para tests y demo). */
export interface FixtureRoute {
  url?: string;
  prefix?: string;
  file: string;
  status?: number;
}

export interface HttpOptions {
  userAgent: string;
  pausaMs: number;
  log: Logger;
  /** Si se define, NUNCA se usa la red: todo se sirve desde estos fixtures. */
  fixtures?: { dir: string; routes: FixtureRoute[] } | null;
  retries?: number;
  timeoutMs?: number;
}

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly url: string,
  ) {
    super(message);
  }
}

/**
 * Cliente HTTP "educado":
 * - User-Agent propio identificable.
 * - Pausa mínima entre peticiones al mismo host (o el Crawl-delay del sitio si es mayor).
 * - Consulta y respeta robots.txt (cacheado por host).
 * - Reintentos con espera creciente ante 429/5xx.
 */
export class PoliteHttp {
  private lastByHost = new Map<string, number>();
  private robots = new Map<string, RobotsRules | null>();
  requests = 0;

  constructor(private readonly opts: HttpOptions) {}

  get offline(): boolean {
    return Boolean(this.opts.fixtures);
  }

  private async fromFixture(url: string): Promise<Response> {
    const fx = this.opts.fixtures!;
    const route =
      fx.routes.find((r) => r.url === url) ?? fx.routes.find((r) => r.prefix && url.startsWith(r.prefix));
    if (!route) return new Response('sin fixture', { status: 404 });
    if (route.status && route.status >= 400) return new Response('error simulado', { status: route.status });
    const body = await readFile(join(fx.dir, route.file));
    return new Response(body, { status: 200 });
  }

  private async robotsFor(url: URL): Promise<RobotsRules | null> {
    const key = url.origin;
    if (this.robots.has(key)) return this.robots.get(key)!;
    let rules: RobotsRules | null = null;
    try {
      const res = await fetch(`${url.origin}/robots.txt`, {
        headers: { 'User-Agent': this.opts.userAgent },
        signal: AbortSignal.timeout(10_000),
      });
      const type = res.headers.get('content-type') ?? '';
      // Algunos sitios devuelven HTML 404 para robots.txt: eso equivale a "sin restricciones".
      if (res.ok && type.includes('text/plain')) rules = parseRobots(await res.text(), this.opts.userAgent);
    } catch {
      rules = null;
    }
    this.robots.set(key, rules);
    return rules;
  }

  private async throttle(host: string, crawlDelaySec = 0) {
    const last = this.lastByHost.get(host) ?? 0;
    const wait = last + Math.max(this.opts.pausaMs, crawlDelaySec * 1000) - Date.now();
    if (wait > 0) await sleep(wait);
    this.lastByHost.set(host, Date.now());
  }

  async fetch(url: string, init: { headers?: Record<string, string> } = {}): Promise<Response> {
    this.requests++;
    if (this.opts.fixtures) return this.fromFixture(url);
    const u = new URL(url);
    const rules = await this.robotsFor(u);
    if (rules && !isAllowed(rules, u.pathname + u.search)) {
      throw new HttpError(`robots.txt no permite ${u.pathname}`, 0, url);
    }
    const retries = this.opts.retries ?? 3;
    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      await this.throttle(u.host, rules?.crawlDelay);
      try {
        const res = await fetch(url, {
          headers: { 'User-Agent': this.opts.userAgent, Accept: '*/*', ...init.headers },
          redirect: 'follow',
          signal: AbortSignal.timeout(this.opts.timeoutMs ?? 30_000),
        });
        if (res.status === 429 || res.status >= 500) {
          const retryAfter = Number(res.headers.get('retry-after')) || 0;
          lastErr = new HttpError(`HTTP ${res.status}`, res.status, url);
          await sleep(Math.max(retryAfter * 1000, 1500 * 2 ** attempt));
          continue;
        }
        return res;
      } catch (err) {
        lastErr = err;
        await sleep(1500 * 2 ** attempt);
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
  }

  async text(url: string, headers?: Record<string, string>): Promise<string> {
    const res = await this.fetch(url, { headers });
    if (!res.ok) throw new HttpError(`HTTP ${res.status} en ${url}`, res.status, url);
    return res.text();
  }

  async json<T = unknown>(url: string, headers?: Record<string, string>): Promise<T> {
    const res = await this.fetch(url, { headers: { Accept: 'application/json', ...headers } });
    if (!res.ok) throw new HttpError(`HTTP ${res.status} en ${url}`, res.status, url);
    return (await res.json()) as T;
  }

  /** Descarga binaria; devuelve null si no existe (404) para permitir fallbacks. */
  async binary(url: string): Promise<Uint8Array | null> {
    const res = await this.fetch(url);
    if (res.status === 404) return null;
    if (!res.ok) throw new HttpError(`HTTP ${res.status} en ${url}`, res.status, url);
    return new Uint8Array(await res.arrayBuffer());
  }
}
