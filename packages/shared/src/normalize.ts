/**
 * Normalización de textos, especies y nombres de jugador.
 * Regla base: minúsculas, sin tildes, sin espacios ni signos (estilo "toID" de Showdown).
 */

/** Quita tildes/diacríticos: "Pokémon" -> "Pokemon". */
export function stripAccents(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** "Urshifu-Rapid-Strike" -> "urshifurapidstrike". Equivale a toID de Showdown + sin tildes. */
export function toId(text: string | null | undefined): string {
  if (!text) return '';
  return stripAccents(String(text))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/** Slug legible para URLs: "Stuttgart Regional 2027" -> "stuttgart-regional-2027". */
export function slugify(text: string): string {
  return stripAccents(text)
    .toLowerCase()
    .replace(/&/g, ' y ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Mapa de alias: clave y valores ya normalizados con toId. */
export interface AliasConfig {
  /** alias de especie -> especie canónica (nombre Showdown). */
  pokemon: Record<string, string>;
  /** alias de jugador -> id de jugador canónico. */
  jugadores: Record<string, string>;
  /** alias de torneo -> nombre de torneo canónico. */
  torneos: Record<string, string>;
}

export const EMPTY_ALIAS: AliasConfig = { pokemon: {}, jugadores: {}, torneos: {} };

/** Normaliza las claves de un JSON de alias escrito a mano (acepta mayúsculas, tildes, etc.). */
export function compileAlias(raw: Partial<Record<keyof AliasConfig, Record<string, string>>>): AliasConfig {
  const out: AliasConfig = { pokemon: {}, jugadores: {}, torneos: {} };
  for (const key of ['pokemon', 'jugadores', 'torneos'] as const) {
    for (const [alias, canon] of Object.entries(raw[key] ?? {})) {
      if (alias.startsWith('$')) continue; // permite comentarios "$comentario"
      out[key][toId(alias)] = canon;
    }
  }
  return out;
}

/**
 * Datos mínimos de la Pokédex de Showdown que necesita la normalización.
 * Se genera en el recolector a partir de pokedex.json; es opcional para que los tests
 * y el bot funcionen sin descargarla.
 */
export interface DexLite {
  /** id -> entrada */
  species: Record<
    string,
    {
      name: string;
      baseSpecies?: string;
      forme?: string;
      battleOnly?: string | string[];
      requiredItem?: string;
      cosmeticOf?: string;
    }
  >;
  /** id de objeto (megapiedra) -> nombre de la forma Mega/Primal que activa. */
  megaStones: Record<string, string>;
}

const MEGA_SUFFIX = /-(mega(-[xyz])?|primal)$/i;

export interface NormalizedSpecies {
  /** Nombre a mostrar (forma real en combate si se puede deducir). */
  display: string;
  /** Id de la especie base para huella y búsquedas. */
  id: string;
  /** Forma, si la hay. */
  forma: string | null;
}

/**
 * Normaliza una especie.
 * - Aplica alias.json ("Lando-T" -> "Landorus-Therian").
 * - Unifica formas que solo existen en combate (Megas, Primal, battleOnly) y formas cosméticas
 *   en la especie base, para que "Charizard-Mega-Y" y "Charizard" + Charizardite Y den la misma huella.
 * - Si se conoce el objeto y es una megapiedra, el nombre a mostrar pasa a ser la forma Mega.
 */
export function normalizeSpecies(
  rawName: string,
  opts: { alias?: AliasConfig; dex?: DexLite; item?: string | null } = {},
): NormalizedSpecies {
  const alias = opts.alias ?? EMPTY_ALIAS;
  let name = rawName.trim().replace(/\s+/g, ' ');
  // Algunas fuentes escriben "Mega Charizard Y" o "Charizard Mega Y".
  const megaPrefix = /^mega\s+(.+?)(?:\s+([xyz]))?$/i.exec(name);
  if (megaPrefix) name = `${megaPrefix[1]}-Mega${megaPrefix[2] ? `-${megaPrefix[2].toUpperCase()}` : ''}`;
  name = name.replace(/\s+(mega)(\s+([xyz]))?$/i, (_m, _mega, _s, xyz?: string) =>
    xyz ? `-Mega-${xyz.toUpperCase()}` : '-Mega',
  );

  const aliased = alias.pokemon[toId(name)];
  if (aliased) name = aliased;

  const dex = opts.dex;
  let display = name;
  let baseId: string;
  let forma: string | null = null;

  if (dex) {
    const entry = dex.species[toId(name)];
    if (entry) display = entry.name;
    // Si llega la especie base pero el objeto es su megapiedra, mostramos la Mega.
    const itemId = toId(opts.item);
    if (itemId && dex.megaStones[itemId]) {
      const mega = dex.megaStones[itemId]!;
      const megaEntry = dex.species[toId(mega)];
      if (megaEntry && toId(megaEntry.baseSpecies ?? '') === toId(entry?.baseSpecies ?? entry?.name ?? name)) {
        display = megaEntry.name;
      }
    }
    const shown = dex.species[toId(display)];
    if (shown) {
      forma = shown.forme ?? null;
      if (shown.cosmeticOf) baseId = toId(shown.cosmeticOf);
      else if (shown.battleOnly) {
        const bo = Array.isArray(shown.battleOnly) ? shown.battleOnly[0]! : shown.battleOnly;
        baseId = toId(dex.species[toId(bo)]?.cosmeticOf ?? bo);
      } else if (shown.requiredItem && MEGA_SUFFIX.test(shown.name)) {
        baseId = toId(shown.name.replace(MEGA_SUFFIX, ''));
        const parent = dex.species[baseId];
        if (parent?.cosmeticOf) baseId = toId(parent.cosmeticOf);
      } else baseId = toId(shown.name);
    } else {
      baseId = toId(display.replace(MEGA_SUFFIX, ''));
    }
  } else {
    const dash = display.indexOf('-');
    forma = dash > 0 ? display.slice(dash + 1) : null;
    baseId = toId(display.replace(MEGA_SUFFIX, ''));
  }

  // Un alias puede apuntar a una forma; respetamos el alias también para el id base.
  const aliasBase = alias.pokemon[baseId];
  if (aliasBase && toId(aliasBase) !== baseId && !dex) baseId = toId(aliasBase.replace(MEGA_SUFFIX, ''));

  return { display, id: baseId, forma };
}

/**
 * Normaliza un nombre de jugador para comparar entre fuentes.
 * Quita etiquetas de equipo entre corchetes y prefijos de país ("[ES] Pepe", "Pepe (ES)").
 */
export function normalizePlayer(raw: string, alias: AliasConfig = EMPTY_ALIAS): string {
  const cleaned = raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:[A-Z]{2,3})\)\s*$/g, ' ')
    .trim();
  const id = toId(cleaned) || toId(raw);
  return alias.jugadores[id] ? toId(alias.jugadores[id]) : id;
}

/**
 * Limpia el nombre de un torneo para que coincida entre fuentes:
 * "Alpensee Tour (Reg M-C) #85" -> "Alpensee Tour #85".
 */
export function cleanTournamentName(raw: string): string {
  // Los organizadores suelen añadir premios o la regulación tras "|": nos quedamos con el primer tramo.
  const first = raw.split(/\s+\|\s+/)[0] ?? raw;
  return first
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/gu, '')
    .replace(/\u{FE0F}/gu, '')
    .replace(/\(\s*reg(?:ulation)?(?:\s*set)?\b[^)]*\)/gi, ' ')
    .replace(/\(\s*[a-z]-[a-z]\s*\)/gi, ' ')
    .replace(/[-–]\s*reg(?:ulation)?(?:\s*set)?\s+[a-z](?:-[a-z])?\s*$/i, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.])/g, '$1')
    .trim();
}

/** Id estable de torneo: alias.json manda; si no, slug del nombre limpio. */
export function tournamentId(nombre: string, alias: AliasConfig = EMPTY_ALIAS): string {
  const clean = cleanTournamentName(nombre);
  const canon = alias.torneos[toId(clean)] ?? alias.torneos[toId(nombre)];
  return slugify(canon ?? clean.replace(/#\s*/g, ' '));
}

/** Convierte un nombre de país o código a ISO-3166 alfa-2 en mayúsculas cuando es posible. */
export function normalizeCountry(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw.trim();
  if (/^[a-z]{2}$/i.test(t)) return t.toUpperCase();
  return t || null;
}
