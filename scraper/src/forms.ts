import { toId, type DexLite } from '@pokehall/shared';

/**
 * Traducción de formas escritas "en prosa" (RK9/pokedata: "Landorus [Therian Forme]",
 * Bulbapedia: "Rotom / Wash") al nombre de Showdown ("Landorus-Therian", "Rotom-Wash").
 */

/** Calificadores que equivalen a la forma base. */
const BASE = new Set([
  'male',
  'incarnate',
  'single strike',
  'midday',
  'amped',
  'average size',
  'family of three',
  'curly',
  'unremarkable',
  'teal',
  'gigantamax',
  'plant',
  'west sea',
  'east sea', // forma cosmética: misma especie competitiva
  'red striped',
  'normal',
  'ordinary',
  'aria',
  'baile',
]);

/** Calificadores con sufijo propio que no se deducen quitando palabras genéricas. */
const SPECIAL: Record<string, string> = {
  female: 'F',
  alolan: 'Alola',
  galarian: 'Galar',
  hisuian: 'Hisui',
  paldean: 'Paldea',
  'paldean combat': 'Paldea-Combat',
  'paldean blaze': 'Paldea-Blaze',
  'paldean aqua': 'Paldea-Aqua',
  'rapid strike': 'Rapid-Strike',
  'heat rotom': 'Heat',
  'wash rotom': 'Wash',
  'frost rotom': 'Frost',
  'fan rotom': 'Fan',
  'mow rotom': 'Mow',
  'eternal flower': 'Eternal',
  'family of four': 'Four',
  'low key': 'Low-Key',
  'super size': 'Super',
  'large size': 'Large',
  'small size': 'Small',
  'shadow rider': 'Shadow',
  'ice rider': 'Ice',
  'crowned sword': 'Crowned',
  'crowned shield': 'Crowned',
  'dusk mane': 'Dusk-Mane',
  'dawn wings': 'Dawn-Wings',
  'pom pom': 'Pom-Pom',
};

/** Palabras genéricas que se eliminan del calificador ("Therian Forme" -> "Therian"). */
const GENERIC = /\b(form|forme|style|mask|breed|size|rotom|rider|cloak)\b/g;

function normalizeQualifier(q: string): string {
  return q
    .toLowerCase()
    .replace(/[-–]/g, ' ')
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Sufijo de Showdown para un calificador, o "" si es la forma base. */
export function qualifierSuffix(qualifier: string): string {
  const q = normalizeQualifier(qualifier);
  if (!q) return '';
  const withoutGeneric = q.replace(GENERIC, ' ').replace(/\s+/g, ' ').trim();
  if (BASE.has(q) || BASE.has(withoutGeneric)) return '';
  if (SPECIAL[q]) return SPECIAL[q]!;
  if (SPECIAL[withoutGeneric]) return SPECIAL[withoutGeneric]!;
  const firstWord = q.split(' ')[0]!;
  if (SPECIAL[firstWord]) return SPECIAL[firstWord]!;
  return withoutGeneric
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join('-');
}

/**
 * Nombre de Showdown a partir de "Base" + calificador. Si la Pokédex está disponible y la forma
 * deducida no existe, se devuelve la especie base (mejor una especie correcta que una inventada).
 */
export function speciesWithForm(base: string, qualifier: string | null | undefined, dex: DexLite | null): string {
  const suffix = qualifier ? qualifierSuffix(qualifier) : '';
  const name = suffix ? `${base.trim()}-${suffix}` : base.trim();
  if (!dex || !suffix) return name;
  return dex.species[toId(name)] ? name : base.trim();
}

/** "Basculegion [Female]" -> "Basculegion-F"; "Incineroar" -> "Incineroar". */
export function speciesFromBracketed(raw: string, dex: DexLite | null): string {
  const m = /^(.*?)\s*\[(.+)\]\s*$/.exec(raw.trim());
  return m ? speciesWithForm(m[1]!, m[2]!, dex) : raw.trim();
}
