import type {
  Equipo,
  EquipoRef,
  JugadorDetalle,
  Manifest,
  MetaStats,
  Recientes,
  Status,
  TorneoDetalle,
} from '@pokehall/shared';
import { toId } from '@pokehall/shared';
import { DataNotFound, type Loader } from './data';

/** Lenguaje visual del Hall: dorado, título "PokeHall" y pie fijo. */
export const GOLD = 0xd4a62a;
export const FOOTER = { text: 'PokeHall · Hall de la Fama' };
const MAX = 5;
const MEDAL = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];

export type Lang = 'es' | 'en';
export type Option = { name: string; value: string | number; focused?: boolean };

export interface Embed {
  title?: string;
  description?: string;
  url?: string;
  color?: number;
  fields?: { name: string; value: string; inline?: boolean }[];
  footer?: { text: string };
  timestamp?: string;
  author?: { name: string };
  thumbnail?: { url: string };
}

export interface MessageData {
  embeds: Embed[];
  components?: unknown[];
  flags?: number;
}

export interface Ctx {
  load: Loader;
  siteUrl: string;
  lang: Lang;
}

const T = {
  es: {
    sinResultados: 'Ningún registro del Hall coincide con esa búsqueda.',
    verWeb: 'Ver en PokeHall',
    resultados: (n: number, total: number) => `Mostrando ${n} de ${total} registros`,
    torneoNoEncontrado: 'No encontré ese torneo.',
    puestoNoEncontrado: (p: number) => `Ese torneo no tiene registrado el puesto ${p}.`,
    jugadorNoEncontrado: 'No encontré a ese jugador en el Hall.',
    limitado: 'Por privacidad, solo mostramos placas detalladas de la división Masters.',
    titulos: 'Títulos',
    finales: 'Finales',
    top5: 'Top 5',
    mejores: 'Últimos resultados',
    pokemon: 'Pokémon más usados',
    redes: 'Redes',
    estado: 'Estado de los datos',
    actualizado: 'Última actualización',
    desactualizado: '⚠️ Los datos tienen más de 48 h: el recolector podría estar fallando.',
    fuentes: 'Fuentes',
    totales: 'Totales',
    meta: (r: string, n: number) => `Uso en el top 5 de ${r} (${n} equipos)`,
    jugadores: 'jugadores',
    equipos: 'equipos',
    torneos: 'torneos',
    error: 'El Hall no pudo responder ahora mismo. Inténtalo de nuevo en unos minutos.',
    puesto: ['Campeón', 'Subcampeón', '3.er puesto', '4.º puesto', '5.º puesto'],
  },
  en: {
    sinResultados: 'No Hall entry matches that search.',
    verWeb: 'View on PokeHall',
    resultados: (n: number, total: number) => `Showing ${n} of ${total} entries`,
    torneoNoEncontrado: "I couldn't find that tournament.",
    puestoNoEncontrado: (p: number) => `That tournament has no recorded placement ${p}.`,
    jugadorNoEncontrado: "I couldn't find that player in the Hall.",
    limitado: 'For privacy, detailed plaques are only shown for the Masters division.',
    titulos: 'Titles',
    finales: 'Finals',
    top5: 'Top 5',
    mejores: 'Latest results',
    pokemon: 'Most used Pokémon',
    redes: 'Social',
    estado: 'Data status',
    actualizado: 'Last update',
    desactualizado: '⚠️ Data is older than 48 h: the collector may be failing.',
    fuentes: 'Sources',
    totales: 'Totals',
    meta: (r: string, n: number) => `Top 5 usage in ${r} (${n} teams)`,
    jugadores: 'players',
    equipos: 'teams',
    torneos: 'tournaments',
    error: "The Hall couldn't answer right now. Please try again in a few minutes.",
    puesto: ['Champion', 'Runner-up', '3rd place', '4th place', '5th place'],
  },
};

export const langFromLocale = (locale?: string): Lang => (locale?.startsWith('en') ? 'en' : 'es');

const opt = (options: Option[] | undefined, name: string) => options?.find((o) => o.name === name)?.value;

function linkButton(label: string, url: string) {
  return [{ type: 1, components: [{ type: 2, style: 5, label, url }] }];
}

function embed(e: Embed): Embed {
  return { color: GOLD, footer: FOOTER, ...e, title: e.title ? `PokeHall · ${e.title}` : 'PokeHall' };
}

