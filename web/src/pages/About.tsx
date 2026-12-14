import type { Status } from '@pokehall/shared';
import type { ReactNode } from 'react';
import { IconExternal } from '../components/Icons';
import { UpdateIndicator } from '../components/Layout';
import { LogoMark } from '../components/Logo';
import { PageTitle } from '../components/States';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { formatDate } from '../lib/format';
import { SITE } from '../lib/site';

const CREDITOS = [
  { nombre: 'Pokémon Showdown', url: 'https://pokemonshowdown.com/', es: 'Sprites animados y estáticos, Pokédex y datos de movimientos (tipos y categorías). Formato de exportación de equipos.', en: 'Animated and static sprites, Pokédex and move data (types and categories). Team export format.' },
  { nombre: 'Limitless', url: 'https://play.limitlesstcg.com/', es: 'Resultados y listas de equipos de torneos a través de su API pública.', en: 'Tournament results and team lists through its public API.' },
  { nombre: 'PokéPaste', url: 'https://pokepast.es/', es: 'Sets completos de los equipos publicados por jugadores y creadores.', en: 'Full sets of teams published by players and creators.' },
  { nombre: 'PokéAPI', url: 'https://pokeapi.co/', es: 'Nombres en español de movimientos, habilidades y objetos.', en: 'Spanish names for moves, abilities and items.' },
  { nombre: 'VGCPastes', url: 'https://x.com/VGCPastes', es: 'Repositorio comunitario de equipos de Pokémon Champions (fuente principal de los equipos de las regulaciones M-A a M-D).', en: 'Community repository of Pokémon Champions teams (main source for regulations M-A to M-D).' },
  { nombre: 'Smogon', url: 'https://www.smogon.com/', es: 'Formatos individuales OU y National Dex.', en: 'OU and National Dex singles formats.' },
];

