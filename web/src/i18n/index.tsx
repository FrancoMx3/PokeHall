import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { es } from './es';
import { en } from './en';

export type Lang = 'es' | 'en';
export type Dict = typeof es;
export type Key = keyof Dict;

const DICTS: Record<Lang, Dict> = { es, en };
const KEY = 'pokehall:idioma';

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  /**
   * Traduce una clave; `{nombre}` se sustituye por vars.nombre.
   * Plurales: un texto «singular|plural» elige la forma según vars.n («{n} título|{n} títulos»).
   */
  t: (key: Key, vars?: Record<string, string | number>) => string;
}

const Ctx = createContext<I18n | null>(null);

function initialLang(): Lang {
  const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
  if (saved === 'es' || saved === 'en') return saved;
  return 'es'; // Interfaz en español por defecto.
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang;
    localStorage.setItem(KEY, lang);
  }, [lang]);
  const setLang = useCallback((l: Lang) => setLangState(l), []);
  const value = useMemo<I18n>(() => {
    const dict = DICTS[lang];
    return {
      lang,
      setLang,
      t: (key, vars) => {
        let s: string = dict[key] ?? es[key] ?? String(key);
        if (s.includes('|')) {
          const [uno = '', varios = uno] = s.split('|');
          s = Number(vars?.n) === 1 ? uno : varios;
        }
        if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      },
    };
  }, [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useI18n fuera de I18nProvider');
  return ctx;
}
