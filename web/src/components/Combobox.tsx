import { toId } from '@pokehall/shared';
import { useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { IconClose } from './Icons';

export interface Option {
  value: string;
  label: string;
  hint?: string;
  icon?: ReactNode;
  /** Texto extra por el que también se encuentra la opción (otro idioma, código…). */
  buscar?: string;
}

/**
 * Combobox accesible (patrón WAI-ARIA 1.2 con lista emergente) con modo múltiple (chips)
 * o simple. Teclado: ↑/↓ para moverse, Enter para elegir, Escape para cerrar, Retroceso
 * para quitar el último chip.
 */
export function Combobox({
  label,
  placeholder,
  options,
  values,
  onChange,
  multiple = true,
  max = 50,
  renderChip,
}: {
  label: string;
  placeholder?: string;
  options: Option[];
  values: string[];
  onChange: (values: string[]) => void;
  multiple?: boolean;
  max?: number;
  renderChip?: (o: Option) => ReactNode;
}) {
  const { t } = useI18n();
  const id = useId();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const byValue = useMemo(() => new Map(options.map((o) => [o.value, o])), [options]);

  const filtered = useMemo(() => {
    const q = toId(query);
    const pool = options.filter((o) => !values.includes(o.value));
    const list = q
      ? pool
          .filter((o) => toId(o.label).includes(q) || toId(o.value).includes(q) || (o.buscar ? toId(o.buscar).includes(q) : false))
          .sort((a, b) => Number(!toId(a.label).startsWith(q)) - Number(!toId(b.label).startsWith(q)))
      : pool;
    return list.slice(0, max);
  }, [options, values, query, max]);

  function choose(o: Option | undefined) {
    if (!o) return;
    onChange(multiple ? [...values, o.value] : [o.value]);
    setQuery('');
    setActive(0);
    if (!multiple) setOpen(false);
    inputRef.current?.focus();
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter') {
      if (open && filtered[active]) {
        e.preventDefault();
        choose(filtered[active]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'Backspace' && !query && values.length) {
      onChange(values.slice(0, -1));
    }
  }

  const listId = `${id}-lista`;
  return (
    <div className="relative">
      <label htmlFor={id} className="label">
        {label}
      </label>
      {values.length > 0 && (
        <ul className="mb-2 flex flex-wrap gap-1.5" aria-label={label}>
          {values.map((v) => {
            const o = byValue.get(v) ?? { value: v, label: v };
            return (
              <li key={v} className="chip !pr-1">
                {renderChip ? renderChip(o) : (o.icon ?? null)}
                <span>{o.label}</span>
                <button
                  type="button"
                  className="grid h-5 w-5 place-items-center rounded-full hover:bg-[var(--tint)]"
                  aria-label={t('buscar.quitar', { nombre: o.label })}
                  onClick={() => onChange(values.filter((x) => x !== v))}
                >
                  <IconClose size={12} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {(multiple || values.length === 0) && (
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open && filtered.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && filtered[active] ? `${listId}-${active}` : undefined}
          className="input"
          placeholder={placeholder}
          value={query}
          autoComplete="off"
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKey}
        />
      )}
      {open && filtered.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          className="panel absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-xl !bg-[var(--surface-strong)] p-1 shadow-2xl"
        >
          {filtered.map((o, i) => (
            <li
              key={o.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm ${i === active ? 'bg-[var(--tint)]' : ''}`}
            >
              {o.icon}
              <span className="flex-1 truncate">{o.label}</span>
              {o.hint && <span className="text-xs text-[var(--text-faint)]">{o.hint}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