function message(ctx: Ctx, embeds: Embed[], url?: string): MessageData {
  return { embeds, components: linkButton(T[ctx.lang].verWeb, url ?? ctx.siteUrl) };
}

function notice(ctx: Ctx, text: string): MessageData {
  return { embeds: [embed({ description: text })], flags: 64 };
}

const fmtDate = (iso: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'es-ES', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${iso.slice(0, 10)}T12:00:00Z`));

const teamUrl = (ctx: Ctx, r: string, id: string) => `${ctx.siteUrl}/equipo/${r}/${id}`;

// ------------------------------------------------------------------ /buscar
export async function buscar(ctx: Ctx, options: Option[] = []): Promise<MessageData> {
  const t = T[ctx.lang];
  const pokemon = opt(options, 'pokemon') ? toId(String(opt(options, 'pokemon'))) : null;
  const reg = opt(options, 'regulacion') ? String(opt(options, 'regulacion')) : null;
  const jugador = opt(options, 'jugador') ? toId(String(opt(options, 'jugador'))) : null;
  const puesto = opt(options, 'puesto') ? Number(opt(options, 'puesto')) : null;

  // Elegimos el índice más pequeño que sirva para la búsqueda.
  let refs: EquipoRef[];
  try {
    if (pokemon) refs = await ctx.load<EquipoRef[]>(`pokemon/${pokemon}.json`);
    else if (reg) refs = await ctx.load<EquipoRef[]>(`bot/reg/${reg}.json`);
    else if (jugador) {
      const manifest = await ctx.load<Manifest>('manifest.json');
      const lists = await Promise.all(
        manifest.regulaciones.filter((r) => r.equipos > 0).map((r) => ctx.load<EquipoRef[]>(`bot/reg/${r.id}.json`).catch(() => [])),
      );
      refs = lists.flat();
    } else refs = (await ctx.load<Recientes>('recientes.json')).campeones;
  } catch (err) {
    if (err instanceof DataNotFound) return notice(ctx, t.sinResultados);
    throw err;
  }

  const matches = refs
    .filter((r) => (!reg || r.r === reg) && (!puesto || r.p === puesto) && (!jugador || toId(r.j).includes(jugador) || r.jid.includes(jugador)))
    .sort((a, b) => b.f.localeCompare(a.f) || a.p - b.p);
  if (!matches.length) return notice(ctx, t.sinResultados);

  const shown = matches.slice(0, MAX);
  const params = new URLSearchParams();
  if (reg) params.set('reg', reg);
  if (pokemon) params.set('pk', pokemon);
  if (jugador) params.set('jugador', String(opt(options, 'jugador')));
  if (puesto) params.set('puesto', String(puesto));
  const url = `${ctx.siteUrl}/buscar${params.size ? `?${params}` : ''}`;
  return message(
    ctx,
    [
      embed({
        title: ctx.lang === 'en' ? 'Search' : 'Búsqueda',
        url,
        description: t.resultados(shown.length, matches.length),
        fields: shown.map((r) => ({
          name: `${MEDAL[r.p - 1]} ${r.j} — ${r.tn}`.slice(0, 256),
          value: `${r.e.join(' · ')}\n${fmtDate(r.f, ctx.lang)} · ${r.r.toUpperCase()} · [${t.verWeb}](${teamUrl(ctx, r.r, r.id)})`.slice(0, 1024),
        })),
      }),
    ],
    url,
  );
}

// ------------------------------------------------------------------ /equipo
function setLine(p: Equipo['pokemon'][number]): string {
  const parts = [p.habilidad, p.teratipo ? `Tera ${p.teratipo}` : null, p.naturaleza].filter(Boolean).join(' · ');
  const moves = p.movimientos.length ? `\n${p.movimientos.map((m) => `• ${m}`).join('\n')}` : '';
  return `${parts || '—'}${moves}`.slice(0, 1024);
}

export async function equipo(ctx: Ctx, options: Option[] = []): Promise<MessageData> {
  const t = T[ctx.lang];
  const torneoId = String(opt(options, 'torneo') ?? '');
  const puesto = Number(opt(options, 'puesto') ?? 1);
  let detalle: TorneoDetalle;
  try {
    detalle = await ctx.load<TorneoDetalle>(`torneo/${toIdSlug(torneoId)}.json`);
  } catch (err) {
    if (err instanceof DataNotFound) return notice(ctx, t.torneoNoEncontrado);
    throw err;
  }
  const e = detalle.equipos.find((x) => x.puesto === puesto && x.division === 'masters') ?? detalle.equipos.find((x) => x.puesto === puesto);
  if (!e) return notice(ctx, t.puestoNoEncontrado(puesto));
  const url = teamUrl(ctx, e.regulacion, e.id);
  return message(
    ctx,
    [
      embed({
        title: `${MEDAL[e.puesto - 1]} ${t.puesto[e.puesto - 1]} · ${e.jugador_nombre}`,
        url,
        author: { name: `${detalle.torneo.nombre} · ${fmtDate(e.fecha, ctx.lang)} · ${e.regulacion.toUpperCase()}` },
        fields: e.pokemon.map((p) => ({ name: `${p.especie}${p.objeto ? ` @ ${p.objeto}` : ''}`.slice(0, 256), value: setLine(p), inline: true })),
      }),
    ],
    url,
  );
}

/** El autocompletado envía el id; si alguien escribe el nombre, lo convertimos a slug. */
function toIdSlug(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// ------------------------------------------------------------------ /jugador
type BotJugador = [id: string, nombre: string, perfil: 0 | 1, titulos: number, top5: number];

export async function jugador(ctx: Ctx, options: Option[] = []): Promise<MessageData> {
  const t = T[ctx.lang];
  const q = String(opt(options, 'nombre') ?? '');
  const list = await ctx.load<BotJugador[]>('bot/jugadores.json');
  const qid = toId(q);
  const found = list.find((j) => j[0] === q || j[0] === qid) ?? list.find((j) => toId(j[1]) === qid) ?? list.find((j) => toId(j[1]).includes(qid));
  if (!found || !qid) return notice(ctx, t.jugadorNoEncontrado);
  if (!found[2]) return notice(ctx, `**${found[1]}** — ${t.titulos}: ${found[3]} · ${t.top5}: ${found[4]}\n${t.limitado}`);
  const d = await ctx.load<JugadorDetalle>(`jugador/${found[0]}.json`);
  const url = `${ctx.siteUrl}/jugador/${d.jugador.id}`;
  const redes = Object.entries(d.jugador.redes)
    .filter(([, v]) => v)
    .map(([k, v]) => `[${k === 'twitter' ? 'X' : k}](${v})`)
    .join(' · ');
  const fields = [
    { name: `🏆 ${t.titulos}`, value: String(d.resumen.titulos), inline: true },
    { name: `🥈 ${t.finales}`, value: String(d.resumen.podios), inline: true },
    { name: `⭐ ${t.top5}`, value: String(d.resumen.top5), inline: true },
    {
      name: t.mejores,
      value: d.equipos
        .slice(0, MAX)
        .map((e) => `${MEDAL[e.puesto - 1]} [${fmtDate(e.fecha, ctx.lang)} · ${e.regulacion.toUpperCase()}](${teamUrl(ctx, e.regulacion, e.id)})`)
        .join('\n')
        .slice(0, 1024),
    },
    { name: t.pokemon, value: d.pokemon_top.slice(0, 6).map((p) => `${p.especie} ×${p.usos}`).join(' · ').slice(0, 1024) || '—' },
  ];
  if (redes) fields.push({ name: t.redes, value: redes });
  return message(ctx, [embed({ title: `${d.jugador.nombre}${d.jugador.pais ? ` · ${d.jugador.pais}` : ''}`, url, fields })], url);
}

// ------------------------------------------------------------------ /meta
export async function meta(ctx: Ctx, options: Option[] = []): Promise<MessageData> {
  const t = T[ctx.lang];
  let reg = opt(options, 'regulacion') ? String(opt(options, 'regulacion')) : null;
  const manifest = await ctx.load<Manifest>('manifest.json');
  if (!reg) reg = (manifest.regulaciones.find((r) => r.actual && r.equipos > 0) ?? manifest.regulaciones.find((r) => r.equipos > 0))?.id ?? null;
  if (!reg) return notice(ctx, t.sinResultados);
  let stats: MetaStats;
  try {
    stats = await ctx.load<MetaStats>(`meta/${reg}.json`);
  } catch (err) {
    if (err instanceof DataNotFound) return notice(ctx, t.sinResultados);
    throw err;
  }
  const nombre = manifest.regulaciones.find((r) => r.id === reg)?.nombre ?? reg;
  const url = `${ctx.siteUrl}/meta/${reg}`;
  const lines = stats.especies.slice(0, 12).map((s, i) => {
    const bar = '█'.repeat(Math.max(1, Math.round(s.pct / 10))).padEnd(10, '░');
    return `\`${String(i + 1).padStart(2)}\` \`${bar}\` **${s.especie}** ${s.pct}%`;
  });
  return message(ctx, [embed({ title: 'Meta', url, description: `${t.meta(nombre, stats.equipos)}\n\n${lines.join('\n')}` })], url);
}

