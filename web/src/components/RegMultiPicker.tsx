import type { Manifest } from '@pokehall/shared';
import { useI18n } from '../i18n';
import { formatNumber } from '../lib/format';
import { groupRegs, juegoName, regName } from '../lib/regs';

/**
 * Selector múltiple de regulaciones agrupadas por juego. Pulsar el nombre del juego marca (o
 * desmarca) todas sus regulaciones; cada regulación se puede alternar por separado, también entre
 * juegos distintos. `value` vacío significa «todas».
 */
export function RegMultiPicker({
  manifest,
  value,
  onChange,
}: {
  manifest: Manifest | null;
  value: string[];
  onChange: (regs: string[]) => void;
}) {
  const { t, lang } = useI18n();
  const grupos = groupRegs(manifest);
  const sel = new Set(value);
  const toggle = (id: string) => onChange(sel.has(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="space-y-2">
      <button type="button" className="chip cursor-pointer" aria-pressed={value.length === 0} onClick={() => onChange([])}>
        {t('jugadores.formatos.todas')}
      </button>
      {grupos.map(({ juego, regs }) => {
        const ids = regs.map((r) => r.id);
        const todas = ids.every((id) => sel.has(id));
        const alguna = ids.some((id) => sel.has(id));
        return (
          <div
            key={juego.id}
            className={`rounded-xl border p-2.5 transition-colors ${alguna ? 'border-[var(--accent)] bg-[var(--hover)]' : 'border-[var(--border)]'}`}
          >
            <button
              type="button"
              aria-pressed={todas}
              onClick={() => onChange(todas ? value.filter((x) => !ids.includes(x)) : [...new Set([...value, ...ids])])}
              className="group flex w-full items-baseline justify-between gap-2 text-left"
            >
              <span
                className={`font-display text-[1.02rem] font-semibold leading-tight transition-colors ${todas ? 'text-[var(--accent)]' : 'text-[var(--text-strong)] group-hover:text-[var(--accent)]'}`}
              >
                {juegoName(juego, lang)}
              </span>
              <span className="num shrink-0 text-[11px] text-[var(--text-faint)]">{formatNumber(juego.torneos, lang)}</span>
            </button>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {regs.map((r) => (
                <button key={r.id} type="button" className="chip cursor-pointer" aria-pressed={sel.has(r.id)} title={regName(r, lang)} onClick={() => toggle(r.id)}>
                  {r.corto}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
