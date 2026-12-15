import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  expandir,
  toId,
  type IndiceEquipos,
  type Biblioteca,
  type Registro,
  type Manifest,
} from '@pokehall/shared';
import { useData, useDataMany } from '../lib/data';
import { useI18n } from '../i18n';
import { formatDate, formatNumber } from '../lib/format';
import { PageTitle, Loading, ErrorState } from './States';
import { Sprite } from './Sprite';
import { Combobox } from './Combobox';
import { DebouncedInput } from './DebouncedInput';
import { CopyButton } from './CopyButton';
import { filtrarListas, type Modo } from '../lib/explore';
import { groupRegs, juegoName } from '../lib/regs';

const marcas = {
  victory: 'Victory Road',
  liberty: 'Liberty Note',
  limitless: 'Limitless',
  vgcpastes: 'VGCPastes',
  top5: 'Top 5',
};
const BATCH = 18;
export function ExtendedSearch({ mode }: { mode: Modo | 'todos' }) {
  const { lang, t } = useI18n(),
    es = lang === 'es';
  const [params, set] = useSearchParams();
  const [limit, more] = useState(BATCH);
  const [filtersOpen, showFilters] = useState(false);
  const reg = params.get('reg') ?? '',
    q = params.get('q') ?? '';
  const change = (obj: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(obj))
      if (v) next.set(k, v);
      else next.delete(k);
    set(next, { replace: true });
    more(BATCH);
  };
  const { data, error, loading } = useData<Biblioteca>('biblioteca/index.json');
  const manifest = useData<Manifest>('manifest.json');
  const juego = params.get('juego') ?? 'todos';
  const regs = reg.split(',').filter(Boolean);
  const grupos = groupRegs(manifest.data, () => true);
  const delJuego = (id: string) =>
    juego === 'todos' ||
    grupos.some((g) => g.juego.id === juego && g.regs.some((r) => r.id === id));
  const disponibles =
    data?.grupos.filter(
      (g) => g.modos.todos > 0 && (mode === 'todos' || mode === 'general' || g.modos[mode] > 0),
    ) ?? [];
  const paths = disponibles
    .filter((g) => delJuego(g.reg) && (!reg || regs.includes(g.reg)))
    .map((g) => 'biblioteca/' + g.reg + '-todos.json');
  const items = useDataMany<IndiceEquipos>(paths);
  const todos = useMemo(() => {
    const rows = items.data?.flatMap(expandir) ?? [];
    return mode === 'todos'
      ? rows
      : rows.filter((r) =>
          mode === 'ampliado'
            ? r.clase === 'resultado'
            : mode === 'alquiler'
              ? r.alquiler
              : mode === 'japon'
                ? r.origen === 'liberty'
                : r.origen === 'top5',
        );
  }, [items.data, mode]);
  const resultados = useMemo(() => filtrarListas(todos, params), [todos, params]);
  const eventos = useMemo(() => [...new Set(todos.map((r) => r.titulo))], [todos]);
  const options = useMemo(() => {
    const mons = new Map<string, number>();
    for (const r of todos) for (const name of r.pokemon) mons.set(name, (mons.get(name) ?? 0) + 1);
    return [...mons]
      .sort((a, b) => b[1] - a[1])
      .map(([name, n]) => ({
        value: toId(name),
        label: name,
        icon: <Sprite especie={name} animated={false} size={26} />,
        hint: String(n),
      }));
  }, [todos]);
  if (error) return <ErrorState error={error} />;
  if (loading || manifest.loading || !data) return <Loading />;
  if (manifest.error) return <ErrorState error={manifest.error} />;
  const japanese = mode === 'japon';
  const metaReg = disponibles.find(
    (g) => g.japon.muestra && g.reg !== 'otros' && (!reg || g.reg === reg),
  )?.reg;
  return (
    <div>
      <div className="grid min-w-0 grid-cols-1 items-start gap-6 lg:grid-cols-[288px_minmax(0,1fr)]">
        <div className="min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
          <button
            type="button"
            className="btn btn-ghost w-full justify-between lg:!hidden"
            aria-controls="extra-filters"
            aria-expanded={filtersOpen}
            onClick={() => showFilters(!filtersOpen)}
          >
            <span>
              {es ? 'Filtros' : 'Filters'} ·{' '}
              {reg && reg !== 'otros' ? reg.toUpperCase() : es ? 'Regulación' : 'Regulation'}
            </span>
            <span aria-hidden>{filtersOpen ? '−' : '+'}</span>
          </button>
          <aside
            id="extra-filters"
            className={
              'panel mt-3 rounded-2xl p-4 space-y-4 lg:mt-0 lg:block ' +
              (filtersOpen ? 'block' : 'hidden')
            }
          >
            <label className="block">
              <span className="label">{t('buscar.juego')}</span>
              <select
                className="input"
                value={juego}
                onChange={(e) => change({ juego: e.target.value, reg: '', evento: '', torneo: '' })}
              >
                <option value="todos">{es ? 'Todos los juegos' : 'All games'}</option>
                {grupos.map(({ juego: j }) => (
                  <option key={j.id} value={j.id}>
                    {juegoName(j, lang)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="label">{t('nav.buscar')}</span>
              <DebouncedInput
                value={q}
                type="search"
                placeholder={
                  mode === 'ampliado'
                    ? es
                      ? 'Jugador, torneo o Pokémon'
                      : 'Player, tournament or Pokémon'
                    : es
                      ? 'Jugador, código o movimiento'
                      : 'Player, code or move'
                }
                onChange={(q) => change({ q })}
              />
            </label>
            <label className="block">
              <span className="label">{t('buscar.regulacion')}</span>
              <select
                className="input"
                value={reg}
                onChange={(e) => change({ reg: e.target.value, evento: '' })}
              >
                <option value="">{es ? 'Todas las regulaciones' : 'All regulations'}</option>
                {regs.length > 1 && <option value={reg}>{reg.toUpperCase()}</option>}
                {grupos.map(({ juego, regs }) => {
                  const choices = regs.filter(
                    (r) => delJuego(r.id) && disponibles.some((g) => r.id === g.reg),
                  );
                  return choices.length ? (
                    <optgroup key={juego.id} label={juegoName(juego, lang)}>
                      {choices.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.corto} ·{' '}
                          {mode === 'general'
                            ? r.equipos
                            : mode === 'todos'
                              ? disponibles.find((g) => g.reg === r.id)?.total
                              : disponibles.find((g) => g.reg === r.id)?.modos[mode]}
                        </option>
                      ))}
                    </optgroup>
                  ) : null;
                })}
                {disponibles
                  .filter(
                    (g) =>
                      delJuego(g.reg) && !grupos.some((gr) => gr.regs.some((r) => r.id === g.reg)),
                  )
                  .map((g) => (
                    <option key={g.reg} value={g.reg}>
                      {g.reg === 'otros'
                        ? es
                          ? 'Sin confirmar'
                          : 'Unconfirmed'
                        : g.reg.toUpperCase()}
                    </option>
                  ))}
              </select>
            </label>
            <Combobox
              label="Pokémon"
              placeholder={es ? 'Añadir al equipo…' : 'Add Pokémon…'}
              max={6}
              options={options}
              values={(params.get('pk') ?? '').split(',').filter(Boolean)}
              onChange={(values) => change({ pk: values.slice(0, 6).join(',') })}
            />
            <Combobox
              label={es ? 'Excluir Pokémon' : 'Exclude Pokémon'}
              placeholder={es ? 'No mostrar equipos con…' : 'Exclude teams with…'}
              options={options}
              values={(params.get('sin') ?? params.get('excluir') ?? '').split(',').filter(Boolean)}
              onChange={(v) => change({ sin: v.join(','), excluir: '' })}
            />
            <label className="block">
              <span className="label">{t('buscar.jugador')}</span>
              <DebouncedInput
                value={params.get('jugador') ?? ''}
                onChange={(jugador) => change({ jugador })}
              />
            </label>
            <Combobox
              label={es ? 'Aplicar la build a' : 'Match build on'}
              placeholder={es ? 'Cualquier integrante' : 'Any member'}
              options={options}
              values={params.get('sp') ? [params.get('sp')!] : []}
              multiple={false}
              onChange={(v) => change({ sp: v[0] ?? '' })}
            />
            <p className="text-xs text-[var(--text-muted)]">
              {es
                ? 'Nombres exactos del set de un mismo Pokémon. Separa los movimientos con comas.'
                : 'Exact names on one Pokémon. Separate moves with commas.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['mov', es ? 'Movimientos' : 'Moves'],
                  ['obj', es ? 'Objeto' : 'Item'],
                  ['hab', es ? 'Habilidad' : 'Ability'],
                  ['nat', es ? 'Naturaleza' : 'Nature'],
                  ['tera', 'Tera'],
                ] as const
              ).map(([key, label]) => (
                <label key={key}>
                  <span className="label">{label}</span>
                  <DebouncedInput
                    value={params.get(key) ?? ''}
                    onChange={(v) => change({ [key]: v })}
                  />
                </label>
              ))}
            </div>
            <label className="block">
              <span className="label">{es ? 'Evento o temporada' : 'Event or season'}</span>
              <select
                className="input"
                value={params.get('evento') ?? ''}
                onChange={(e) => change({ evento: e.target.value })}
              >
                <option value="">{es ? 'Todos' : 'All'}</option>
                {eventos.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            {['torneo', 'div', 'puesto', 'desde', 'hasta']
              .filter((k) => params.has(k))
              .map((k) => (
                <button key={k} className="chip" onClick={() => change({ [k]: '' })}>
                  {k}: {params.get(k)} ×
                </button>
              ))}
            <label className="block">
              <span className="label">{t('buscar.orden')}</span>
              <select
                className="input"
                value={params.get('orden') ?? 'reciente'}
                onChange={(e) => change({ orden: e.target.value })}
              >
                <option value="reciente">{t('buscar.orden.reciente')}</option>
                <option value="antiguo">{t('buscar.orden.antiguo')}</option>
                <option value="puesto">{t('buscar.orden.puesto')}</option>
              </select>
            </label>
            {
              <label className="block">
                <span className="label">{es ? 'Clasificación' : 'Placement'}</span>
                <select
                  className="input"
                  value={params.get('top') ?? ''}
                  onChange={(e) => change({ top: e.target.value })}
                >
                  <option value="">{es ? 'Cualquier puesto' : 'Any placement'}</option>
                  {[5, 8, 16, 32, 64, 100, 150].map((n) => (
                    <option key={n} value={n}>
                      Top {n}
                    </option>
                  ))}
                </select>
              </label>
            }
            {
              <label className="flex gap-2 items-center text-sm">
                <input
                  className="accent-[var(--accent)]"
                  type="checkbox"
                  checked={params.has('sets')}
                  onChange={(e) => change({ sets: e.target.checked ? '1' : '' })}
                />
                {es ? 'Solo con datos del set' : 'Only teams with set details'}
              </label>
            }
            <button
              className="btn btn-ghost w-full justify-center"
              onClick={() => {
                set({ vista: mode });
                more(BATCH);
              }}
            >
              {es ? 'Limpiar filtros' : 'Clear filters'}
            </button>
          </aside>
        </div>
        <section className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-xl font-semibold">
              {items.loading ? '…' : formatNumber(resultados.length, lang)}{' '}
              {es
                ? resultados.length === 1
                  ? 'equipo'
                  : 'equipos'
                : resultados.length === 1
                  ? 'team'
                  : 'teams'}
            </h2>
            {japanese && metaReg && (
              <Link
                className="text-sm underline text-[var(--accent)]"
                to={'/meta/' + metaReg + '?muestra=japon'}
              >
                {es ? 'Uso en Meta' : 'View usage in Meta'} · {metaReg.toUpperCase()} ↗
              </Link>
            )}
          </div>
          {mode === 'ampliado' && (
            <p className="mb-5 text-sm text-[var(--text-muted)]">
              {es
                ? 'Listas publicadas por torneo, incluidos los puestos posteriores al Top 5. La cobertura depende del evento.'
                : 'Published tournament teams including finishes beyond the Top 5. Coverage varies by event.'}
            </p>
          )}
          {mode === 'alquiler' && (
            <p className="mb-5 text-sm text-[var(--text-muted)]">
              {es
                ? 'Toca el código para copiarlo. El autor puede retirarlo en cualquier momento.'
                : 'Tap a code to copy it. Authors can withdraw codes at any time.'}
            </p>
          )}
          {japanese && (
            <p className="mb-5 text-sm text-[var(--text-muted)]">
              {es
                ? 'Resultados e informes publicados en Japón. Los nombres de los jugadores se conservan. Las listas sin objetos pueden omitir la megaevolución.'
                : 'Results and reports published in Japan. Player handles are preserved. Teams without items may omit Mega forms.'}
            </p>
          )}
          {items.error ? (
            <ErrorState error={items.error} />
          ) : items.loading ? (
            <Loading />
          ) : !resultados.length ? (
            <PageTitle title={es ? 'Sin coincidencias' : 'No matches'} />
          ) : (
            <>
              <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
                {resultados.slice(0, limit).map((r, i) => (
                  <ExternalTeam key={r.url + r.autor + r.detalle?.[0] + i} r={r} />
                ))}
              </div>
              {resultados.length > limit && (
                <button className="btn btn-ghost mt-6 mx-auto" onClick={() => more(limit + BATCH)}>
                  {es ? 'Mostrar más' : 'Load more'}
                </button>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function ExternalTeam({ r }: { r: Registro }) {
  const { lang } = useI18n(),
    es = lang === 'es';
  const titulo = es
    ? r.titulo
    : r.titulo
        .replace('Temporada', 'Season')
        .replace('Dobles', 'Doubles')
        .replace('Combates dobles', 'Double battles')
        .replace('Clasificatorio', 'Qualifier')
        .replace('Desafío de Megaevolución', 'Mega Evolution Battle');
  const principal = r.origen === 'liberty' ? titulo : r.autor;
  const secundario = r.origen === 'liberty' ? r.autor : titulo;
  const [open, setOpen] = useState(false);
  const lazy = useData<NonNullable<Registro['datos']>[]>(
    open && r.detalle ? 'biblioteca/' + r.detalle[0] + '.json' : null,
  );
  const details = r.datos ?? (r.detalle ? lazy.data?.[r.detalle[1]] : undefined);
  const suffix = r.origen === 'liberty' && !es ? 'En' : '';
  return (
    <article className="panel min-w-0 self-start rounded-2xl p-4">
      <div className="flex items-center gap-3">
        {r.puesto !== null && (
          <span className="rounded-lg bg-[var(--tint)] px-2 py-2 font-display text-[var(--accent)] font-semibold tabular-nums">
            #{r.puesto}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-base font-semibold" title={principal}>
            {principal}
          </h3>
          {r.aliasAutor?.length && (
            <p className="truncate text-xs text-[var(--text-muted)]">{r.aliasAutor.join(' · ')}</p>
          )}
          <p title={secundario} className="truncate text-sm text-[var(--text-muted)]">
            {secundario}
          </p>
        </div>
        {r.reg && <span className="chip text-xs">{r.reg.toUpperCase()}</span>}
      </div>
      {r.clase === 'ladder' && <p className="mt-1 text-xs text-[var(--text-muted)]">Ladder</p>}
      <div className="grid grid-cols-6 gap-0.5 my-4">
        {r.pokemon.map((n) => (
          <span key={n} className="plate flex min-w-0 justify-center" title={n}>
            <Sprite especie={n} size={42} suelo={0.11} />
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        {r.interno ? (
          <Link className="hover:underline" to={'/' + r.interno}>
            {marcas[r.origen]} ↗
          </Link>
        ) : (
          <a className="hover:underline" href={r.url} target="_blank" rel="noreferrer">
            {marcas[r.origen]} ↗
          </a>
        )}
        {r.tabla && (
          <a href={r.tabla} className="underline" target="_blank" rel="noreferrer">
            {es ? 'Clasificación' : 'Standings'} ↗
          </a>
        )}
        {r.fechaPublicacion && <span>{formatDate(r.fechaPublicacion, lang)}</span>}
        {r.codigo && (
          <CopyButton small label={r.codigo} done={es ? 'Copiado' : 'Copied'} text={r.codigo} />
        )}
        {r.paste && (
          <a
            className="text-[var(--accent)] hover:underline"
            target="_blank"
            href={r.paste}
            rel="noreferrer"
          >
            Paste ↗
          </a>
        )}
      </div>
      <details
        onToggle={(e) => setOpen(e.currentTarget.open)}
        className="mt-3 pt-3 border-t border-[var(--border)] text-sm"
      >
        <summary className="cursor-pointer font-semibold text-[var(--accent)]">
          {details || r.detalle
            ? es
              ? 'Ver sets'
              : 'View sets'
            : es
              ? 'Ver composición'
              : 'View roster'}
        </summary>
        {lazy.loading && <p role="status">{es ? 'Cargando sets…' : 'Loading sets…'}</p>}
        {lazy.error && (
          <p role="status">
            {es
              ? 'No se pudieron cargar los sets. Puedes consultar la fuente.'
              : 'Could not load sets. Check the source.'}
          </p>
        )}
        {open &&
          r.pokemon.map((name, i) => {
            const set = details?.[i],
              value = (k: string) => set?.[k + suffix] ?? set?.[k];
            return (
              <div className="mt-3 flex items-start gap-3" key={name}>
                <Sprite especie={name} size={38} animated={false} />
                <div className="min-w-0">
                  <strong>{name}</strong>
                  {value('item') && <span> · {value('item')}</span>}
                  {set && (
                    <>
                      <p className="text-xs text-[var(--text-muted)]">
                        {[
                          value('ability'),
                          value('nature'),
                          value('tera') && 'Tera: ' + value('tera'),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                      <p className="text-[13px]">{value('moves')}</p>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        {r.origen === 'liberty' && (
          <a
            className="inline-block mt-4 text-xs underline"
            href={
              'https://translate.google.com/translate?sl=ja&tl=' +
              lang +
              '&u=' +
              encodeURIComponent(r.url)
            }
            target="_blank"
            rel="noreferrer"
          >
            {es ? 'Traducir publicación completa' : 'Translate full post'} ↗
          </a>
        )}
      </details>
    </article>
  );
}