// ------------------------------------------------------------------ /estado
export async function estado(ctx: Ctx): Promise<MessageData> {
  const t = T[ctx.lang];
  const status = await ctx.load<Status>('status.json');
  const unix = Math.floor(Date.parse(status.fecha) / 1000);
  const stale = Date.now() - Date.parse(status.fecha) > 48 * 3600_000;
  const fuentes = status.fuentes.map((f) => `${f.ok ? '🟢' : '🔴'} ${f.fuente}${f.ok ? '' : `: ${f.errores[0]?.slice(0, 80) ?? ''}`}`).join('\n');
  return message(ctx, [
    embed({
      title: t.estado,
      description: `${t.actualizado}: <t:${unix}:F> (<t:${unix}:R>)${stale ? `\n\n${t.desactualizado}` : ''}`,
      fields: [
        { name: t.totales, value: `${status.totales.torneos} ${t.torneos} · ${status.totales.equipos} ${t.equipos} · ${status.totales.jugadores} ${t.jugadores}` },
        { name: t.fuentes, value: fuentes.slice(0, 1024) || '—' },
      ],
      timestamp: status.fecha,
    }),
  ]);
}

// ------------------------------------------------------------------ Autocompletado
type BotTorneo = [id: string, nombre: string, fecha: string, reg: string, jugadores: number];
type BotEspecie = [id: string, nombre: string, usos: number];

