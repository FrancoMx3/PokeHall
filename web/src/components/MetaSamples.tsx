import { useSearchParams } from 'react-router';
import { toId, type Biblioteca, type MetaStats } from '@pokehall/shared';
import { useData } from '../lib/data';
import { formatNumber } from '../lib/format';
import { useI18n } from '../i18n';

export function useSamples(reg: string | null) {
  const archive = useData<Biblioteca>('biblioteca/index.json');
  const [params] = useSearchParams();
  const doc = archive.data;
  const ladder = doc?.ladder.filter((x) => x.reg === reg) ?? [];
  const japan = doc?.grupos.find((g) => g.reg === reg)?.japon;
  const available = ['top', 'ladder', 'japon'];
  const selected = ['bo1', 'bo3'].includes(params.get('muestra') ?? '')
    ? 'ladder'
    : (params.get('muestra') ?? 'top');
  return {
    doc,
    loading: archive.loading,
    error: archive.error,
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
    ladder: 'Ladder',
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
export { SampleRanking } from './SampleTable';
