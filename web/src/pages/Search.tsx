import type { Equipo, Manifest, RegResumen, TeamFilters, TorneoResumen } from '@pokehall/shared';
import {
  countActiveFilters,
  filtersFromParams,
  filtersToParams,
  filterTeams,
  JUEGO_TODOS,
  toId,
} from '@pokehall/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ExtendedSearch } from '../components/ExtendedSearch';
import { filtrarListas } from '../lib/explore';
import { Combobox } from '../components/Combobox';
import { DebouncedInput } from '../components/DebouncedInput';
import { IconCheck, IconClose, IconFilter, IconLink } from '../components/Icons';
import { Medal } from '../components/Medal';
import { juegoDeFactory, juegoInfo } from '../components/RegChip';
import { Sprite } from '../components/Sprite';
import { EmptyState, ErrorState, PageTitle } from '../components/States';
import { TeamCard, TeamCardSkeleton, fromEquipo } from '../components/TeamCard';
import { TypeBadge } from '../components/TypeBadge';
import { useI18n } from '../i18n';
import { useData, useDataMany } from '../lib/data';
import { formatDate, formatNumber } from '../lib/format';
import { buildOptions } from '../lib/options';
import { groupRegs, juegoName, regName } from '../lib/regs';

const PAGE = 24;

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const { lang, t } = useI18n(),
    es = lang === 'es';
  const vistaSeleccionada: 'todos' | 'general' | 'ampliado' | 'alquiler' | 'japon' =
    (params.get('vista') ?? 'todos') as 'todos' | 'general' | 'ampliado' | 'alquiler' | 'japon';

  const panels: ReactNode =
    vistaSeleccionada === 'general' ? <TournamentSearch vista={vistaSeleccionada} /> : <ExtendedSearch vista={vistaSeleccionada} />;

  return (
    <>
      <PageTitle title={t('buscar.titulo')} />
      {panels}
    </>
  );
}

function setVista(params: URLSearchParams, setParams: (p: URLSearchParams) => void, vista: string) {
  const p = new URLSearchParams(params);
  p.set('vista', vista);
  setParams(p);
}

