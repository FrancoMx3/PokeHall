import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toId, type Biblioteca, type MetaStats } from '@pokehall/shared';
import { useData } from '../lib/data';
import { metricas } from '../lib/explore';
import { formatDate, formatNumber } from '../lib/format';
import { useI18n } from '../i18n';
import { Sprite } from './Sprite';

export function useSamples(reg: string | null) {
  const archive = useData<Biblioteca>('biblioteca/index.json');
  const [params] = useSearchParams();
  const doc = archive.data;
  const ladder = doc?.ladder.filter((x) => x.reg === reg) ?? [];
  const japan = doc?.grupos.find((g) => g.reg === reg)?.japon;
  const available = [
    'top',
    ...ladder.map((s) => s.modo).sort(),
    ...(japan?.muestra ? ['japon'] : []),
  ];
  const selected = params.get('muestra') ?? 'top';
  return {
    doc,
    available,
    ladder,
    japan,
    selected: available.includes(selected) ? selected : 'top',
  };
}

type Sources = ReturnType<typeof useSamples>;
export function SamplePicker({ sources }: { sources: Sources }) {
  const [params, set] = useSearchParams();
  const es = useI18n().lang === 'es';
  if (sources.available.length === 1) return null;
  const labels: Record<string, string> = {
    top: es ? 'Torneos · Top 5' : 'Tournaments · Top 5',
    bo1: 'Ladder Bo1',
    bo3: 'Ladder Bo3',
    japon: es ? 'Japón' : 'Japan',
  };
  return (
    <nav className="explore-tabs" aria-label={es ? 'Muestra de uso' : 'Usage sample'}>
      {sources.available.map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={sources.selected === k}
          onClick={() => {
            const next = new URLSearchParams(params);
            if (k === 'top') next.delete('muestra');
            else next.set('muestra', k);
            set(next, { replace: true });
          }}
        >
          {labels[k]}
        </button>
      ))}
    </nav>
  );
}

export function UsageSources({ id, meta }: { id: string; meta: MetaStats }) {
  const { lang } = useI18n(),
    es = lang === 'es';
  const { doc, ladder, japan } = useSamples(meta.regulacion);
  if (!doc || (!ladder.length && !japan?.muestra)) return null;
  const ambiguous = doc.variantes.includes(id) || /mega[xyz]?$|primal$/.test(id);
  if (ambiguous)
    return (
      <p className="mt-4 text-xs text-[var(--text-muted)]">
        {es
          ? 'Solo se muestra esta forma. Las otras muestras pueden agruparla con sus variantes.'
          : 'Only this form is shown. Other samples may group forms together.'}
      </p>
    );
  const jp = japan && Object.entries(japan.usos).find(([n]) => toId(n) === id);
  const rows = ladder.flatMap((x) => {
    const r = x.filas.find((f) => toId(f.nombre) === id);
    return r ? [{ name: 'Ladder ' + x.modo.toUpperCase(), pct: r.uso }] : [];
  });
  if (jp && japan?.muestra)
    rows.push({ name: es ? 'Listas JP' : 'JP lists', pct: (100 * jp[1]) / japan.muestra });
  if (!rows.length) return null;
  return (
    <section className="mt-5 text-xs">
      <h3 className="label">{es ? 'Uso en otras muestras' : 'Usage in other samples'}</h3>
      {rows.map((r) => (
        <div key={r.name} className="grid grid-cols-[6rem_1fr_3.6rem] gap-2 items-center py-1">
          <span>{r.name}</span>
          <Bar pct={r.pct} />
          <strong className="tabular-nums text-right">
            {formatNumber(Math.round(r.pct * 10) / 10, lang)}%
          </strong>
        </div>
      ))}
    </section>
  );
}

