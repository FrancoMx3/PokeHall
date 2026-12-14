import type { IndiceEspecie, IndiceJugador } from '@pokehall/shared';
import { toId } from '@pokehall/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import { flag, formatNumber } from '../lib/format';
import { EASE } from '../lib/motion';
import { norm, sugerencias, type Sugerencia } from '../lib/sugerencias';
import { IconSearch } from './Icons';
import { Sprite } from './Sprite';

export function OmniSearch() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [armed, setArmed] = useState(false);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const especies = useData<IndiceEspecie[]>(armed ? 'bot/especies.json' : null).data;
  const jugadores = useData<IndiceJugador[]>(armed ? 'bot/jugadores.json' : null).data;
  const items = useMemo(() => sugerencias(q, especies ?? [], jugadores ?? []), [q, especies, jugadores]);
  const showList = open && items.length > 0;

  function go(s: Sugerencia) {
    setOpen(false);
    if (s.tipo === 'pokemon') navigate(`/buscar?pk=${s.id}`);
    else navigate(s.perfil ? `/jugador/${s.id}` : `/buscar?jugador=${encodeURIComponent(s.nombre)}`);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (showList && active >= 0) return go(items[active]!);
    const query = q.trim();
    if (!query) return navigate('/buscar');
    const exact = items.find((s) => toId(s.nombre) === toId(query));
    if (exact) return go(exact);
    navigate(`/buscar?jugador=${encodeURIComponent(query)}`);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!items.length) return;
      e.preventDefault();
      setOpen(true);
      const delta = e.key === 'ArrowDown' ? 1 : -1;
      // -1 = ninguna opción activa (el texto escrito); el recorrido da la vuelta en ambos sentidos.
      setActive((a) => {
        const next = a + delta;
        return next < -1 ? items.length - 1 : next >= items.length ? -1 : next;
      });
    } else if (e.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    }
  }

  const firstPlayer = items.findIndex((s) => s.tipo === 'jugador');
  return (
    <form onSubmit={submit} role="search" className="relative w-full">
      <label htmlFor={`${listId}-input`} className="sr-only">
        {t('home.buscar.placeholder')}
      </label>
      <div className="panel flex items-center gap-2 rounded-full p-1.5 pl-5 transition-[border-color,box-shadow] duration-300 focus-within:border-[var(--accent)] focus-within:shadow-[0_0_0_4px_var(--tint)]">
        <IconSearch className="shrink-0 text-[var(--text-faint)]" />
        <input
          ref={inputRef}
          id={`${listId}-input`}
          className="min-w-0 flex-1 bg-transparent py-2 text-base text-[var(--text-strong)] outline-none placeholder:text-[var(--text-faint)]"
          placeholder={t('home.buscar.placeholder')}
          value={q}
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          onFocus={() => {
            setArmed(true);
            setOpen(true);
          }}
          onPointerEnter={() => setArmed(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onKeyDown={onKeyDown}
        />
        <button className="btn btn-primary shrink-0 !px-5 !py-2.5" type="submit">
          {t('home.buscar.boton')}
        </button>
      </div>

      <AnimatePresence>
        {showList && (
          <motion.ul
            id={listId}
            role="listbox"
            aria-label={t('omni.sugerencias')}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="panel absolute inset-x-0 top-[calc(100%+0.5rem)] z-30 origin-top overflow-hidden rounded-2xl p-1.5 text-left"
          >
            {items.map((s, i) => (
              <li key={`${s.tipo}-${s.id}`} role="presentation">
                {(i === 0 || i === firstPlayer) && (
                  <p className="eyebrow px-3 pb-1 pt-2 text-[var(--text-faint)]" aria-hidden>
                    {s.tipo === 'pokemon' ? t('omni.pokemon') : t('omni.jugadores')}
                  </p>
                )}
                <div
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => go(s)}
                  onPointerMove={() => setActive(i)}
                  className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 transition-colors ${i === active ? 'bg-[var(--tint)]' : ''}`}
                >
                  {s.tipo === 'pokemon' ? (
                    <>
                      <Sprite especie={s.nombre} size={36} animated={false} />
                      <span className="flex-1 font-medium text-[var(--text-strong)]">
                        <Highlight text={s.nombre} q={q} />
                      </span>
                      <span className="num text-xs text-[var(--text-faint)]">{t('omni.equipos', { n: formatNumber(s.usos, lang) })}</span>
                    </>
                  ) : (
                    <>
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[var(--border-strong)] font-display text-base font-semibold text-[var(--accent)]">
                        {s.pais ? <span aria-hidden>{flag(s.pais)}</span> : s.nombre.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-[var(--text-strong)]">
                          <Highlight text={s.nombre} q={q} />
                        </span>
                        <span className="block text-xs text-[var(--text-faint)]">
                          {s.titulos > 0 ? t('cuenta.titulos', { n: s.titulos }) : t('cuenta.top5', { n: s.top5 })}
                        </span>
                      </span>
                    </>
                  )}
                </div>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </form>
  );
}

/** Resalta la parte que coincide con lo escrito. */
function Highlight({ text, q }: { text: string; q: string }) {
  // Plegado carácter a carácter: conserva la longitud para que los índices coincidan con el original.
  const fold = (s: string) => [...s].map((c) => norm(c)[0] ?? c).join('');
  const needle = fold(q.trim());
  const i = needle ? fold(text).indexOf(needle) : -1;
  if (i < 0) return <>{text}</>;
  const end = i + needle.length;
  return (
    <>
      {text.slice(0, i)}
      <mark className="bg-transparent text-[var(--accent)] underline decoration-[var(--accent)] decoration-1 underline-offset-4">{text.slice(i, end)}</mark>
      {text.slice(end)}
    </>
  );
}
