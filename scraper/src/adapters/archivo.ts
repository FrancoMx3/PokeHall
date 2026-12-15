import { load } from 'cheerio';
import { RegistroSchema, toId, type Registro, type DexLite } from '@pokehall/shared';
export const limpio = (s: string) => s.replace(/\s+/g, ' ').trim();
export const codigo = (s: string) =>
  /^[A-Z0-9]{6,12}$/.test(s.replace(/\s/g, '')) ? s.replace(/\s/g, '') : null;
export function enlace(raw: string | undefined, base: string, hosts = [new URL(base).hostname]) {
  if (!raw) return null;
  try {
    const u = new URL(raw, base);
    if (
      u.protocol !== 'https:' ||
      u.username ||
      u.password ||
      u.port ||
      !hosts.includes(u.hostname)
    )
      return null;
    u.hash = '';
    u.search = '';
    return u.href;
  } catch {
    return null;
  }
}
export function pagina(html: string, url: string, patron: RegExp) {
  const $ = load(html);
  return [
    ...new Set(
      $('a[href]')
        .toArray()
        .flatMap((a) => {
          const href = enlace($(a).attr('href'), url);
          return href && patron.test(new URL(href).pathname) ? [href] : [];
        }),
    ),
  ];
}
export function especie(file: string | undefined, dex: DexLite) {
  const raw = file?.split('/').pop()?.split('.')[0] ?? '';
  return dex.species[toId(raw)]?.name ?? '';
}
export function agregar(lista: Registro[], registro: Registro) {
  const result = RegistroSchema.safeParse(registro);
  if (result.success) lista.push(result.data);
}
