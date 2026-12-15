import type { Status } from '@pokehall/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { useI18n, type Key } from '../i18n';
import { useData } from '../lib/data';
import { timeAgo } from '../lib/format';
import { EASE } from '../lib/motion';
import { SITE } from '../lib/site';
import { useTheme } from '../lib/theme';
import { Backdrop } from './Backdrop';
import { IconClose, IconGlobe, IconMenu, IconMoon, IconSun } from './Icons';
import { LogoMark, Wordmark } from './Logo';

const NAV: { to: string; key: Key }[] = [
  { to: '/buscar', key: 'nav.buscar' },
  { to: '/torneos', key: 'nav.torneos' },
  { to: '/jugadores', key: 'nav.jugadores' },
  { to: '/meta', key: 'nav.meta' },
  { to: '/herramientas', key: 'nav.herramientas' },
  { to: '/acerca', key: 'nav.acerca' },
];

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const location = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);
  return (
    <div className="flex min-h-dvh flex-col">
      <Backdrop />
      <a
        href="#contenido"
        className="sr-only z-50 rounded-lg bg-[var(--surface-strong)] px-4 py-2 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('nav.saltar')}
      </a>
      <Header />
      <main id="contenido" className="mx-auto w-full max-w-7xl flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-10">
        {/* Transición de entrada entre páginas: solo opacidad y desplazamiento. */}
        <motion.div key={location.pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}>
          {children}
        </motion.div>
      </main>
      <Footer />
    </div>
  );
}

function Header() {
  const { t, lang, setLang } = useI18n();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `relative rounded-full px-3 py-2 text-sm font-medium transition-colors hover:text-[var(--text-strong)] ${isActive ? 'text-[var(--text-strong)]' : 'text-[var(--text-muted)]'}`;
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 min-[360px]:gap-4 min-[360px]:px-4 sm:px-6 lg:px-10">
        <Link to="/" className="group flex items-center gap-2.5" aria-label={`${SITE.nombre} — ${t('nav.inicio')}`}>
          <span className="transition-transform duration-500 [transition-timing-function:var(--ease-spring)] group-hover:-rotate-3 group-hover:scale-105">
            <LogoMark size={32} />
          </span>
          <Wordmark className="max-[359px]:!text-xl" />
        </Link>
        <nav aria-label="Principal" className="ml-4 hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={linkClass}>
              {({ isActive }) => (
                <>
                  {t(n.key)}
                  {isActive && (
                    <motion.span
                      layoutId="nav-underline"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-x-3 -bottom-[13px] h-[2px] rounded-full bg-[var(--accent)]"
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => setLang(lang === 'es' ? 'en' : 'es')}
            className="btn btn-ghost !px-2.5 !py-2 text-xs"
            aria-label={t('idioma.cambiar')}
            title={t('idioma.cambiar')}
          >
            <span className="hidden min-[360px]:inline"><IconGlobe size={16} /></span>
            <span className="text-[11px] font-semibold tracking-wider">{lang === 'es' ? 'EN' : 'ES'}</span>
          </button>
          <button
            type="button"
            onClick={toggle}
            className="btn btn-ghost !px-2.5 !py-2"
            aria-label={theme === 'dark' ? t('tema.claro') : t('tema.oscuro')}
            title={theme === 'dark' ? t('tema.claro') : t('tema.oscuro')}
          >
            {theme === 'dark' ? <IconSun size={16} /> : <IconMoon size={16} />}
          </button>
          <button
            type="button"
            className="btn btn-ghost !px-2.5 !py-2 lg:hidden"
            aria-expanded={open}
            aria-controls="menu-movil"
            aria-label={open ? t('nav.cerrar') : t('nav.menu')}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <IconClose size={18} /> : <IconMenu size={18} />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav
            id="menu-movil"
            aria-label="Principal"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-t border-[var(--border)] lg:hidden"
          >
            <ul className="grid gap-1 px-4 py-3">
              {[{ to: '/', key: 'nav.inicio' as Key }, ...NAV].map((n) => (
                <li key={n.to}>
                  <NavLink to={n.to} end className={linkClass}>
                    {t(n.key)}
                  </NavLink>
                </li>
              ))}
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}

/** "Última actualización" leyendo status.json, con aviso si tiene más de 48 h. */
export function UpdateIndicator({ compact = false }: { compact?: boolean }) {
  const { t, lang } = useI18n();
  const { data } = useData<Status>('status.json');
  if (!data) return null;
  const hours = (Date.now() - Date.parse(data.fecha)) / 3600_000;
  const stale = hours > SITE.horasDesactualizado;
  const failing = data.fuentes.filter((f) => !f.ok).length;
  return (
    <p className={`flex flex-wrap items-center gap-2 text-xs ${compact ? '' : 'justify-center'}`} role="status">
      <span className={`inline-block h-1.5 w-1.5 rounded-full ${stale ? 'bg-red-500' : 'bg-emerald-500'}`} aria-hidden />
      <span className="text-[var(--text-muted)]">
        <time dateTime={data.fecha} title={new Date(data.fecha).toLocaleString(lang)}>
          {t('estado.actualizado', { hace: timeAgo(data.fecha, lang) })}
        </time>
      </span>
      {stale && <span className="font-semibold text-red-500">{t('estado.desactualizado', { h: SITE.horasDesactualizado })}</span>}
      {!stale && failing > 0 && <span className="text-amber-400 light:text-amber-700">{t('estado.errores', { n: failing })}</span>}
    </p>
  );
}

function Footer() {
  const { t } = useI18n();
  const link = 'link-grow text-[var(--text-muted)] hover:text-[var(--text-strong)]';
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--bg-elev)]">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.6fr_1fr_1fr] lg:px-10">
        <div className="max-w-md">
          <Link to="/" className="flex items-center gap-2.5" aria-label={SITE.nombre}>
            <LogoMark size={30} />
            <Wordmark className="!text-xl" />
          </Link>
          <p className="mt-4 text-sm leading-relaxed text-[var(--text-muted)]">{t('footer.descripcion')}</p>
          <div className="mt-4">
            <UpdateIndicator compact />
          </div>
        </div>
        <nav aria-label={t('footer.explorar')}>
          <p className="label">{t('footer.explorar')}</p>
          <ul className="space-y-2 text-sm">
            {NAV.filter((n) => n.to !== '/acerca').map((n) => (
              <li key={n.to}>
                <Link to={n.to} className={link}>
                  {t(n.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div>
          <p className="label">{t('footer.proyecto')}</p>
          <ul className="space-y-2 text-sm">
            <li>
              <Link to="/acerca" className={link}>
                {t('nav.acerca')}
              </Link>
            </li>
            <li>
              <a href={SITE.repo} className={link} target="_blank" rel="noreferrer">
                {t('footer.codigo')}
              </a>
            </li>
            <li className="text-[var(--text-faint)]">{t('footer.datos')}</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[var(--border)]">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs leading-relaxed text-[var(--text-faint)] sm:px-6 lg:px-10">{t('footer.aviso')}</p>
      </div>
    </footer>
  );
}
