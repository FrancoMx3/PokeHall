import { slugify, toId, type FormatsConfig, type JuegoEntrada, type RegulacionEntrada } from '@pokehall/shared';
import type { Fuente, LimitlessFuente, SheetFuente } from './config';
import type { PoliteHttp } from './http';
import type { Logger } from './log';

/**
 * AUTODESCUBRIMIENTO de regulaciones, juegos y pestañas nuevas, para que PokeHall se mantenga solo:
 *
 * 1. Limitless publica en `/games` los códigos de formato de VGC. Un código nuevo con forma de
 *    regulación («M-E», «F-A») se asigna al juego cuyo patrón `descubrir.limitless` lo reconoce; si
 *    ninguno lo hace, es un JUEGO NUEVO: se crea provisional (con el nombre que dé Limitless o la
 *    primera pestaña de VGCPastes) y sus regulaciones siguientes ya se reconocen solas.
 * 2. Las hojas de VGCPastes listan sus pestañas en `/htmlview`. Cada pestaña de una regulación
 *    («Champions M-E») y cada pestaña de equipos destacados («Champions M-E Featured Teams») que aún no
 *    se lea se convierte en una fuente nueva.
 *
 * Todo lo detectado se guarda en data/ (se versiona con los datos) y config/formats.json siempre manda:
 * para corregir nombres o fechas basta con escribir el juego o la regulación a mano.
 */
export interface DescubrimientoResultado {
  regulaciones: RegulacionEntrada[];
  juegos: JuegoEntrada[];
  fuentes: SheetFuente[];
  avisos: string[];
}