function rankMatches<T>(items: T[], label: (x: T) => string, q: string): T[] {
  const id = toId(q);
  if (!id) return items.slice(0, 25);
  const starts: T[] = [];
  const contains: T[] = [];
  for (const it of items) {
    const l = toId(label(it));
    if (l.startsWith(id)) starts.push(it);
    else if (l.includes(id)) contains.push(it);
    if (starts.length >= 25) break;
  }
  return [...starts, ...contains].slice(0, 25);
}

export async function autocomplete(ctx: Ctx, command: string, options: Option[] = []): Promise<{ name: string; value: string }[]> {
  const focused = options.find((o) => o.focused);
  if (!focused) return [];
  const q = String(focused.value ?? '');
  switch (focused.name) {
    case 'pokemon': {
      const list = await ctx.load<BotEspecie[]>('bot/especies.json');
      return rankMatches(list, (x) => x[1], q).map((x) => ({ name: `${x[1]} (${x[2]})`, value: x[0] }));
    }
    case 'regulacion': {
      const m = await ctx.load<Manifest>('manifest.json');
      return rankMatches(
        m.regulaciones.filter((r) => r.equipos > 0),
        (r) => `${r.nombre} ${r.corto} ${r.id}`,
        q,
      ).map((r) => ({ name: `${r.nombre} · ${r.juego}`.slice(0, 100), value: r.id }));
    }
    case 'torneo': {
      const list = await ctx.load<BotTorneo[]>('bot/torneos.json');
      return rankMatches(list, (x) => x[1], q).map((x) => ({ name: `${x[1]} · ${x[2]}`.slice(0, 100), value: x[0] }));
    }
    case 'nombre':
    case 'jugador': {
      const list = await ctx.load<BotJugador[]>('bot/jugadores.json');
      return rankMatches(list, (x) => x[1], q).map((x) => ({ name: x[1].slice(0, 100), value: command === 'jugador' ? x[0] : x[1] }));
    }
    default:
      return [];
  }
}

export function errorMessage(ctx: Ctx): MessageData {
  return notice(ctx, T[ctx.lang].error);
}

export const HANDLERS: Record<string, (ctx: Ctx, options?: Option[]) => Promise<MessageData>> = {
  buscar,
  equipo,
  jugador,
  meta,
  estado,
};
