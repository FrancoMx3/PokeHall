import type { Equipo, TorneoResumen } from '@pokehall/shared';
import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { compareStore, useCompare } from '../lib/compare';
import { IconScale } from './Icons';

/** Acciones secundarias de un equipo: comparador (y exportar imagen, ver Fase 5). */
export function TeamActions({ equipo }: { equipo: Equipo; torneo?: TorneoResumen }) {
  const { t } = useI18n();
  const list = useCompare();
  const ref = `${equipo.regulacion}/${equipo.id}`;
  const inList = list.includes(ref);
  return (
    <>
      <button type="button" className="btn btn-ghost" aria-pressed={inList} onClick={() => compareStore.toggle(ref)}>
        <IconScale size={16} /> {inList ? t('equipo.enComparador') : t('equipo.comparar')}
      </button>
      {inList && list.length > 1 && (
        <Link to="/comparar" className="btn btn-ghost">
          {t('nav.comparar')} ({list.length})
        </Link>
      )}
    </>
  );
}
