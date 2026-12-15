import { lazy, Suspense, useState } from 'react';
import { useI18n } from '../i18n';
import { Loading } from './States';
import type { Game } from '../lib/strategy';

export interface StrategyProps {
  game: Game;
  id: string;
  reg: string;
}

function Unavailable() {
  const { lang } = useI18n();
  return (
    <p role="alert">
      {lang === 'es'
        ? 'No se pudo cargar el análisis. Recarga la página.'
        : 'Analysis unavailable. Reload the page.'}
    </p>
  );
}
const Panel = lazy(() => import('./StrategyPanel').catch(() => ({ default: Unavailable })));

export function Strategy(props: StrategyProps) {
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <details
      className="mt-5 rounded-xl border border-[var(--border)] p-3 text-sm"
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary className="cursor-pointer font-semibold text-[var(--accent)]">
        {lang === 'es' ? 'Repartos, velocidad y cobertura' : 'Spreads, speed and coverage'}
        {props.game === 'sv' && (lang === 'es' ? ' · Daño' : ' · Damage')}
      </summary>
      {open && (
        <Suspense fallback={<Loading />}>
          <Panel {...props} />
        </Suspense>
      )}
    </details>
  );
}
