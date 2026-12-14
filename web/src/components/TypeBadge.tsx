import { TYPE_ES } from '@pokehall/shared';
import { typeColor } from '../lib/dex';
import { useI18n } from '../i18n';

export function TypeBadge({ type, small = false }: { type: string; small?: boolean }) {
  const { lang } = useI18n();
  const color = typeColor(type);
  return (
    <span
      className={`inline-flex items-center rounded-md font-semibold uppercase tracking-wide text-white ${small ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-xs'}`}
      style={{ background: color, textShadow: '0 1px 1px rgb(0 0 0 / 0.45)', boxShadow: `0 0 0 1px rgb(0 0 0 / 0.15) inset` }}
    >
      {lang === 'es' ? (TYPE_ES[type] ?? type) : type}
    </span>
  );
}
