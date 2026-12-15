import { sha1 } from './sha1';

/**
 * Normalización de textos, especies y nombres de jugador.
 * Regla base: minúsculas, sin tildes, sin espacios ni signos (estilo "toID" de Showdown).
 */

/** Quita tildes/diacríticos: "Pokémon" -> "Pokemon". */
export function stripAccents(text: string): string {
  // NFKD además de quitar tildes convierte las letras «decorativas» de Unicode en las normales
  // (𝗡𝗲𝗺𝗲 → Neme, ＲＥＧ → REG, ﬁ → fi), muy usadas en nombres de torneos online.
  return text.normalize('NFKD').replace(/[̀-ͯ]/g, '');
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
export function compileAlias(
  raw: Partial<Record<keyof AliasConfig, Record<string, string>>>,
): AliasConfig {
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
  /** Algunas piedras conservan la variante del Pokémon de entrada. */
  megaStones: Record<string, string | string[]>;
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
/** Gentilicio regional -> sufijo de forma de Showdown. */
const REGION: Record<string, string> = {
  alolan: 'Alola',
  galarian: 'Galar',
  hisuian: 'Hisui',
  paldean: 'Paldea',
};

export function normalizeSpecies(
  rawName: string,
  opts: { alias?: AliasConfig; dex?: DexLite; item?: string | null } = {},
): NormalizedSpecies {
  const alias = opts.alias ?? EMPTY_ALIAS;
  let name = rawName.trim().replace(/\s+/g, ' ');
  // Algunas fuentes escriben "Mega Charizard Y" o "Charizard Mega Y".
  const megaPrefix = /^mega\s+(.+?)(?:\s+([xyz]))?$/i.exec(name);
  if (megaPrefix)
    name = `${megaPrefix[1]}-Mega${megaPrefix[2] ? `-${megaPrefix[2].toUpperCase()}` : ''}`;
  name = name.replace(/\s+(mega)(\s+([xyz]))?$/i, (_m, _mega, _s, xyz?: string) =>
    xyz ? `-Mega-${xyz.toUpperCase()}` : '-Mega',
  );

  // Formas regionales con gentilicio: "Alolan Ninetales", "Galarian Moltres", "Hisuian Arcanine",
  // "Paldean Tauros Aqua Breed" -> "Ninetales-Alola", …, "Tauros-Paldea-Aqua". El Tauros de Paldea sin
  // raza es la forma Combate.
  const regional =
    /^(alolan|galarian|hisuian|paldean)\s+(.+?)(?:\s+\(?(combat|blaze|aqua)\s+breed\)?)?$/i.exec(
      name,
    );
  if (regional) {
    const region = REGION[regional[1]!.toLowerCase()]!;
    const raza =
      regional[3] ?? (toId(regional[2]) === 'tauros' && region === 'Paldea' ? 'Combat' : null);
    name = `${regional[2]}-${region}${raza ? `-${raza.charAt(0).toUpperCase()}${raza.slice(1).toLowerCase()}` : ''}`;
  }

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
    const stone = dex.megaStones[itemId];
    if (itemId && stone && !MEGA_SUFFIX.test(display)) {
      const candidates = Array.isArray(stone) ? stone : [stone];
      const matches = candidates.filter((n) => {
        const target = dex.species[toId(n)];
        if (!target) return false;
        if (candidates.length === 1)
          return toId(target.baseSpecies) === toId(entry?.baseSpecies ?? display);
        const from = target.battleOnly ?? target.baseSpecies;
        return (Array.isArray(from) ? from : [from]).some((v) => toId(v) === toId(display));
      });
      if (matches.length === 1) display = matches[0]!;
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
  if (aliasBase && toId(aliasBase) !== baseId && !dex)
    baseId = toId(aliasBase.replace(MEGA_SUFFIX, ''));

  return { display, id: baseId, forma };
}

/**
 * Normaliza un nombre de jugador para comparar entre fuentes.
 * Quita etiquetas de equipo entre corchetes y prefijos de país ("[ES] Pepe", "Pepe (ES)").
 */
/** Id estable para un nombre sin caracteres latinos: «u» + 10 hex del SHA-1 del nombre compactado. */
export function nonLatinPlayerId(nombre: string): string {
  const compacto = nombre
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
  return compacto ? `u${sha1(compacto).slice(0, 10)}` : '';
}

export function normalizePlayer(raw: string, alias: AliasConfig = EMPTY_ALIAS): string {
  const cleaned = raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:[A-Z]{2,3})\)\s*$/g, ' ')
    .trim();
  // Nombres sin letras latinas («智也 小.»): toId los deja vacíos y todos caerían en el mismo perfil;
  // reciben un id estable derivado del propio nombre.
  let id = toId(cleaned) || toId(raw) || nonLatinPlayerId(cleaned || raw);
  // Los alias se encadenan (manual → detectado automáticamente); el límite evita ciclos.
  for (let i = 0; i < 5 && alias.jugadores[id] && toId(alias.jugadores[id]) !== id; i++)
    id = toId(alias.jugadores[id]);
  return id;
}