export default function AboutPage() {
  const { lang, t } = useI18n();
  const status = useData<Status>('status.json').data;
  const es = lang === 'es';
  return (
    <article className="mx-auto max-w-3xl">
      <PageTitle title={t('nav.acerca')} subtitle={SITE.lema} />
      <div className="mx-auto mb-10 w-fit">
        <LogoMark size={80} />
      </div>

      <Section title={es ? '¿Qué es PokeHall?' : 'What is PokeHall?'}>
        <p>
          {es
            ? 'PokeHall es un salón de honor para el competitivo de Pokémon. Recoge el top 5 de cada torneo, en VGC (Escarlata/Púrpura y Pokémon Champions), Smogon OU y National Dex, y lo presenta como registros del Hall de la Fama: equipos completos, sets y placas de honor de quienes los llevaron a lo más alto.'
            : 'PokeHall is a hall of honor for competitive Pokémon. It collects the top 5 of every tournament in VGC (Scarlet/Violet and Pokémon Champions), Smogon OU and National Dex, and presents them as Hall of Fame entries: full teams, sets and plaques of honor for the players who took them to the top.'}
        </p>
        <p>
          {es
            ? 'Los datos se actualizan solos cada 6 horas desde fuentes públicas, se deduplican entre fuentes y se publican como archivos estáticos. No hay cuentas, ni anuncios, ni rastreadores.'
            : 'Data updates itself every 6 hours from public sources, is deduplicated across sources and published as static files. No accounts, no ads, no trackers.'}
        </p>
        <UpdateIndicator compact />
        {status && (
          <ul className="mt-2 grid gap-1 text-xs text-[var(--text-faint)]">
            {status.fuentes.map((f) => (
              <li key={f.fuente}>
                <span className={f.ok ? 'text-emerald-400' : 'text-red-400'} aria-hidden>
                  ●
                </span>{' '}
                {f.fuente}: {f.omitida ? (es ? 'omitida' : 'skipped') : f.ok ? 'OK' : f.errores[0]}
              </li>
            ))}
            <li>
              {es ? 'Última ejecución' : 'Last run'}: {formatDate(status.fecha, lang, { dateStyle: 'medium', timeStyle: 'short' })}
            </li>
          </ul>
        )}
      </Section>

      <Section title={es ? 'Aviso' : 'Disclaimer'}>
        <p className="rounded-2xl border border-[var(--border-strong)] bg-[rgb(212_166_42/0.06)] p-4">
          {es
            ? 'PokeHall es un proyecto fan, no oficial y sin fines de lucro. No está afiliado ni respaldado por Nintendo, The Pokémon Company, Creatures Inc. ni GAME FREAK inc. Pokémon y los nombres de los personajes son marcas registradas de sus respectivos dueños. Todo el arte del sitio (emblema, columnas, pedestales, medallas) es original.'
            : 'PokeHall is an unofficial, non-profit fan project. It is not affiliated with or endorsed by Nintendo, The Pokémon Company, Creatures Inc. or GAME FREAK inc. Pokémon and character names are trademarks of their respective owners. All site artwork (emblem, columns, pedestals, medals) is original.'}
        </p>
      </Section>

      <Section title={es ? 'Créditos' : 'Credits'}>
        <ul className="grid gap-3">
          {CREDITOS.map((c) => (
            <li key={c.nombre} className="marble rounded-2xl p-4">
              <a href={c.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-display font-semibold text-[var(--accent)] hover:underline">
                {c.nombre} <IconExternal size={14} />
              </a>
              <p className="mt-1 text-sm text-[var(--text-muted)]">{es ? c.es : c.en}</p>
            </li>
          ))}
        </ul>
        <p className="text-sm text-[var(--text-muted)]">
          {es
            ? 'Gracias a cada jugador y creador que comparte sus equipos: este Hall existe por vosotros.'
            : 'Thanks to every player and creator who shares their teams: this Hall exists because of you.'}
        </p>
      </Section>

      <Section title={es ? 'Perfiles y privacidad' : 'Profiles and privacy'}>
        <p>
          {es
            ? 'Las placas de honor se generan automáticamente a partir de resultados públicos. Solo se muestran placas detalladas y redes sociales de jugadores de la división Masters; de los jugadores Junior y Senior (menores de edad) solo aparece el resultado, sin perfil ni redes.'
            : 'Plaques of honor are generated automatically from public results. Detailed plaques and social links are shown only for Masters division players; for Junior and Senior players (minors) only the result appears, without a profile or social links.'}
        </p>
        <div className="flex flex-wrap gap-3">
          <a className="btn btn-gold" href={SITE.solicitarPerfil} target="_blank" rel="noreferrer">
            {es ? 'Solicitar o completar mi perfil' : 'Request or complete my profile'} <IconExternal size={14} />
          </a>
          <a className="btn btn-ghost" href={SITE.ocultarPerfil} target="_blank" rel="noreferrer">
            {es ? 'Pedir que oculten mi perfil' : 'Ask to hide my profile'} <IconExternal size={14} />
          </a>
          <a className="btn btn-ghost" href={SITE.reportarError} target="_blank" rel="noreferrer">
            {es ? 'Reportar un error' : 'Report an error'} <IconExternal size={14} />
          </a>
        </div>
        <p className="text-sm text-[var(--text-muted)]">
          {es
            ? 'Si pides ocultar tu perfil, tu nombre se sustituye por "Jugador oculto" en todos los equipos en la siguiente actualización.'
            : 'If you ask to hide your profile, your name is replaced by "Hidden player" on every team in the next update.'}
        </p>
      </Section>

      <Section title={es ? 'Código abierto' : 'Open source'}>
        <p>
          {es ? 'Todo el código y los datos están en ' : 'All code and data live on '}
          <a href={SITE.repo} className="text-[var(--accent)] hover:underline" target="_blank" rel="noreferrer">
            GitHub
          </a>
          {es ? '. Git es la base de datos: cada actualización queda registrada como un commit.' : '. Git is the database: every update is recorded as a commit.'}
        </p>
      </Section>
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-10 space-y-3 leading-relaxed">
      <h2 className="gold-text text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
