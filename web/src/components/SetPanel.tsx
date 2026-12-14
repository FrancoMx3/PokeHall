import type { PokemonSet, StatKey } from '@pokehall/shared';
import { exportShowdownSet, STAT_KEYS } from '@pokehall/shared';
import { motion } from 'framer-motion';
import { useI18n } from '../i18n';
import { moveInfo, typeColor, typesOf, useDex } from '../lib/dex';
import { CopyButton } from './CopyButton';
import { IconClose } from './Icons';
import { Sprite } from './Sprite';
import { TypeBadge } from './TypeBadge';

const STAT_ES: Record<StatKey, string> = { hp: 'PS', atk: 'Ataque', def: 'Defensa', spa: 'At. Esp.', spd: 'Def. Esp.', spe: 'Velocidad' };
const STAT_EN: Record<StatKey, string> = { hp: 'HP', atk: 'Attack', def: 'Defense', spa: 'Sp. Atk', spd: 'Sp. Def', spe: 'Speed' };
const CATEGORY: Record<string, string> = { Physical: '⚔', Special: '✦', Status: '◐' };

/** Panel con el set completo de un Pokémon del equipo. */
export function SetPanel({ set, onClose }: { set: PokemonSet; onClose?: () => void }) {
  const { t, lang } = useI18n();
  const dex = useDex();
  const types = typesOf(dex, set.especie);
  const labels = lang === 'es' ? STAT_ES : STAT_EN;
  const hasDetail = Boolean(set.habilidad || set.movimientos.length || set.naturaleza || set.evs);
  // Champions usa "puntos de stat" (máx. 32 por stat); los juegos clásicos, EVs hasta 252.
  const evValues = Object.values(set.evs ?? {});
  const evMax = evValues.length && Math.max(...evValues) <= 32 && evValues.reduce((a, b) => a + b, 0) <= 66 ? 32 : 252;
  const accent = typeColor(types[0]);

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="marble relative mx-auto max-w-4xl overflow-hidden rounded-3xl"
      aria-labelledby="set-titulo"
    >
      <div aria-hidden className="absolute inset-x-0 top-0 h-1" style={{ background: `linear-gradient(90deg, ${accent}, var(--accent), ${typeColor(types[1] ?? types[0])})` }} />
      {onClose && (
        <button type="button" onClick={onClose} className="btn btn-ghost absolute right-3 top-3 !p-2" aria-label={t('set.cerrar')}>
          <IconClose size={16} />
        </button>
      )}
      <div className="grid gap-6 p-5 sm:p-7 md:grid-cols-[220px_1fr]">
        <div className="flex flex-col items-center text-center">
          <div className="grid h-40 w-40 place-items-center rounded-full" style={{ background: `radial-gradient(circle, color-mix(in srgb, ${accent} 30%, transparent), transparent 70%)` }}>
            <Sprite especie={set.especie} size={128} />
          </div>
          <h2 id="set-titulo" className="mt-2 font-display text-2xl font-semibold">
            {set.apodo ? `${set.apodo}` : set.especie}
          </h2>
          {set.apodo && <p className="text-sm text-[var(--text-muted)]">{set.especie}</p>}
          <div className="mt-2 flex gap-1.5" aria-label={t('set.tipos')}>
            {types.map((ty) => (
              <TypeBadge key={ty} type={ty} />
            ))}
          </div>
          <div className="mt-4">
            <CopyButton text={exportShowdownSet(set)} label={t('set.copiar')} done={t('equipo.copiado')} small />
          </div>
        </div>

        <div className="space-y-5">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label={t('set.objeto')} value={set.objeto} />
            <Field label={t('set.habilidad')} value={set.habilidad} />
            <Field label={t('set.tera')} value={set.teratipo ? <TypeBadge type={set.teratipo} /> : null} />
            <Field label={t('set.naturaleza')} value={set.naturaleza} />
            <Field label={t('set.nivel')} value={set.nivel ? String(set.nivel) : null} />
          </dl>

          {!hasDetail && <p className="rounded-xl border border-dashed border-[var(--border)] p-3 text-sm text-[var(--text-muted)]">{t('set.sinSets')}</p>}

          {set.movimientos.length > 0 && (
            <div>
              <p className="label">{t('set.movimientos')}</p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {set.movimientos.map((m) => {
                  const info = moveInfo(dex, m);
                  const color = typeColor(info?.t);
                  return (
                    <li
                      key={m}
                      className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium"
                      style={{ borderColor: `color-mix(in srgb, ${color} 55%, transparent)`, background: `linear-gradient(90deg, color-mix(in srgb, ${color} 22%, transparent), transparent)` }}
                    >
                      <span className="h-6 w-1.5 rounded-full" style={{ background: color }} aria-hidden />
                      <span className="flex-1">{m}</span>
                      {info && (
                        <>
                          <span className="text-xs text-[var(--text-muted)]" title={info.c}>
                            <span aria-hidden>{CATEGORY[info.c]}</span>
                            <span className="sr-only">{info.c}</span>
                          </span>
                          <TypeBadge type={info.t} small />
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {(set.evs || set.ivs) && (
            <div className="grid gap-4 sm:grid-cols-2">
              {set.evs && <StatBars title={t('set.evs')} stats={set.evs} max={evMax} labels={labels} />}
              {set.ivs && <StatBars title={t('set.ivs')} stats={set.ivs} max={31} labels={labels} muted />}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
}

function Field({ label, value }: { label: string; value: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="rounded-xl bg-[rgb(212_166_42/0.05)] px-3 py-2">
      <dt className="label !mb-1">{label}</dt>
      <dd className="text-sm font-semibold">{value || <span className="text-[var(--text-faint)]">{t('set.sinDato')}</span>}</dd>
    </div>
  );
}

function StatBars({ title, stats, max, labels, muted = false }: { title: string; stats: Partial<Record<StatKey, number>>; max: number; labels: Record<StatKey, string>; muted?: boolean }) {
  return (
    <div>
      <p className="label">{title}</p>
      <ul className="space-y-1.5">
        {STAT_KEYS.map((k) => {
          const v = stats[k];
          return (
            <li key={k} className="grid grid-cols-[72px_1fr_32px] items-center gap-2 text-xs">
              <span className="text-[var(--text-muted)]">{labels[k]}</span>
              <span className="h-2 overflow-hidden rounded-full bg-[rgb(255_255_255/0.06)]">
                <motion.span
                  className={`block h-full rounded-full ${muted ? 'bg-[var(--text-faint)]' : 'bg-gradient-to-r from-[var(--color-gold-600)] to-[var(--color-gold-300)]'}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, ((v ?? 0) / max) * 100)}%` }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                />
              </span>
              <span className="text-right tabular-nums">{v ?? '—'}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