function Bar({ pct }: { pct: number }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-sunken)]" aria-hidden>
      <div className="h-full rounded-full bg-[var(--bar)]" style={{ width: pct + '%' }} />
    </div>
  );
}
export function SampleRanking({ sources, meta }: { sources: Sources; meta: MetaStats }) {
  const { doc, selected, japan, ladder } = sources;
  const info = ladder.find((s) => s.modo === selected);
  const { lang } = useI18n(),
    es = lang === 'es';
  const [query, setQuery] = useState('');
  const [sort, order] = useState('usage');
  const pct = (n: number) => formatNumber(Math.round(n * 10) / 10, lang) + '%';
  const rows = useMemo(() => {
    const ambiguas = new Set(doc?.variantes);
    if (info) return metricas(info, meta, ambiguas);
    if (!japan?.muestra) return [];
    return Object.entries(japan.usos).map(([name, n]) => {
      const id = toId(name),
        usage = Math.round((n * 1000) / japan.muestra) / 10;
      const local =
        ambiguas.has(id) || /mega[xyz]?$|primal$/.test(id) ? null : (meta.uso[id] ?? null);
      return {
        name,
        id,
        usage,
        local,
        delta: local === null ? null : Math.round((local - usage) * 10) / 10,
        wins: null,
      };
    });
  }, [doc, japan, info, meta]);
  const ordered = rows
    .slice()
    .sort((a, b) =>
      sort === 'wins'
        ? (b.wins ?? -1) - (a.wins ?? -1)
        : sort === 'delta'
          ? (b.delta ?? -Infinity) - (a.delta ?? -Infinity)
          : b.usage - a.usage,
    );
  const visible = ordered.filter((r) => r.id.includes(toId(query)));
  const explanation = info
    ? es
      ? 'Uso publicado para los Pokémon más frecuentes. El proveedor no indica el tamaño de la muestra.'
      : 'Reported usage among the most frequent Pokémon. Sample size is not provided.'
    : es
      ? 'Listas completas de clasificaciones publicadas en Japón. El país del jugador puede variar.'
      : 'Complete standings lists published in Japan. Player nationalities vary.';
  const notice = es ? 'Resolución por forma sin confirmar' : 'Forms may be combined';
  const col =
    'grid grid-cols-[minmax(0,1fr)_3.1rem_3.1rem_2.8rem] gap-1 sm:grid-cols-[minmax(0,1fr)_25%_5rem_5rem_5rem] sm:gap-3 items-center';
  return (
    <section className="panel mx-auto max-w-4xl rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap justify-between items-baseline gap-2">
        <h2 className="font-display font-semibold text-xl">
          {info ? 'Ladder ' + info.modo.toUpperCase() : es ? 'Listas de Japón' : 'Japan reports'} ·{' '}
          {meta.regulacion.toUpperCase()}
        </h2>
        {info ? (
          <a
            href={info.url}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-[var(--text-muted)] underline"
          >
            Pikalytics · {formatDate(info.fecha, lang)} ↗
          </a>
        ) : (
          <Link to={'/buscar?vista=japon&reg=' + meta.regulacion} className="underline text-sm">
            {es ? 'Ver equipos' : 'View teams'} ↗
          </Link>
        )}
      </div>
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        {japan && !info && (
          <strong>
            {japan.muestra} {es ? 'listas' : 'teams'} ·{' '}
          </strong>
        )}
        {explanation}
        {info?.filas.some((f) => f.victorias !== null) &&
          (es
            ? ' Las victorias corresponden a torneos de Limitless y se calculan por separado.'
            : ' Win rates come from Limitless tournaments and are calculated separately.')}
      </p>
      <div className="my-4 flex flex-wrap gap-2">
        <input
          type="search"
          className="input min-w-0 flex-1"
          aria-label="Pokémon"
          placeholder={es ? 'Buscar Pokémon' : 'Find Pokémon'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label={es ? 'Orden' : 'Order'}
          className="input !w-auto"
          value={sort}
          onChange={(e) => order(e.target.value)}
        >
          <option value="usage">{es ? 'Mayor uso' : 'Most used'}</option>
          {info?.filas.some((f) => f.victorias !== null) && (
            <option value="wins">{es ? 'Más victorias (%)' : 'Win rate'}</option>
          )}
          <option value="delta">{es ? 'Diferencia' : 'Difference'}</option>
        </select>
      </div>
      <div className={col + ' label text-right !tracking-normal !text-[10px]'}>
        <span className="text-left">Pokémon</span>
        <span className="hidden sm:block">0 – 100 %</span>
        <span>{es ? 'Uso' : 'Usage'}</span>
        <span>Top 5</span>
        <span>Δ pp</span>
      </div>
      {visible.map((r) => (
        <div
          className={
            col + ' border-t border-[var(--border)] py-2 text-right text-xs sm:text-sm tabular-nums'
          }
          key={r.id}
        >
          <div className="flex text-left items-center gap-2 min-w-0">
            <Sprite especie={r.name} size={32} animated={false} />
            <div className="min-w-0">
              <Link
                className="font-semibold break-words hover:underline"
                to={
                  info && r.local !== null
                    ? '/meta/' + meta.regulacion + '?pk=' + r.id
                    : info
                      ? info.url
                      : '/buscar?vista=japon&reg=' + meta.regulacion + '&pk=' + r.id
                }
              >
                {r.name}
              </Link>
              {doc?.variantes.includes(r.id) && (
                <div className="text-[10px] text-[var(--text-muted)]" title={notice}>
                  {es ? 'Forma sin confirmar' : 'Form uncertain'}
                </div>
              )}
              <div className="text-[10px] text-[var(--text-muted)]">
                {r.wins !== null
                  ? pct(r.wins) + (es ? ' victorias en torneos' : ' tournament wins')
                  : japan && !info
                    ? japan.usos[r.name] + ' / ' + japan.muestra
                    : ''}
              </div>
            </div>
          </div>
          <span className="hidden sm:block">
            <Bar pct={r.usage} />
          </span>
          <strong>{pct(r.usage)}</strong>
          <span>{r.local === null ? '—' : pct(r.local)}</span>
          <span className="text-[var(--text-muted)]">
            {r.delta === null ? '—' : (r.delta > 0 ? '+' : '') + formatNumber(r.delta, lang)}
          </span>
        </div>
      ))}
      {!visible.length && (
        <p className="my-6 text-center">{es ? 'Sin coincidencias' : 'No matches'}</p>
      )}
      <p className="mt-4 text-xs leading-relaxed text-[var(--text-muted)]">
        {es
          ? 'Δ = uso en Top 5 menos uso de la muestra, en puntos porcentuales. Se omite cuando la fuente puede agrupar formas o falta una referencia. Las muestras se comparan sin sumarlas.'
          : 'Δ = Top 5 minus this sample in percentage points. Missing references and possibly grouped forms are excluded. Samples are never pooled.'}
      </p>
    </section>
  );
}