interface DescubrirOpciones {
  http: PoliteHttp;
  formats: FormatsConfig;
  fuentes: Fuente[];
  /** Lo ya detectado en ejecuciones anteriores. */
  regulacionesPrevias: RegulacionEntrada[];
  juegosPrevios?: JuegoEntrada[];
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

/** gid de una pestaña a partir de la URL de una fuente. */
const gidOf = (url: string) => /[?#&]gid=(\d+)/.exec(url)?.[1] ?? null;

/** Regulación cuyo id, código o alias coincide exactamente con el texto. */
export function exactRegulation(texto: string, formats: FormatsConfig): string | null {
  const t = toId(texto);
  return formats.regulaciones.find((r) => [r.id, r.corto, ...r.alias].some((a) => toId(a) === t))?.id ?? null;
}

/** Código con forma de regulación de las nuevas generaciones: una letra de juego y una de regulación. */
const CODIGO = /^([A-Z])-([A-Z])$/i;

/** «Champions M-A Featured Teams», «Reg F Featured Teams» → texto base y si es de destacados. */
export function parseTabName(nombre: string): { base: string; destacados: boolean } {
  const m = /^(.*?)\s*[-–·(]*\s*(?:featured(?:\s+teams?)?|equipos\s+destacados|destacados)\s*\)?$/i.exec(nombre.trim());
  return m ? { base: m[1]!.trim(), destacados: true } : { base: nombre.trim(), destacados: false };
}

const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const sinPokemon = (t: string) => toId(t).replace(/^pokemon/, '');

/**
 * Crea, sin intervención, el juego de un código cuyo prefijo no reconoce ningún juego («F-A» con
 * Champions usando «M-»). Es provisional: el nombre en español y la generación se corrigen en
 * config/formats.json cuando se conozcan, sin tocar nada más.
 */
export function provisionalGame(prefijo: string, nombre: string | null, juegos: readonly JuegoEntrada[]): JuegoEntrada {
  const P = prefijo.toUpperCase();
  const limpio = nombre?.replace(/^pok[eé]mon\s+/i, '').trim() || null;
  const visible = limpio ? `Pokémon ${limpio}` : `Juego nuevo (${P}-)`;
  return {
    id: limpio ? slugify(limpio) : `juego-${P.toLowerCase()}`,
    nombre: visible,
    nombre_en: visible,
    corto: limpio ?? `Juego ${P}`,
    generacion: Math.max(0, ...juegos.map((j) => j.generacion)),
    orden: Math.min(0, ...juegos.map((j) => j.orden)) - 1,
    limitlessIgualCodigo: true,
    descubrir: {
      limitless: `^${P}-[A-Z]$`,
      pestana: `^(?:${limpio ? escapeRe(limpio) : P}|${P})\\s+(${P}-[A-Z])$`,
    },
    provisional: true,
  };
}

/** La pestaña ya tiene la cabecera de VGCPastes («Team ID»). */
async function tabLooksValid(http: PoliteHttp, hoja: string, gid: string): Promise<boolean> {
  try {
    const csv = await http.text(`https://docs.google.com/spreadsheets/d/${hoja}/export?format=csv&gid=${gid}`);
    return csv.split(/\r?\n/, 12).some((l) => /^"?Team ID"?,/.test(l));
  } catch {
    return false;
  }
}

export async function discover(opts: DescubrirOpciones): Promise<DescubrimientoResultado> {
  const { http, fuentes, hoy, log } = opts;
  const regulaciones = new Map(opts.regulacionesPrevias.map((r) => [r.id, r]));
  const juegosDetectados = new Map((opts.juegosPrevios ?? []).map((j) => [j.id, j]));
  const nuevasFuentes = new Map(opts.fuentesPrevias.map((f) => [f.id, f]));
  const avisos: string[] = [];
  // Los juegos de la config; uno provisional se ve con lo último que se haya averiguado de él.
  const juegos = () => [
    ...opts.formats.juegos.map((j) => (j.provisional ? (juegosDetectados.get(j.id) ?? j) : j)),
    ...[...juegosDetectados.values()].filter((j) => !opts.formats.juegos.some((x) => x.id === j.id)),
  ];
  const conocida = (id: string) => opts.formats.regulaciones.some((r) => r.id === id) || regulaciones.has(id);

  /** Juego de un código de regulación: por patrón, por nombre o, si no existe, uno nuevo. */
  const juegoDe = (codigo: string, campo: 'limitless' | 'pestana', texto: string, nombreJuego: string | null, origen: string) => {
    for (const j of juegos()) {
      const patron = j.descubrir?.[campo];
      const m = patron ? new RegExp(patron, 'i').exec(texto) : null;
      if (m) return { juego: j, codigo: (m[1] ?? m[0]).toUpperCase() };
    }
    const forma = CODIGO.exec(codigo);
    if (!forma) return null;
    const prefijo = forma[1]!.toUpperCase();
    const porPrefijo = juegos().find((j) => j.descubrir?.limitless === `^${prefijo}-[A-Z]$`);
    const porNombre = nombreJuego ? juegos().find((j) => [j.corto, j.nombre, j.nombre_en].some((n) => sinPokemon(n) === sinPokemon(nombreJuego))) : null;
    let juego = porPrefijo ?? porNombre ?? null;
    if (juego?.provisional && nombreJuego && juego.corto === `Juego ${prefijo}`) {
      // El juego se creó sin nombre (Limitless solo dijo «Regulation Set F-A»): ahora lo sabemos.
      const conNombre = { ...provisionalGame(prefijo, nombreJuego, juegos()), id: juego.id, orden: juego.orden };
      juegosDetectados.set(juego.id, conNombre);
      juego = conNombre;
    }
    if (!juego) {
      juego = provisionalGame(prefijo, nombreJuego, juegos());
      juegosDetectados.set(juego.id, juego);
      avisos.push(
        `Nuevo JUEGO detectado en ${origen}: «${juego.nombre}» (regulaciones ${prefijo}-…). Funciona ya; revisa su nombre en español y su generación en config/formats.json.`,
      );
    }
    return { juego, codigo: codigo.toUpperCase() };
  };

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
      for (const [codigo, nombre] of Object.entries(vgc?.formats ?? {})) {
        if (opts.formats.regulaciones.some((r) => r.limitless === codigo) || [...regulaciones.values()].some((r) => r.limitless === codigo)) continue;
        // «Wind and Waves - Regulation F-A» → juego «Wind and Waves»; «Regulation Set M-E» → sin juego.
        const nombreJuego = /^(.+?)\s*[-–:|]\s*Regulation\b/i.exec(nombre ?? '')?.[1]?.trim() ?? null;
        const j = juegoDe(codigo, 'limitless', codigo, nombreJuego, 'Limitless');
        if (j) registrar({ id: j.codigo.toLowerCase(), juego: j.juego.id, desde: hoy, detectada: hoy, limitless: codigo }, 'Limitless');
        else log.warn(`Formato de Limitless sin regulación en PokeHall: ${codigo} («${nombre}»). Si es VGC, añádelo en config/formats.json con "limitless": "${codigo}".`);
      }
    } catch (err) {
      log.warn(`No se pudieron leer los formatos de Limitless: ${(err as Error).message}`);
    }
  }

