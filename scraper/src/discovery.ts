import { toId, type FormatsConfig, type RegulacionEntrada } from '@pokehall/shared';
import type { Fuente, LimitlessFuente, SheetFuente } from './config';
import type { PoliteHttp } from './http';
import type { Logger } from './log';

/**
 * AUTODESCUBRIMIENTO de regulaciones y pestañas nuevas, para que PokeHall se mantenga solo:
 *
 * 1. Limitless publica en `/games` los códigos de formato de VGC. Si aparece uno que ninguna
 *    regulación conoce y encaja con el patrón `descubrir.limitless` de un juego («^M-[A-Z]$» en
 *    Champions), se registra la regulación nueva («M-E») y Limitless empieza a recorrerla.
 * 2. Las hojas de VGCPastes listan sus pestañas en `/htmlview`. Una pestaña de una regulación que
 *    aún no tiene fuente («Champions M-E») se convierte en una fuente nueva `vgcpastes-m-e`; si la
 *    regulación tampoco existe y encaja con `descubrir.pestana`, se registra también.
 *
 * Lo detectado se guarda en data/ (se versiona con los datos) y config/formats.json siempre manda:
 * para corregir nombres o fechas basta con escribir la regulación a mano.
 */
export interface DescubrimientoResultado {
  regulaciones: RegulacionEntrada[];
  fuentes: SheetFuente[];
  avisos: string[];
}

interface DescubrirOpciones {
  http: PoliteHttp;
  formats: FormatsConfig;
  fuentes: Fuente[];
  /** Lo ya detectado en ejecuciones anteriores. */
  regulacionesPrevias: RegulacionEntrada[];
  fuentesPrevias: SheetFuente[];
  hoy: string;
  log: Logger;
}

/** Pestañas de una hoja pública de Google: nombre y gid, leídas de la vista HTML. */
export function parseSheetTabs(html: string): { nombre: string; gid: string }[] {
  const tabs: { nombre: string; gid: string }[] = [];
  const re = /items\.push\(\{name:\s*"((?:[^"\\]|\\.)*)",\s*pageUrl:\s*"[^"]*?gid=(\d+)/g;
  for (const m of html.matchAll(re)) {
    const nombre = JSON.parse(`"${m[1]}"`) as string;
    tabs.push({ nombre: nombre.trim(), gid: m[2]! });
  }
  return tabs;
}

/** Id de la hoja a partir de su URL (…/spreadsheets/d/<id>/…). */
export function spreadsheetId(url: string): string | null {
  return /\/spreadsheets\/d\/([\w-]+)/.exec(url)?.[1] ?? null;
}

/** Regulación nueva para el código `codigo` si algún juego la reclama con su patrón. */
function regulationFromPattern(
  codigo: string,
  formats: FormatsConfig,
  campo: 'limitless' | 'pestana',
  hoy: string,
): RegulacionEntrada | null {
  for (const juego of formats.juegos) {
    const patron = juego.descubrir?.[campo];
    if (!patron) continue;
    const m = new RegExp(patron, 'i').exec(codigo);
    if (!m) continue;
    const code = (m[1] ?? m[0]).toUpperCase();
    return { id: code.toLowerCase(), juego: juego.id, desde: hoy, detectada: hoy };
  }
  return null;
}

/** Regulación cuyo id, código o alias coincide exactamente con el texto. */
export function exactRegulation(texto: string, formats: FormatsConfig): string | null {
  const t = toId(texto);
  return formats.regulaciones.find((r) => [r.id, r.corto, ...r.alias].some((a) => toId(a) === t))?.id ?? null;
}

/** Pestañas que no son listas de equipos de torneo. */
const PESTANA_IGNORADA = /featured|destacad|^hi\b|readme|info|template|plantilla/i;

export async function discover(opts: DescubrirOpciones): Promise<DescubrimientoResultado> {
  const { http, formats, fuentes, hoy, log } = opts;
  const regulaciones = new Map(opts.regulacionesPrevias.map((r) => [r.id, r]));
  const nuevasFuentes = new Map(opts.fuentesPrevias.map((f) => [f.id, f]));
  const avisos: string[] = [];
  const conocida = (id: string) => formats.regulaciones.some((r) => r.id === id) || regulaciones.has(id);
  const registrar = (r: RegulacionEntrada, origen: string) => {
    if (conocida(r.id)) return;
    regulaciones.set(r.id, r);
    avisos.push(`Nueva regulación detectada en ${origen}: ${r.id.toUpperCase()} (${r.juego}), vigente desde ${r.desde}.`);
  };

  // 1) Formatos de Limitless.
  const limitless = fuentes.find((f): f is LimitlessFuente => f.tipo === 'limitless' && f.activa);
  if (limitless) {
    try {
      const base = limitless.baseUrl.replace(/\/+$/, '');
      const games = JSON.parse(await http.text(`${base}/games`)) as { id: string; formats?: Record<string, string> }[];
      const vgc = games.find((g) => g.id === limitless.juego);
      for (const codigo of Object.keys(vgc?.formats ?? {})) {
        if (formats.regulaciones.some((r) => r.limitless === codigo)) continue;
        const nueva = regulationFromPattern(codigo, formats, 'limitless', hoy);
        if (nueva) registrar({ ...nueva, limitless: codigo }, 'Limitless');
      }
    } catch (err) {
      log.warn(`No se pudieron leer los formatos de Limitless: ${(err as Error).message}`);
    }
  }

  // 2) Pestañas de las hojas de VGCPastes.
  const hojas = fuentes.filter((f): f is SheetFuente => f.tipo === 'google-sheets-csv' && f.preset === 'vgcpastes');
  const cubiertas = new Set([...hojas, ...nuevasFuentes.values()].map((f) => f.regulacion).filter(Boolean));
  const porHoja = new Map<string, SheetFuente>();
  for (const f of hojas) {
    const id = spreadsheetId(f.url);
    if (id && !porHoja.has(id)) porHoja.set(id, f);
  }
  for (const [id, plantilla] of porHoja) {
    try {
      const html = await http.text(`https://docs.google.com/spreadsheets/d/${id}/htmlview`);
      for (const tab of parseSheetTabs(html)) {
        if (PESTANA_IGNORADA.test(tab.nombre)) continue;
        // Solo coincidencias exactas: «Reg B Stonks» o «Vancouver 3/23» no son pestañas de regulación.
        let reg = exactRegulation(tab.nombre, formats);
        if (!reg) {
          const nueva = regulationFromPattern(tab.nombre, formats, 'pestana', hoy);
          if (!nueva) continue;
          registrar(nueva, 'VGCPastes');
          reg = nueva.id;
        }
        if (cubiertas.has(reg)) continue;
        cubiertas.add(reg);
        const fuente: SheetFuente = {
          ...plantilla,
          id: `${plantilla.grupo}-${reg}`,
          nombre: `VGCPastes · ${tab.nombre}`,
          url: `https://docs.google.com/spreadsheets/d/${id}/edit?gid=${tab.gid}`,
          regulacion: reg,
          activa: true,
        };
        nuevasFuentes.set(fuente.id, fuente);
        avisos.push(`Nueva pestaña de VGCPastes detectada: «${tab.nombre}» → fuente ${fuente.id}.`);
      }
    } catch (err) {
      log.warn(`No se pudieron leer las pestañas de la hoja ${id}: ${(err as Error).message}`);
    }
  }

  return { regulaciones: [...regulaciones.values()], fuentes: [...nuevasFuentes.values()], avisos };
}
