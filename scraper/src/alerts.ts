import type { Revision, StatusFuente } from '@pokehall/shared';
import type { Logger } from './log';

/**
 * Envía un resumen al webhook de Discord de ALERT_WEBHOOK_URL cuando hay errores NUEVOS de fuentes
 * o casos NUEVOS en revisar.json. Un error que ya estaba en la ejecución anterior (una pestaña rota
 * que su autor no ha arreglado) no se repite cada 3 horas: sigue visible en data/status.json.
 * Sin webhook configurado solo se registra en el log.
 */
/** Novedades que se publican solas pero conviene conocer: van primero y con 🆕. */
const NOVEDAD = new Set<string>(['regulacion_nueva', 'especie_nueva']);

export async function sendAlert(opts: {
  webhook: string | undefined;
  fuentes: StatusFuente[];
  /** Estado de la ejecución anterior (data/status.json), para no repetir errores ya avisados. */
  fuentesPrevias?: StatusFuente[];
  nuevosRevisar: Revision[];
  totalRevisar: number;
  siteUrl: string;
  repoUrl: string;
  log: Logger;
}): Promise<boolean> {
  const previos = new Map((opts.fuentesPrevias ?? []).map((f) => [f.fuente, new Set(f.errores)]));
  const errores = opts.fuentes.filter((f) => f.errores.some((e) => !previos.get(f.fuente)?.has(e)));
  if (!errores.length && !opts.nuevosRevisar.length) return false;

  const lines: string[] = [];
  for (const f of errores) lines.push(`❌ **${f.fuente}**: ${f.errores.slice(0, 3).join(' · ').slice(0, 300)}`);
  if (opts.nuevosRevisar.length) {
    lines.push(`🔍 ${opts.nuevosRevisar.length} caso(s) nuevo(s) para revisar (total ${opts.totalRevisar}):`);
    // Las novedades de formato (regulación o juego nuevo) van primero: son las que piden una revisión.
    const orden = [...opts.nuevosRevisar].sort((a, b) => Number(NOVEDAD.has(b.tipo)) - Number(NOVEDAD.has(a.tipo)));
    for (const r of orden.slice(0, 6)) lines.push(`${NOVEDAD.has(r.tipo) ? '🆕' : '•'} ${r.mensaje.slice(0, 220)}`);
  }
  const description = lines.join('\n').slice(0, 3900);
  opts.log.warn(`Alerta:\n${description}`);
  if (!opts.webhook) {
    opts.log.info('ALERT_WEBHOOK_URL no está definida: la alerta solo queda en el log');
    return false;
  }
  try {
    const res = await fetch(opts.webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'PokeHall',
        embeds: [
          {
            title: 'PokeHall · Aviso del recolector',
            description,
            color: 0xd4a62a,
            url: `${opts.repoUrl}/blob/main/data/revisar.json`,
            footer: { text: 'PokeHall · recolector' },
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
    if (!res.ok) opts.log.warn(`El webhook respondió HTTP ${res.status}`);
    return res.ok;
  } catch (err) {
    opts.log.warn(`No se pudo enviar la alerta: ${(err as Error).message}`);
    return false;
  }
}