function TournamentSearch({ vista }: { vista: 'todos' | 'general' | 'ampliado' | 'alquiler' | 'japon' }) {
  const { t, lang } = useI18n();
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => filtersFromParams(params), [params]);
  const manifest = useData<Manifest>('manifest.json');
  const torneos = useData<TorneoResumen[]>('torneos.json').data;
  const [visible, setVisible] = useState(PAGE);
  const [drawer, setDrawer] = useState(false);
  const [copied, setCopied] = useState(false);

  const juegoActivo = filters.regulaciones.length ? null : (filters.juego ?? JUEGO_TODOS);
  const juegoDe = useMemo(() => juegoDeFactory(manifest.data), [manifest.data]);
  const regsToLoad = useMemo(() => {
    const all = manifest.data?.regulaciones.filter((r) => r.equipos > 0) ?? [];
    const chosen = filters.regulaciones.length
      ? all.filter((r) => filters.regulaciones.includes(r.id))
      : all.filter((r) => juegoActivo === JUEGO_TODOS || r.juego === juegoActivo);
    return chosen.map((r) => `equipos/${r.id}.json`);
  }, [manifest.data, filters.regulaciones, juegoActivo]);
  const teamsState = useDataMany<Equipo[]>(manifest.data ? regsToLoad : []);
  const equipos = useMemo(() => (teamsState.data ?? []).flat(), [teamsState.data]);
  const options = useMemo(() => buildOptions(equipos), [equipos]);
  const torneoNombre = useMemo(() => new Map(torneos?.map((x) => [x.id, x.nombre])), [torneos]);
  const results = useMemo(() => {
    const rows = filterTeams(equipos, { ...filters, juego: juegoActivo }, { juegoDe });
    if (!['q', 'nat', 'evento', 'sets', 'top'].some((k) => params.has(k))) return rows;
    const allowed = new Set(
      filtrarListas(
        rows.map((e) => ({
          origen: 'top5',
          clase: 'resultado',
          url: '',
          interno: e.id,
          autor: e.jugador_nombre,
          titulo: torneoNombre.get(e.torneo_id) ?? e.torneo_id,
          torneo: e.torneo_id,
          division: e.division,
          reg: e.regulacion,
          puesto: e.puesto,
          codigo: e.codigo_alquiler ?? null,
          fechaPublicacion: e.fecha,
          pokemon: e.pokemon.map((p) => p.especie),
          datos: e.pokemon.map((p) => ({
            item: p.objeto ?? '',
            ability: p.habilidad ?? '',
            nature: p.naturaleza ?? '',
            tera: p.teratipo ?? '',
            moves: p.movimientos.join(' / '),
          })),
        })),
        params,
      ).map((r) => r.interno),
    );
    return rows.filter((e) => allowed.has(e.id));
  }, [equipos, filters, juegoActivo, juegoDe, params, torneoNombre]);
  const active = countActiveFilters(filters);

  useEffect(() => setVisible(PAGE), [params]);

  function update(patch: Partial<TeamFilters>) {
    const next = filtersToParams({ ...filters, ...patch });
    for (const key of ['vista', 'q', 'nat', 'evento', 'sets', 'top'])
      if (params.has(key)) next.set(key, params.get(key)!);
    setParams(next, { replace: true });
  }
  function updateSet(patch: Partial<TeamFilters['set']>) {
    update({ set: { ...filters.set, ...patch } });
  }
  async function share() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const panel = (
    <FilterPanel
      filters={filters}
      update={update}
      updateSet={updateSet}
      manifest={manifest.data}
      juegoActivo={juegoActivo}
      options={options}
      torneoNombre={torneoNombre}
      onClear={() => setVista(params, setParams, vista)}
      vista={vista}
      onVistaChange={(v) => {
        const p = new URLSearchParams(params);
        p.set('vista', v);
        setParams(p);
      }}
    />
  );

  return (
    <div>
      <div className="lg:grid lg:grid-cols-[320px_1fr] lg:gap-8">
        <aside className="hidden lg:block" aria-label={t('buscar.filtros')}>
          <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto pr-1">
            {panel}
          </div>
        </aside>

        <section aria-live="polite" aria-busy={teamsState.loading}>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-ghost lg:hidden"
              onClick={() => setDrawer(true)}
            >
              <IconFilter size={16} /> {t('buscar.verFiltros', { n: active })}
            </button>
            <p className="num font-display text-2xl font-semibold text-[var(--text-strong)]">
              {results.length === 1
                ? t('buscar.resultado')
                : t('buscar.resultados', { n: formatNumber(results.length, lang) })}
            </p>
            <div className="ml-auto flex items-center gap-2">
              <label className="sr-only" htmlFor="orden">
                {t('buscar.orden')}
              </label>
              <select
                id="orden"
                className="input !w-auto !py-1.5 text-sm"
                value={filters.orden}
                onChange={(e) => update({ orden: e.target.value as TeamFilters['orden'] })}
              >
                <option value="reciente">{t('buscar.orden.reciente')}</option>
                <option value="antiguo">{t('buscar.orden.antiguo')}</option>
                <option value="puesto">{t('buscar.orden.puesto')}</option>
              </select>
              <button
                type="button"
                className="btn btn-ghost !py-1.5 text-sm"
                onClick={share}
                title={t('buscar.compartir')}
              >
                {copied ? <IconCheck size={16} /> : <IconLink size={16} />}
                <span className="hidden sm:inline">
                  {copied ? t('buscar.copiado') : t('buscar.compartir')}
                </span>
              </button>
            </div>
          </div>

          {['q', 'nat', 'evento', 'sets', 'top']
            .filter((k) => params.has(k))
            .map((k) => (
              <button
                key={k}
                className="chip mb-3"
                onClick={() => {
                  const p = new URLSearchParams(params);
                  p.delete(k);
                  setParams(p);
                }}
              >
                {k}: {params.get(k)} ×
              </button>
            ))}

          <ActiveFilters
            filters={filters}
            update={update}
            updateSet={updateSet}
            options={options}
            torneoNombre={torneoNombre}
            manifest={manifest.data}
          />

          {teamsState.error ? (
            <ErrorState error={teamsState.error} />
          ) : teamsState.loading && !equipos.length ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 9 }, (_, i) => (
                <TeamCardSkeleton key={i} />
              ))}
            </div>
          ) : results.length === 0 ? (
            <EmptyState title={t('buscar.vacio')}>{t('buscar.vacio.sugerencia')}</EmptyState>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {results.slice(0, visible).map((e, i) => (
                  <TeamCard
                    key={e.id}
                    data={fromEquipo(e, torneoNombre.get(e.torneo_id) ?? e.torneo_id)}
                    index={i % PAGE}
                  />
                ))}
              </div>
              {visible < results.length && (
                <div className="mt-8 text-center">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setVisible((v) => v + PAGE)}
                  >
                    {t('buscar.masResultados')} ({formatNumber(results.length - visible, lang)})
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Cajón de filtros en móvil */}
      <AnimatePresence>
        {drawer && (
          <motion.div
            className="fixed inset-0 z-50 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <div
              className="absolute inset-0 bg-black/60"
              onClick={() => setDrawer(false)}
              aria-hidden
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={t('buscar.filtros')}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-y-auto rounded-t-3xl border-t border-[var(--border-strong)] bg-[var(--bg-elev)] p-5"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-display text-lg">{t('buscar.filtros')}</h2>
                <button
                  className="btn btn-ghost !p-2"
                  onClick={() => setDrawer(false)}
                  aria-label={t('nav.cerrar')}
                >
                  <IconClose />
                </button>
              </div>
              {panel}
              <button
                className="btn btn-primary sticky bottom-0 mt-4 w-full justify-center"
                onClick={() => setDrawer(false)}
              >
                {t('buscar.aplicar')} ({formatNumber(results.length, lang)})
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FilterPanel(props: {
  onClear: () => void;
  filters: TeamFilters;
  update: (p: Partial<TeamFilters>) => void;
  updateSet: (p: Partial<TeamFilters['set']>) => void;
  manifest: Manifest | null;
  juegoActivo: string | null;
  options: ReturnType<typeof buildOptions>;
  torneoNombre: Map<string, string>;
  vista: 'todos' | 'general' | 'ampliado' | 'alquiler' | 'japon';
  onVistaChange: (v: string) => void;
}) {
  const { t, lang } = useI18n();
  const {
    filters: f,
    update: up,
    updateSet: upSet,
    manifest: m,
    options: o,
    vista,
    onVistaChange,
  } = props;
  const speciesOpts = o.especies.map((s) => ({
    value: s.value,
    label: s.label,
    hint: String(s.count),
    icon: <Sprite especie={s.label} size={28} animated={false} />,
  }));
  const simple = (list: { value: string; label: string; count: number }[]) =>
    list.map((x) => ({ value: x.label, label: x.label, hint: String(x.count) }));
  return (
    <div className="panel space-y-5 rounded-2xl p-4">
      <GameRegPicker filters={f} update={up} manifest={m} juegoActivo={props.juegoActivo} />
      <Group title={t('buscar.tipo')}>
        <select
          className="input"
          value={vista}
          onChange={(e) => onVistaChange(e.target.value)}
        >
          <option value="todos">{t('buscar.tipo.todos')}</option>
          <option value="general">{t('buscar.tipo.top5')}</option>
          <option value="ampliado">{t('buscar.tipo.ampliado')}</option>
          <option value="alquiler">{t('buscar.tipo.alquiler')}</option>
          <option value="japon">{t('buscar.tipo.japon')}</option>
        </select>
      </Group>
      <Group title={t('buscar.puesto')}>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((p) => {
            const on = f.puestos.includes(p);
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                aria-label={t(`puesto.${p}` as 'puesto.1')}
                onClick={() =>
                  up({ puestos: on ? f.puestos.filter((x) => x !== p) : [...f.puestos, p] })
                }
                className={`rounded-full p-0.5 transition ${on ? 'ring-2 ring-[var(--accent)]' : 'opacity-60 hover:opacity-100'}`}
              >
                <Medal puesto={p} size={32} />
              </button>
            );
          })}
        </div>
      </Group>
      <div>
        <label className="label" htmlFor="filtro-torneo">
          {t('buscar.torneo')}
        </label>
        <select
          id="filtro-torneo"
          className="input"
          value={f.torneo ?? ''}
          onChange={(e) => up({ torneo: e.target.value || null })}
        >
          <option value="">{t('buscar.todos')}</option>
          {o.torneos.map((x) => (
            <option key={x.value} value={x.value}>
              {props.torneoNombre.get(x.value) ?? x.value} · {formatDate(x.fecha, lang)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="filtro-jugador">
          {t('buscar.jugador')}
        </label>
        <DebouncedInput
          id="filtro-jugador"
          value={f.jugador ?? ''}
          placeholder={t('buscar.jugador.placeholder')}
          onChange={(v) => up({ jugador: v || null })}
        />
      </div>
      <Combobox
        label={t('buscar.pokemon')}
        placeholder={t('buscar.pokemon.placeholder')}
        options={speciesOpts}
        values={f.pokemon}
        onChange={(v) => up({ pokemon: v.map(toId) })}
      />
      <Combobox
        label={t('buscar.excluir')}
        placeholder={t('buscar.excluir.placeholder')}
        options={speciesOpts}
        values={f.excluir}
        onChange={(v) => up({ excluir: v.map(toId) })}
      />
      <fieldset className="rounded-xl border border-[var(--border)] p-3">
        <legend className="label px-1">{t('buscar.set')}</legend>
        <p className="mb-3 text-xs text-[var(--text-faint)]">{t('buscar.set.ayuda')}</p>
        <div className="space-y-3">
          <Combobox
            label={t('buscar.set.especie')}
            options={o.especies.map((s) => ({
              value: s.label,
              label: s.label,
              hint: String(s.count),
              icon: <Sprite especie={s.label} size={24} animated={false} />,
            }))}
            values={f.set.especie ? [f.set.especie] : []}
            onChange={(v) => upSet({ especie: v[0] ?? null })}
            multiple={false}
            placeholder={t('buscar.cualquiera')}
          />
          <Combobox
            label={t('buscar.set.objeto')}
            options={simple(o.objetos)}
            values={f.set.objeto ? [f.set.objeto] : []}
            onChange={(v) => upSet({ objeto: v[0] ?? null })}
            multiple={false}
            placeholder={t('buscar.cualquiera')}
          />
          <Combobox
            label={t('buscar.set.habilidad')}
            options={simple(o.habilidades)}
            values={f.set.habilidad ? [f.set.habilidad] : []}
            onChange={(v) => upSet({ habilidad: v[0] ?? null })}
            multiple={false}
            placeholder={t('buscar.cualquiera')}
          />
          <Combobox
            label={t('buscar.set.tera')}
            options={o.teratipos.map((x) => ({
              value: x.label,
              label: x.label,
              hint: String(x.count),
              icon: <TypeBadge type={x.label} small />,
            }))}
            values={f.set.teratipo ? [f.set.teratipo] : []}
            onChange={(v) => upSet({ teratipo: v[0] ?? null })}
            multiple={false}
            placeholder={t('buscar.cualquiera')}
            renderChip={(x) => <TypeBadge type={x.label} small />}
          />
          <Combobox
            label={t('buscar.set.movimientos')}
            options={simple(o.movimientos)}
            values={f.set.movimientos}
            onChange={(v) => upSet({ movimientos: v })}
            max={4 * 12}
            placeholder={t('buscar.cualquiera')}
          />
        </div>
      </fieldset>
      <Group title={t('buscar.division')}>
        <div className="flex flex-wrap gap-1.5">
          <Toggle pressed={!f.division} onClick={() => up({ division: null })}>
            {t('buscar.todas')}
          </Toggle>
          {(['masters', 'senior', 'junior'] as const).map((d) => (
            <Toggle
              key={d}
              pressed={f.division === d}
              onClick={() => up({ division: f.division === d ? null : d })}
            >
              {t(`division.${d}`)}
            </Toggle>
          ))}
        </div>
      </Group>
      <Group title={t('buscar.fechas')}>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-[var(--text-muted)]">
            {t('buscar.desde')}
            <input
              type="date"
              className="input mt-1"
              value={f.desde ?? ''}
              onChange={(e) => up({ desde: e.target.value || null })}
            />
          </label>
          <label className="text-xs text-[var(--text-muted)]">
            {t('buscar.hasta')}
            <input
              type="date"
              className="input mt-1"
              value={f.hasta ?? ''}
              onChange={(e) => up({ hasta: e.target.value || null })}
            />
          </label>
        </div>
      </Group>
      {countActiveFilters(f) > 0 && (
        <button
          type="button"
          className="btn btn-ghost w-full justify-center"
          onClick={props.onClear}
        >
          {t('buscar.limpiar')}
        </button>
      )}
    </div>
  );
}

/**
 * Selector de juego y regulación agrupado: "Pokémon Champions" con M-A…M-D debajo, "Escarlata y
 * Púrpura" con A…J, y los juegos anteriores con sus VGC. Elegir un juego abarca todas sus
 * regulaciones; elegir regulaciones concretas sustituye al juego.
 */
function GameRegPicker({
  filters: f,
  update: up,
  manifest,
  juegoActivo,
}: {
  filters: TeamFilters;
  update: (p: Partial<TeamFilters>) => void;
  manifest: Manifest | null;
  juegoActivo: string | null;
}) {
  const { t, lang } = useI18n();
  const grupos = groupRegs(manifest);
  const toggleReg = (r: RegResumen) => {
    const on = f.regulaciones.includes(r.id);
    up({
      juego: null,
      regulaciones: on ? f.regulaciones.filter((x) => x !== r.id) : [...f.regulaciones, r.id],
    });
  };
  return (
    <Group title={t('buscar.juego')}>
      <div className="space-y-2">
        <Toggle
          pressed={juegoActivo === JUEGO_TODOS}
          onClick={() => up({ juego: JUEGO_TODOS, regulaciones: [] })}
        >
          {t('buscar.todosJuegos')}
        </Toggle>
        {grupos.map(({ juego, regs }) => {
          const on = juegoActivo === juego.id;
          const algunaReg = regs.some((r) => f.regulaciones.includes(r.id));
          return (
            <div
              key={juego.id}
              className={`rounded-xl border p-2.5 transition-colors ${on || algunaReg ? 'border-[var(--accent)] bg-[var(--hover)]' : 'border-[var(--border)]'}`}
            >
              <button
                type="button"
                aria-pressed={on}
                onClick={() => up({ juego: juego.id, regulaciones: [] })}
                className="group flex w-full items-baseline justify-between gap-2 text-left"
              >
                <span
                  className={`font-display text-[1.05rem] font-semibold leading-tight transition-colors ${on ? 'text-[var(--accent)]' : 'text-[var(--text-strong)] group-hover:text-[var(--accent)]'}`}
                >
                  {juegoName(juego, lang)}
                </span>
                <span className="num shrink-0 text-[11px] text-[var(--text-faint)]">
                  {formatNumber(juego.equipos, lang)}
                </span>
              </button>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {regs.map((r) => (
                  <Toggle
                    key={r.id}
                    pressed={f.regulaciones.includes(r.id)}
                    title={regName(r, lang)}
                    onClick={() => toggleReg(r)}
                  >
                    {r.corto}
                  </Toggle>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Group>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <p className="label">{title}</p>
      {children}
    </div>
  );
}

function Toggle({
  pressed,
  onClick,
  children,
  title,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
  title?: string;
}) {
  return (
    <button
      type="button"
      className="chip cursor-pointer"
      aria-pressed={pressed}
      onClick={onClick}
      title={title}
    >
      {children}
    </button>
  );
}

/** Resumen de filtros activos como chips removibles encima de los resultados. */
function ActiveFilters({
  filters: f,
  update,
  updateSet,
  options,
  torneoNombre,
  manifest,
}: {
  filters: TeamFilters;
  update: (p: Partial<TeamFilters>) => void;
  updateSet: (p: Partial<TeamFilters['set']>) => void;
  options: ReturnType<typeof buildOptions>;
  torneoNombre: Map<string, string>;
  manifest: Manifest | null;
}) {
  const { t, lang } = useI18n();
  const name = (id: string) => options.especies.find((s) => s.value === id)?.label ?? id;
  const chips: { key: string; label: ReactNode; remove: () => void }[] = [];
  const juego = juegoInfo(manifest, f.juego);
  if (juego)
    chips.push({ key: 'g', label: juegoName(juego, lang), remove: () => update({ juego: null }) });
  for (const r of f.regulaciones)
    chips.push({
      key: `r${r}`,
      label: manifest?.regulaciones.find((x) => x.id === r)?.corto ?? r.toUpperCase(),
      remove: () => update({ regulaciones: f.regulaciones.filter((x) => x !== r) }),
    });
  if (f.torneo)
    chips.push({
      key: 't',
      label: torneoNombre.get(f.torneo) ?? f.torneo,
      remove: () => update({ torneo: null }),
    });
  for (const p of f.puestos)
    chips.push({
      key: `p${p}`,
      label: t(`puesto.${p}` as 'puesto.1'),
      remove: () => update({ puestos: f.puestos.filter((x) => x !== p) }),
    });
  if (f.jugador)
    chips.push({ key: 'j', label: `“${f.jugador}”`, remove: () => update({ jugador: null }) });
  for (const p of f.pokemon)
    chips.push({
      key: `pk${p}`,
      label: (
        <>
          <Sprite especie={name(p)} size={22} animated={false} />
          {name(p)}
        </>
      ),
      remove: () => update({ pokemon: f.pokemon.filter((x) => x !== p) }),
    });
  for (const p of f.excluir)
    chips.push({
      key: `x${p}`,
      label: <s>{name(p)}</s>,
      remove: () => update({ excluir: f.excluir.filter((x) => x !== p) }),
    });
  if (f.set.especie)
    chips.push({ key: 'se', label: f.set.especie, remove: () => updateSet({ especie: null }) });
  if (f.set.objeto)
    chips.push({
      key: 'so',
      label: `@ ${f.set.objeto}`,
      remove: () => updateSet({ objeto: null }),
    });
  if (f.set.habilidad)
    chips.push({ key: 'sh', label: f.set.habilidad, remove: () => updateSet({ habilidad: null }) });
  if (f.set.teratipo)
    chips.push({
      key: 'st',
      label: (
        <>
          Tera <TypeBadge type={f.set.teratipo} small />
        </>
      ),
      remove: () => updateSet({ teratipo: null }),
    });
  for (const m of f.set.movimientos)
    chips.push({
      key: `m${m}`,
      label: `– ${m}`,
      remove: () => updateSet({ movimientos: f.set.movimientos.filter((x) => x !== m) }),
    });
  if (!chips.length) return null;
  return (
    <ul className="mb-5 flex flex-wrap gap-1.5">
      {chips.map((c) => (
        <li key={c.key} className="chip !pr-1">
          {c.label}
          <button
            type="button"
            className="grid h-5 w-5 place-items-center rounded-full hover:bg-[var(--tint)]"
            onClick={c.remove}
            aria-label={t('buscar.quitar', {
              nombre: typeof c.label === 'string' ? c.label : c.key,
            })}
          >
            <IconClose size={12} />
          </button>
        </li>
      ))}
    </ul>
  );
}
