import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toId, type MetaStats } from '@pokehall/shared';
import { combinarLadder, type Metric } from '../lib/explore';
import { formatDate, formatNumber } from '../lib/format';
import { useI18n } from '../i18n';
import { Sprite } from './Sprite';
import { ErrorState, Loading } from './States';
import type { useSamples } from './MetaSamples';

export function SampleRanking({
  sources,
  meta,
}: {
  sources: ReturnType<typeof useSamples>;
  meta: MetaStats;
}) {
  const { lang } = useI18n(),
    es = lang === 'es',
    [query, setQuery] = useState('');
  const { ladder, japan, selected, doc } = sources,
    info = selected === 'ladder' ? ladder : undefined;
  const rows = useMemo<Metric[]>(() => {
    const ambiguas = new Set(doc?.variantes);
    if (info?.length) return combinarLadder(info, meta, ambiguas);
    if (selected !== 'japon' || !japan?.muestra) return [];
    return Object.entries(japan.usos).map(([name, n]) => {
      const id = toId(name),
        local = ambiguas.has(id) || /mega[xyz]?$|primal$/.test(id) ? null : (meta.uso[id] ?? null);
      const usage = Math.round((n * 1000) / japan.muestra) / 10;
      return { id, name, usage, local, delta: local === null ? null : local - usage, wins: null };
    });
  }, [info, japan, selected, meta, doc]);
  if (sources.loading) return <Loading />;
  if (sources.error) return <ErrorState error={sources.error} />;
  const visible = rows
    .filter((r) => r.id.includes(toId(query)))
    .sort(
      (a, b) =>
        (b.sortUsage ?? b.usage ?? -1) - (a.sortUsage ?? a.usage ?? -1) ||
        a.name.localeCompare(b.name),
    );
  return (
    <section className="panel mx-auto max-w-4xl rounded-2xl p-4 sm:p-6">
      <h2 className="font-display text-xl font-semibold">
        {selected === 'ladder' ? 'Ladder' : es ? 'Japón' : 'Japan'} ·{' '}
        {meta.regulacion.toUpperCase()}
      </h2>
      {info && info.length > 0 && (
        <p className="mt-2 text-sm">
          {info.map((s) => (
            <a className="mr-3 underline" key={s.url} href={s.url} target="_blank" rel="noreferrer">
              Pikalytics {s.modo.toUpperCase()} · {formatDate(s.fecha, lang)} ↗
            </a>
          ))}
        </p>
      )}
      {selected === 'japon' && japan?.muestra ? (
        <p className="mt-2 text-sm">
          {japan.muestra}{' '}
          {es
            ? 'listas completas publicadas en Japón. La nacionalidad de los participantes puede variar.'
            : 'complete standings published in Japan. Player nationality may vary.'}
        </p>
      ) : null}
      {!rows.length ? (
        <div className="mt-5 rounded-xl border border-dashed border-[var(--border)] p-5 text-center">
          <h3 className="font-semibold">
            {es ? 'Sin datos verificados actualmente' : 'No verified data currently'}
          </h3>
          <p className="mt-2 text-sm text-[var(--text-muted)]">
            {es
              ? 'No se han generado porcentajes a partir de posiciones ni de otra regulación.'
              : 'No percentages were generated from placements or another regulation.'}
          </p>
          {doc?.actualizado && (
            <p className="mt-2 text-xs">
              {es ? 'Última comprobación' : 'Last checked'}: {formatDate(doc.actualizado, lang)}
            </p>
          )}
          {selected === 'japon' && (
            <Link
              className="mt-3 inline-block underline"
              to={'/buscar?vista=japon&reg=' + meta.regulacion}
            >
              {es ? 'Consultar equipos' : 'View teams'}
            </Link>
          )}
        </div>
      ) : (
        <>
          {info && info.length > 0 && (
            <p className="mt-2 text-xs text-[var(--text-muted)]">
              {es
                ? 'Orden por el mayor uso publicado entre Bo1 y Bo3, sin promediar. No hay tasas de victorias de Ladder. Las de Limitless son de torneos.'
                : 'Sorted by highest reported usage across Bo1 and Bo3, without averaging. Ladder win rates unavailable. Limitless win rates are from tournaments.'}
            </p>
          )}
          <p className="mt-2 text-xs">
            {es
              ? 'Diferencia: Top 5 menos uso externo, en puntos porcentuales. — indica falta de datos comparables.'
              : 'Difference: Top 5 minus external usage, in percentage points. — means no comparable data.'}
          </p>
          <input
            type="search"
            className="input my-4"
            aria-label="Pokémon"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={es ? 'Buscar Pokémon' : 'Find Pokémon'}
          />
          <div className="label grid grid-cols-[1fr_5rem_4rem] gap-2">
            <span>Pokémon</span>
            <span>{es ? 'Uso' : 'Usage'}</span>
            <span>Top 5</span>
          </div>
          {visible.map((r) => (
            <div
              key={r.id}
              className="grid grid-cols-[1fr_5rem_4rem] items-center gap-2 border-t border-[var(--border)] py-2 text-sm"
            >
              <div className="flex min-w-0 items-center gap-2">
                <Sprite especie={r.name} size={34} animated={false} />
                <div className="min-w-0">
                  <strong className="break-words">{r.name}</strong>
                  <p className="text-xs text-[var(--text-muted)]">
                    {r.winsText
                      ? es
                        ? 'Victorias en torneos (Limitless)'
                        : 'Tournament wins (Limitless)'
                      : es
                        ? 'Victorias'
                        : 'Win rate'}
                    :{' '}
                    {r.winsText ??
                      (r.wins === null
                        ? es
                          ? 'sin datos'
                          : 'not reported'
                        : formatNumber(r.wins, lang) + '%')}
                  </p>
                  {r.local !== null && (
                    <p className="text-xs">Δ {r.differences ?? r.delta?.toFixed(1)} pp</p>
                  )}
                </div>
              </div>
              <span className="tabular-nums">
                {r.detail ?? (r.usage === null ? '—' : formatNumber(r.usage, lang) + '%')}
              </span>
              <span className="tabular-nums">
                {r.local === null ? '—' : formatNumber(r.local, lang) + '%'}
              </span>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
