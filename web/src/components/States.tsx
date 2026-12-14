import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { LogoMark } from './Logo';

export function PageTitle({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <header className="mb-8 text-center">
      <h1 className="ink text-4xl font-semibold sm:text-5xl">{title}</h1>
      {subtitle && <p className="mx-auto mt-2 max-w-2xl text-[var(--text-muted)]">{subtitle}</p>}
      <BallDivider className="mx-auto mt-6 w-56" />
      {children}
    </header>
  );
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="panel mx-auto max-w-lg rounded-2xl p-8 text-center">
      <p className="font-display text-xl">{t('error.titulo')}</p>
      <p className="mt-2 text-sm text-[var(--text-muted)]">{error.message}</p>
      {onRetry && (
        <button className="btn btn-ghost mt-4" onClick={onRetry}>
          {t('error.reintentar')}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="panel mx-auto max-w-lg rounded-2xl p-10 text-center">
      <div className="mx-auto mb-4 w-fit opacity-70">
        <LogoMark size={44} />
      </div>
      <p className="font-display text-lg">{title}</p>
      {children && <div className="mt-2 text-sm text-[var(--text-muted)]">{children}</div>}
    </div>
  );
}

export function NotFound({ message }: { message?: string }) {
  const { t } = useI18n();
  return (
    <EmptyState title={message ?? t('error.404')}>
      <Link to="/" className="btn btn-primary mt-4">
        {t('error.volver')}
      </Link>
    </EmptyState>
  );
}

export function Loading() {
  const { t } = useI18n();
  return (
    <div className="grid place-items-center py-24" role="status" aria-live="polite">
      <div className="ball-wobble">
        <LogoMark size={52} />
      </div>
      <span className="mt-3 text-sm text-[var(--text-muted)]">{t('cargando')}</span>
    </div>
  );
}

/** Separador: dos filetes con una Poké Ball pequeña en el centro. */
export function BallDivider({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden className={`flex items-center gap-3 text-[var(--border-strong)] ${className}`}>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-current" />
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.2">
        <circle cx="7" cy="7" r="6" />
        <path d="M1 7h3.6M9.4 7H13" />
        <circle cx="7" cy="7" r="2.1" />
      </svg>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-current" />
    </div>
  );
}
