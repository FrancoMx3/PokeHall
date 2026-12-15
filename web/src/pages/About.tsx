import type { Status } from '@pokehall/shared';
import type { ReactNode } from 'react';
import { IconExternal } from '../components/Icons';
import { Contact } from '../components/Contact';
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
  {nombre:'Victory Road',url:'https://victoryroad.pro/champions-replica/',es:'Réplicas, códigos de alquiler y clasificaciones ampliadas.',en:'Replica teams, rental codes and extended standings.'},
  {nombre:'Liberty Note',url:'https://liberty-note.com/category/pokemon-champions/double-battle-champions/top-result-champions/',es:'Clasificaciones e informes japoneses. Los sets se traducen con el vocabulario de PokéAPI.',en:'Japanese standings and reports. Sets localized using PokéAPI names.'},
  {nombre:'Pikalytics',url:'https://www.pikalytics.com/',es:'Uso en partidas clasificatorias y tasas de victoria en torneos. Muestras independientes del Top 5.',en:'Ranked usage and tournament win rates, independent of the Top 5 sample.'},
  { nombre: 'PokéAPI', url: 'https://pokeapi.co/', es: 'Nombres en español de movimientos, habilidades y objetos.', en: 'Spanish names for moves, abilities and items.' },
  { nombre: 'VGCPastes', url: 'https://x.com/VGCPastes', es: 'Repositorio comunitario de equipos: Pokémon Champions (M-A a M-D) y el archivo de Escarlata y Púrpura (regulaciones A a J).', en: 'Community team repository: Pokémon Champions (M-A to M-D) and the Scarlet & Violet archive (regulations A to J).' },
  { nombre: 'pokedata.ovh', url: 'https://www.pokedata.ovh/', es: 'Clasificaciones y listas de equipos abiertas de los eventos oficiales de Play! Pokémon (Regionales, Internacionales y Mundiales) desde 2023, en Masters, Senior y Junior.', en: 'Standings and open team lists of official Play! Pokémon events (Regionals, Internationals and Worlds) since 2023, in Masters, Senior and Junior.' },
  { nombre: 'Bulbapedia', url: 'https://bulbapedia.bulbagarden.net/wiki/World_Championships', es: 'Equipos campeones del Mundial de VGC desde 2009, con fechas y series de cada año. Contenido bajo licencia CC BY-NC-SA 2.5.', en: 'VGC World Championship winning teams since 2009, with each year\'s dates and series. Content licensed under CC BY-NC-SA 2.5.' },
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
            ? 'PokeHall recoge el top 5 de cada torneo de VGC, desde los primeros Mundiales (2009) hasta Pokémon Champions, ordenado por el juego en que se disputó y su regulación. Para cada equipo guarda las seis especies, los sets cuando la fuente los publica, el jugador y el puesto; y con todo ello calcula el uso de cada Pokémon y un perfil por jugador.'
            : 'PokeHall collects the top 5 of every VGC tournament, from the first World Championships (2009) to Pokémon Champions, organized by the game it was played on and its regulation. For each team it stores the six species, the sets when the source publishes them, the player and the placing; from all of that it computes each Pokémon\'s usage and a profile per player.'}
        </p>
        <p>
          {es
            ? 'Los datos se actualizan solos cada 3 horas desde fuentes públicas, se deduplican entre fuentes y se publican como archivos estáticos. No hay cuentas, ni anuncios, ni rastreadores.'
            : 'Data updates itself every 3 hours from public sources, is deduplicated across sources and published as static files. No accounts, no ads, no trackers.'}
        </p>
        <UpdateIndicator compact />
        {status && (
          <ul className="mt-2 grid gap-1 text-xs text-[var(--text-faint)]">
            {status.fuentes.map((f) => (
              <li key={f.fuente}>
                <span className={f.ok ? 'text-emerald-500' : 'text-red-500'} aria-hidden>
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
        <p className="rounded-2xl border border-[var(--border-strong)] bg-[var(--hover)] p-4">
          {es
            ? 'PokeHall es un proyecto fan, no oficial y sin fines de lucro. No está afiliado ni respaldado por Nintendo, The Pokémon Company, Creatures Inc. ni GAME FREAK inc. Pokémon y los nombres de los personajes son marcas registradas de sus respectivos dueños. Todo el arte del sitio (emblema, columnas, pedestales, medallas) es original.'
            : 'PokeHall is an unofficial, non-profit fan project. It is not affiliated with or endorsed by Nintendo, The Pokémon Company, Creatures Inc. or GAME FREAK inc. Pokémon and character names are trademarks of their respective owners. All site artwork (emblem, columns, pedestals, medals) is original.'}
        </p>
      </Section>

      <Section title={es ? 'Créditos' : 'Credits'}>
        <ul className="grid gap-3">
          {CREDITOS.map((c) => (
            <li key={c.nombre} className="panel rounded-2xl p-4">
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
            ? 'Los perfiles se generan automáticamente a partir de resultados públicos. Solo se muestran perfiles detallados y redes sociales de jugadores de la división Masters; de los jugadores Junior y Senior (menores de edad) solo aparece el resultado, sin perfil ni redes.'
            : 'Profiles are generated automatically from public results. Detailed profiles and social links are shown only for Masters division players; for Junior and Senior players (minors) only the result appears, without a profile or social links.'}
        </p>
        <p>
          {es
            ? 'Escríbeme para completar u ocultar tu perfil o para avisarme de un error en los datos.'
            : 'Email me to complete or hide your profile, or to report a data error.'}
        </p>
        <Contact />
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
      <h2 className="ink text-2xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}
