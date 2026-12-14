import { useState } from 'react';
import { IconCheck, IconCopy } from './Icons';

/** Copia texto al portapapeles con confirmación visible y anunciada a lectores de pantalla. */
export function CopyButton({ text, label, done, primary = false, small = false }: { text: string; label: string; done: string; primary?: boolean; small?: boolean }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Respaldo para navegadores sin permiso de portapapeles.
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  return (
    <button type="button" onClick={copy} className={`btn ${primary ? 'btn-primary' : 'btn-ghost'} ${small ? '!px-2.5 !py-1.5 text-xs' : ''}`}>
      {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
      <span aria-live="polite">{copied ? done : label}</span>
    </button>
  );
}
