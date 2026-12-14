import { stripAccents, toId } from './normalize';

/**
 * Juego en el que se disputó el VGC oficial (Pokémon Champions, Escarlata y Púrpura, Espada y Escudo…).
 * Agrupa las regulaciones en los filtros de la web y del bot.
 */
export interface JuegoDef {
  id: string;
  nombre: string;
  nombre_en: string;
  corto: string;
  generacion: number;
  /** Orden de presentación (menor = más reciente). */
  orden: number;
  /** En Limitless el código de formato de sus regulaciones es su código visible ("M-E"). */
  limitlessIgualCodigo?: boolean;
  /**
   * Juego creado por el autodescubrimiento a partir del nombre que publica Limitless: funciona, pero su
   * nombre en español y su generación son provisionales hasta que alguien lo escriba en formats.json.
   */
  provisional?: boolean;
  /**
   * Patrones para que el recolector registre solo las regulaciones nuevas de este juego:
   * `limitless` se compara con los códigos de formato de Limitless ("^M-[A-Z]$") y `pestana` con los
   * nombres de pestaña de las hojas de VGCPastes; su primer grupo es el código ("^Champions\\s+(M-[A-Z])$").
   */
  descubrir?: { limitless?: string; pestana?: string };
}

/** Definición de una regulación (config/formats.json). */
export interface RegulacionDef {
  id: string;
  /** Categoría del formato; hoy solo "vgc" (dobles oficiales). */
  formato: string;
  /** Id del juego (JuegoDef.id). */
  juego: string;
  nombre: string;
  nombre_en: string;
  corto: string;
  alias: string[];
  /** Código de formato en Limitless, si existe. */
  limitless?: string | null;
  /** Id de formato en Pokémon Showdown, si existe. */
  showdown?: string | null;
  /** Vigencia oficial, solo cuando es única (las regulaciones de SV se repitieron en varias temporadas). */
  desde?: string | null;
  hasta?: string | null;
  actual?: boolean;
}

export interface FormatsConfig {
  juegos: JuegoDef[];
  regulaciones: RegulacionDef[];
}

/**
 * Detecta la regulación en un texto libre (nombre de torneo, pestaña de Sheet, código Limitless).
 * Prueba primero coincidencias exactas de alias y después alias contenidos como palabra.
 */
export function detectRegulation(
  text: string | null | undefined,
  config: FormatsConfig,
  /** Fecha del torneo: descarta regulaciones que aún no existían («Reg D» en 2023 es la D de Escarlata y Púrpura, no M-D). */
  fecha?: string | null,
): RegulacionDef | null {
  if (!text) return null;
  const id = toId(text);
  // Un texto sin letras latinas («𝗥𝗘𝗚» ya se normaliza; un nombre en japonés no) no identifica nada:
  // sin esta guarda, el id vacío coincidía con cualquier regulación sin código de Showdown.
  if (!id) return null;
  const posible = (reg: RegulacionDef) => !fecha || !reg.desde || Date.parse(fecha) >= Date.parse(reg.desde) - MARGEN_ANTES_MS;
  const regs = config.regulaciones.filter(posible);
  const igual = (a: string | null | undefined) => {
    const x = toId(a);
    return x !== '' && x === id;
  };
  for (const reg of regs) {
    if (igual(reg.id) || igual(reg.limitless) || igual(reg.showdown)) return reg;
    if (reg.alias.some(igual)) return reg;
  }
  // Coincidencia parcial: el alias debe aparecer como "palabra" (rodeado de no-alfanuméricos).
  const lower = ` ${stripAccents(text).toLowerCase()} `;
  let best: { reg: RegulacionDef; len: number } | null = null;
  for (const reg of regs) {
    for (const alias of reg.alias) {
      const a = alias.toLowerCase();
      const re = aliasRegex(a);
      if (re.test(lower) && (!best || a.length > best.len)) best = { reg, len: a.length };
    }
  }
  return best?.reg ?? null;
}

/**
 * Patrón de un alias tolerante con la forma de escribirlo: «Reg M-C» reconoce «REG MC», «reg m/c» o
 * «Champions-MC». En un alias de varias palabras el guion del código es opcional; en un código suelto
 * («M-C») hace falta algún separador, para no confundir «MC» o «MD» con otra cosa.
 */
function aliasRegex(alias: string): RegExp {
  const varias = /\s/.test(alias.trim());
  const cuerpo = alias
    .trim()
    .split(/\s+/)
    .map((palabra) =>
      palabra
        .split('-')
        .map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join(varias ? '[-/._ ]?' : '[-/._]'),
    )
    .join('[-/._|\\s]+');
  return new RegExp(`[^a-z0-9]${cuerpo}[^a-z0-9]`);
}

/** Margen para torneos de una regulación jugados (o fechados) días antes de su inicio oficial. */
const MARGEN_ANTES_MS = 30 * 86_400_000;

/** Regulación vigente en una fecha según los rangos desde/hasta, para fuentes sin regulación explícita. */
export function regulationForDate(
  fecha: string,
  formato: string,
  config: FormatsConfig,
): RegulacionDef | null {
  const candidates = config.regulaciones.filter(
    (r) => r.formato === formato && r.desde && fecha >= r.desde && (!r.hasta || fecha <= r.hasta),
  );
  return candidates.sort((a, b) => (b.desde ?? '').localeCompare(a.desde ?? ''))[0] ?? null;
}
