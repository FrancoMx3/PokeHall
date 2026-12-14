import type { Equipo, TorneoResumen } from '@pokehall/shared';
import { motion } from 'framer-motion';
import { useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import { IconClose } from '../components/Icons';
import { Medal, rankTone } from '../components/Medal';
import { RegChip } from '../components/RegChip';
import { Sprite } from '../components/Sprite';
import { EmptyState, ErrorState, Loading, PageTitle } from '../components/States';
import { teamPath } from '../components/TeamCard';
import { useI18n } from '../i18n';
import { compareStore, useCompare } from '../lib/compare';
import { useData, useDataMany } from '../lib/data';
import { moveInfo, typeColor, useDex } from '../lib/dex';
import { formatDate } from '../lib/format';

export default function ComparePage() {
  const { t, lang } = useI18n();
  const list = useCompare();
  const regs = useMemo(() => [...new Set(list.map((r) => r.split('/')[0]!))], [list]);
  const lists = useDataMany<Equipo[]>(regs.map((r) => `equipos/${r}.json`));
  const torneos = useData<TorneoResumen[]>('torneos.json').data;
  const nombreTorneo = useMemo(() => new Map(torneos?.map((x) => [x.id, x.nombre])), [torneos]);

  const equipos = useMemo(() => {
    if (!lists.data) return null;
    const all = new Map(lists.data.flat().map((e) => [`${e.regulacion}/${e.id}`, e]));
    return list.map((ref) => ({ ref, equipo: all.get(ref) ?? null }));
  }, [lists.data, list]);

  // Equipos que ya no existen en los datos (p. ej. tras una corrección) se retiran solos.
  const missingKey = equipos?.filter((x) => !x.equipo).map((x) => x.ref).join('|') ?? '';
  useEffect(() => {
    if (missingKey) compareStore.set(list.filter((r) => !missingKey.split('|').includes(r)));
  }, [missingKey, list]);

  const found = useMemo(() => equipos?.flatMap((x) => (x.equipo ? [x.equipo] : [])) ?? [], [equipos]);
  // Pokémon que aparecen en al menos dos de los equipos comparados.
  const comunes = useMemo(() => {
    const count = new Map<string, number>();
    for (const e of found) for (const id of new Set(e.pokemon.map((p) => p.especie_id))) count.set(id, (count.get(id) ?? 0) + 1);
    return new Set([...count].filter(([, n]) => n >= 2).map(([id]) => id));
  }, [found]);
  const nombresComunes = [...new Map(found.flatMap((e) => e.pokemon).filter((p) => comunes.has(p.especie_id)).map((p) => [p.especie_id, p.especie])).values()];

  return (
    <div>
      <PageTitle title={t('comparar.titulo')} subtitle={t('comparar.sub')} />
      {list.length === 0 ? (
        <EmptyState title={t('comparar.vacio')}>
          <Link to="/buscar" className="btn btn-primary mt-4">
            {t('nav.buscar')}
          </Link>
        </EmptyState>
      ) : lists.loading && !lists.data ? (
        <Loading />
      ) : lists.error ? (
        <ErrorState error={lists.error} />
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-center justify-center gap-3">
            <p className="text-sm text-[var(--text-muted)]">
              {t('comparar.comunes')}:{' '}
              {found.length < 2 ? '—' : comunes.size === 0 ? t('comparar.ninguno') : nombresComunes.join(' · ')}
            </p>
            <button type="button" className="btn btn-ghost !py-1 text-sm" onClick={() => compareStore.set([])}>
              {t('comparar.vaciar')}
            </button>
          </div>
          <div className={`grid gap-4 ${found.length === 3 ? 'lg:grid-cols-3' : found.length === 2 ? 'md:grid-cols-2' : 'mx-auto max-w-md'}`}>
            {found.map((e, i) => (
              <motion.section
                key={e.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.12 }}
                className="panel relative rounded-2xl p-4"
                style={{ borderColor: `color-mix(in oklab, ${rankTone(e.puesto).color} 40%, transparent)` }}
                aria-label={`${e.jugador_nombre} · ${nombreTorneo.get(e.torneo_id) ?? e.torneo_id}`}
              >
                <button
                  type="button"
                  className="absolute right-3 top-3 rounded-full p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-sunken)] hover:text-[var(--text)]"
                  onClick={() => compareStore.remove(`${e.regulacion}/${e.id}`)}
                  aria-label={t('comparar.quitar')}
                  title={t('comparar.quitar')}
                >
                  <IconClose size={16} />
                </button>
                <Link to={teamPath(e.regulacion, e.id)} className="flex items-center gap-3 pr-8">
                  <Medal puesto={e.puesto} etiqueta={e.etiqueta_puesto} size={40} />
                  <div className="min-w-0">
                    <p className="truncate font-display text-lg font-semibold">{e.jugador_nombre}</p>
                    <p className="truncate text-xs text-[var(--text-muted)]">{nombreTorneo.get(e.torneo_id) ?? e.torneo_id}</p>
                    <p className="mt-0.5 flex items-center gap-2 text-xs text-[var(--text-faint)]">
                      {formatDate(e.fecha, lang)} <RegChip id={e.regulacion} />
                    </p>
                  </div>
                </Link>
                <ul className="mt-4 space-y-2">
                  {e.pokemon.map((p, k) => (
                    <CompareSet key={`${p.especie}-${k}`} p={p} comun={comunes.has(p.especie_id)} />
                  ))}
                </ul>
              </motion.section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function CompareSet({ p, comun }: { p: Equipo['pokemon'][number]; comun: boolean }) {
  const dex = useDex();
  const { t } = useI18n();
  return (
    <li className={`flex gap-3 rounded-xl border p-2 ${comun ? 'border-[var(--border-strong)] bg-[var(--hover)]' : 'border-[var(--border)]'}`}>
      <Sprite especie={p.especie} size={56} />
      <div className="min-w-0 flex-1 text-xs">
        <p className="truncate text-sm font-semibold">
          {p.especie}
          {comun && <span className="sr-only"> ({t('comparar.comunes')})</span>}
        </p>
        <p className="truncate text-[var(--text-muted)]">{[p.objeto, p.habilidad, p.teratipo ? `Tera ${p.teratipo}` : null].filter(Boolean).join(' · ') || t('set.sinDato')}</p>
        {p.movimientos.length > 0 && (
          <ul className="mt-1 flex flex-wrap gap-1">
            {p.movimientos.map((m) => {
              const info = moveInfo(dex, m);
              return (
                <li key={m} className="rounded px-1.5 py-0.5 text-[11px]" style={{ background: `${typeColor(info?.t)}26`, boxShadow: `inset 2px 0 0 ${typeColor(info?.t)}` }}>
                  {info?.n ?? m}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </li>
  );
}
