import { useEffect, useState } from 'react';

/** El texto responde al teclado de inmediato aunque el filtrado de todo el archivo tarde. */
export function DebouncedInput({
  id,
  value,
  placeholder,
  onChange,
  type = 'text',
}: {
  id?: string;
  value: string;
  placeholder?: string;
  onChange: (v: string) => void;
  type?: 'text' | 'search';
}) {
  const [local, setLocal] = useState(value);
  useEffect(() => setLocal(value), [value]);
  useEffect(() => {
    if (local.trim() === value) return;
    const handle = setTimeout(() => onChange(local.trim()), 300);
    return () => clearTimeout(handle);
  }, [local, value, onChange]);
  return (
    <input
      id={id}
      className="input"
      type={type}
      value={local}
      placeholder={placeholder}
      onChange={(e) => setLocal(e.target.value)}
    />
  );
}