  // 2) Pestañas de las hojas de VGCPastes (normales y de equipos destacados).
  const hojas = fuentes.filter((f): f is SheetFuente => f.tipo === 'google-sheets-csv' && f.preset === 'vgcpastes');
  const todas = [...hojas, ...nuevasFuentes.values()];
  const gids = new Set(todas.map((f) => gidOf(f.url)).filter(Boolean));
  const cubiertas = new Set(todas.filter((f) => f.regulacion).map((f) => `${f.regulacion}|${f.destacados ? 'd' : 'n'}`));
  const porHoja = new Map<string, SheetFuente>();
  for (const f of hojas) {
    const id = spreadsheetId(f.url);
    if (id && !porHoja.has(id)) porHoja.set(id, f);
  }
  for (const [id, plantilla] of porHoja) {
    try {
      const html = await http.text(`https://docs.google.com/spreadsheets/d/${id}/htmlview`);
      for (const tab of parseSheetTabs(html)) {
        if (gids.has(tab.gid)) continue;
        const { base, destacados } = parseTabName(tab.nombre);
        // Solo coincidencias exactas: «Reg B Stonks» o «Vancouver 3/23» no son pestañas de regulación.
        let reg = exactRegulation(base, opts.formats);
        if (!reg) {
          // «Champions M-E» (patrón del juego) o «Wind and Waves F-A» (juego nuevo).
          const generico = /^(.+?)\s+([A-Z]-[A-Z])$/i.exec(base);
          if (!generico) continue;
          // Un juego nuevo empieza por su regulación A: «Wind and Waves F-A» sí, «Team X-Y» no.
          const deJuegoConocido = juegos().some((j) => j.descubrir?.pestana && new RegExp(j.descubrir.pestana, 'i').test(base));
          if (!deJuegoConocido && !/-A$/i.test(generico[2]!)) continue;
          const j = juegoDe(generico[2]!, 'pestana', base, generico[1]!, 'VGCPastes');
          if (!j) continue;
          reg = j.codigo.toLowerCase();
          registrar({ id: reg, juego: j.juego.id, desde: hoy, detectada: hoy }, 'VGCPastes');
        }
        const clave = `${reg}|${destacados ? 'd' : 'n'}`;
        if (cubiertas.has(clave)) continue;
        // Una pestaña recién creada o rota («#REF!») aún no tiene la tabla de equipos: no se añade y se
        // vuelve a mirar en la próxima ejecución.
        if (!(await tabLooksValid(http, id, tab.gid))) {
          log.info(`La pestaña «${tab.nombre}» aún no tiene la tabla de equipos; se reintentará.`);
          continue;
        }
        cubiertas.add(clave);
        gids.add(tab.gid);
        const fuente: SheetFuente = {
          ...plantilla,
          id: `${plantilla.grupo}-${reg}${destacados ? '-destacados' : ''}`,
          nombre: `VGCPastes · ${tab.nombre}`,
          url: `https://docs.google.com/spreadsheets/d/${id}/edit?gid=${tab.gid}`,
          regulacion: reg,
          destacados,
          activa: true,
        };
        nuevasFuentes.set(fuente.id, fuente);
        avisos.push(`Nueva pestaña de VGCPastes detectada: «${tab.nombre}» → fuente ${fuente.id}.`);
      }
    } catch (err) {
      log.warn(`No se pudieron leer las pestañas de la hoja ${id}: ${(err as Error).message}`);
    }
  }

  return {
    regulaciones: [...regulaciones.values()],
    juegos: [...juegosDetectados.values()],
    fuentes: [...nuevasFuentes.values()],
    avisos,
  };
}