/**
 * Limpia el nombre de un torneo para que coincida entre fuentes:
 * "Alpensee Tour (Reg M-C) #85" -> "Alpensee Tour #85".
 */
export function cleanTournamentName(raw: string): string {
  // Los organizadores suelen añadir premios o la regulación tras "|": nos quedamos con el primer tramo.
  // NFKC: las letras decorativas de Unicode (𝗡𝗲𝗺𝗲 𝗪𝗲𝗲𝗸𝗹𝘆) se muestran y se buscan como texto normal.
  const norm = raw.normalize('NFKC');
  const first = norm.split(/\s+\|\s+/)[0] ?? norm;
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
const IC_REGION: Record<string, string> = {
  naic: 'North America',
  euic: 'Europe',
  laic: 'Latin America',
  ocic: 'Oceania',
};
const KIND: Record<string, string> = {
  regional: 'Regional',
  international: 'International',
  special: 'Special',
};

/**
 * Nombre canónico de los eventos oficiales de Play! Pokémon, para que todas las fuentes coincidan:
 * - "2027 Stuttgart Pokémon VGC Regional Championships" / "Stuttgart Regional 2027" → "Stuttgart Regional 2027"
 * - "Portland Pokémon VGC Regional Championship 2025" → "Portland Regional 2025"
 * - "LAIC 2027" / "2027 Latin America Pokémon VGC International Championships" → "Latin America International 2027"
 * - "Worlds 2023 Yokohama" / "2023 Pokémon VGC World Championships" → "Pokémon World Championships 2023"
 * Devuelve null si el nombre no es de un evento oficial reconocible.
 */
export function canonicalTournamentName(raw: string): string | null {
  const s = cleanTournamentName(raw).replace(/^day\s*\d+\s+/i, '');
  let m =
    /^worlds\s+(\d{4})\b/i.exec(s) ??
    /\b(\d{4})\s+pok[eé]mon\s+(?:vgc|vg|video game)\s+world championships?\b/i.exec(s);
  if (m) return `Pokémon World Championships ${m[1]}`;
  m = /^pok[eé]mon\s+(?:vgc\s+)?world championships?\s+(\d{4})$/i.exec(s);
  if (m) return `Pokémon World Championships ${m[1]}`;
  m = /^(naic|euic|laic|ocic)\s*(\d{4})$/i.exec(s);
  if (m) return `${IC_REGION[m[1]!.toLowerCase()]} International ${m[2]}`;
  // "2027 Ciudad Pokémon VGC Regional Championships"
  m =
    /^(\d{4})\s+(.+?)\s+pok[eé]mon\s+(?:vgc|vg|video game)\s+(regional|international|special)\s+(?:championships?|event)\b/i.exec(
      s,
    );
  if (m) return `${m[2]} ${KIND[m[3]!.toLowerCase()]} ${m[1]}`;
  // "Ciudad Pokémon VGC Regional Championship 2025"
  m =
    /^(.+?)\s+pok[eé]mon\s+(?:vgc|vg|video game)\s+(regional|international|special)\s+(?:championships?|event)\s+(\d{4})$/i.exec(
      s,
    );
  if (m) return `${m[1]} ${KIND[m[2]!.toLowerCase()]} ${m[3]}`;
  // Forma corta ya canónica: "Stuttgart Regional 2027", "Europe International 2025".
  m = /^(.+?)\s+(regional|international|special)s?\s+(\d{4})$/i.exec(s);
  if (m) return `${m[1]} ${KIND[m[2]!.toLowerCase()]} ${m[3]}`;
  return null;
}

export function tournamentId(nombre: string, alias: AliasConfig = EMPTY_ALIAS): string {
  const clean = cleanTournamentName(nombre);
  const canon =
    alias.torneos[toId(clean)] ?? alias.torneos[toId(nombre)] ?? canonicalTournamentName(nombre);
  const slug = slugify(canon ?? clean.replace(/#\s*/g, ' '));
  // Un nombre sin letras latinas (p. ej. solo en japonés) no puede dar un id vacío.
  return slug || `torneo-${sha1(nombre.trim()).slice(0, 10)}`;
}

/** Convierte un nombre de país o código a ISO-3166 alfa-2 en mayúsculas cuando es posible. */
export function normalizeCountry(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw.trim();
  if (/^[a-z]{2}$/i.test(t)) return t.toUpperCase();
  return t || null;
}
