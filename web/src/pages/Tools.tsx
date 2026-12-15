import { STAT_KEYS, toId, type DexData, type StatKey } from '@pokehall/shared';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Combobox } from '../components/Combobox';
import { PageTitle, Loading, ErrorState } from '../components/States';
import { Sprite } from '../components/Sprite';
import { TypeBadge } from '../components/TypeBadge';
import { TeamBuilder } from '../components/TeamBuilder';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';
import type { MetaStats } from '@pokehall/shared';
import {
  RULES,
  abilities,
  coverage,
  damageRange,
  emptySet,
  generation,
  natures,
  speedStats,
  type Rules,
  type ToolField,
  type ToolSet,
} from '../lib/tools-engine';

/** Movimientos publicados por especie (id -> nombres), para priorizarlos en la calculadora. */
function movimientosPorEspecie(meta: MetaStats | null): Map<string, string[]> {
  const mapa = new Map<string, string[]>();
  for (const e of meta?.especies ?? []) {
    mapa.set(e.id, e.movimientos.map((m) => m.n));
  }
  return mapa;
}

const STATS_ES: Record<StatKey, string> = {
  hp: 'PS',
  atk: 'Ataque',
  def: 'Defensa',
  spa: 'At. Esp.',
  spd: 'Def. Esp.',
  spe: 'Velocidad',
};
const STATS_EN: Record<StatKey, string> = {
  hp: 'HP',
  atk: 'Attack',
  def: 'Defense',
  spa: 'Sp. Atk',
  spd: 'Sp. Def',
  spe: 'Speed',
};
const INITIAL_FIELD: ToolField = {
  weather: '',
  terrain: '',
  tailwindA: false,
  tailwindB: false,
  reflect: false,
  lightScreen: false,
  crit: false,
  helpingHand: false,
  doubles: true,
  legacy: false,
};
export default function ToolsPage() {
  const { lang } = useI18n(),
    es = lang === 'es';
  const [params, setParams] = useSearchParams();
  const tool = ['damage', 'speed', 'coverage', 'builder'].includes(params.get('vista') ?? '')
    ? params.get('vista')!
    : 'damage';
  const dex = useData<DexData>('tools-dex.json');
  const [ruleIndex, setRule] = useState(() =>
      Math.max(
        0,
        RULES.findIndex((r) => r.reg === params.get('reg')),
      ),
    ),
    rules = RULES[ruleIndex]!;
  const [field, setField] = useState(INITIAL_FIELD);
  const [a, setA] = useState(() => ({
    ...emptySet(params.get('pk') ?? 'Pikachu'),
    moves: ['Thunderbolt'],
  }));
  const [b, setB] = useState(() => emptySet('Gyarados'));
  const [team, setTeam] = useState<string[]>([]);
  const g = generation(rules);
  const meta = useData<MetaStats>(rules.reg ? 'meta/' + rules.reg + '.json' : null);
  const movimientosMap = movimientosPorEspecie(meta.data);
  const [result, setResult] = useState<ReturnType<typeof damageRange>>(null);
  const [speedResult, setSpeedResult] = useState<
    [ReturnType<typeof speedStats>, ReturnType<typeof speedStats>]
  >([null, null]);
  const [calculating, setCalculating] = useState(false);
  useEffect(() => {
    if (!dex.data || tool === 'coverage' || tool === 'builder') {
      setResult(null);
      setSpeedResult([null, null]);
      return;
    }
    let active = true;
    setCalculating(true);
    const timer = setTimeout(() => {
      const next =
        tool === 'damage'
          ? damageRange({ attacker: a, defender: b, move: a.moves[0] ?? '', rules, field, dex: dex.data! })
          : null;
      const speeds: typeof speedResult =
        tool === 'speed'
          ? [
              speedStats(a, rules, dex.data!, field.weather, field.terrain, field.tailwindA),
              speedStats(b, rules, dex.data!, field.weather, field.terrain, field.tailwindB),
            ]
          : [null, null];
      if (active) {
        setResult(next);
        setSpeedResult(speeds);
        setCalculating(false);
      }
    }, 30);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [a, b, rules, field, tool, dex.data]);
  const [speedA, speedB] = speedResult;
  if (dex.loading) return <Loading />;
  if (dex.error) return <ErrorState error={dex.error} />;
  if (!dex.data) return null;
  const options = [...g.species]
    .filter((s) => dex.data!.species[s.id]?.bs)
    .map((s) => ({
      value: s.id,
      label: s.name,
      icon: <Sprite especie={s.name} size={28} animated={false} />,
    }));
  function changeRules(index: number) {
    setRule(index);
    const next = RULES[index]!,
      gen = generation(next);
    const reset = (s: ToolSet) => {
      const r = emptySet([...gen.species].some((x) => x.id === toId(s.species)) ? s.species : '');
      const mv = movimientosMap.get(toId(r.species))?.[0];
      return mv ? { ...r, moves: [mv] } : r;
    };
    setA(reset);
    setB(reset);
    setTeam([]);
    setField(INITIAL_FIELD);
    const p = new URLSearchParams(params);
    p.set('reg', next.reg);
    p.delete('pk');
    setParams(p, { replace: true });
  }
  return (
    <div>
      <PageTitle
        title={es ? 'Herramientas' : 'Tools'}
        subtitle={
          es
            ? 'Cálculos transparentes para cada generación y forma competitiva.'
            : 'Transparent calculations for every generation and competitive form.'
        }
      />
      <nav className="explore-tabs" aria-label={es ? 'Herramienta' : 'Tool'}>
        {[
          ['damage', es ? 'Calculadora de daño' : 'Damage calculator'],
          ['speed', es ? 'Comparador de velocidad' : 'Speed comparison'],
          ['coverage', es ? 'Coberturas del equipo' : 'Team coverage'],
          ['builder', es ? 'Constructor' : 'Team builder'],
        ].map(([id, label]) => (
          <button
            key={id}
            aria-pressed={tool === id}
            onClick={() => {
              const p = new URLSearchParams(params);
              if (id === 'damage') p.delete('vista');
              else p.set('vista', id!);
              setParams(p);
            }}
          >
            {label}
          </button>
        ))}
      </nav>
      <section className="panel mb-5 rounded-2xl p-4">
        <label className="label">
          {es ? 'Juego y reglas' : 'Game and rules'}
          <select
            className="input mt-1"
            value={ruleIndex}
            onChange={(e) => changeRules(Number(e.target.value))}
          >
            {RULES.map((r, i) => (
              <option key={r.reg} value={i}>
                {r.game === 'champions'
                  ? 'Pokémon Champions · ' + r.reg.toUpperCase()
                  : r.game === 'sv'
                    ? es
                      ? 'Escarlata / Púrpura'
                      : 'Scarlet / Violet'
                    : r.game.toUpperCase() + ' · Gen ' + r.gen}
              </option>
            ))}
          </select>
        </label>
        {rules.game === 'champions' && (
          <p className="mt-3 text-sm" role="note">
            {es
              ? 'Estimación con el motor de Champions a nivel 50. No se han verificado todas las diferencias de '
              : 'Estimate using the Champions engine at level 50. Some rules remain unverified for '}
            {rules.reg.toUpperCase()}.
          </p>
        )}
        {rules.game === 'champions' && tool === 'damage' && (
          <label className="mt-2 flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={field.legacy}
              onChange={(e) => setField((f) => ({ ...f, legacy: e.target.checked }))}
            />
            <span>
              {es
                ? 'Estimar con reglas de novena generación cuando falten reglas específicas. El resultado se marcará como aproximado.'
                : 'Estimate with Gen 9 rules when specific rules are missing. Results will be marked as approximate.'}
            </span>
          </label>
        )}
      </section>
      {tool === 'builder' ? (
        <TeamBuilder key={rules.reg} rules={rules} dex={dex.data} />
      ) : tool === 'coverage' ? (
        <Coverage
          key={rules.reg}
          dex={dex.data}
          team={team}
          setTeam={setTeam}
          options={options}
          rules={rules}
        />
      ) : (
        <>
          <div className="grid gap-5 xl:grid-cols-2">
            <SetEditor
              title={es ? 'Atacante' : 'Attacker'}
              value={a}
              onChange={setA}
              rules={rules}
              options={options}
              dex={dex.data}
              movimientosEspecie={movimientosMap.get(toId(a.species)) ?? []}
            />
            <SetEditor
              title={tool === 'speed' ? (es ? 'Rival' : 'Opponent') : es ? 'Defensor' : 'Defender'}
              value={b}
              onChange={setB}
              rules={rules}
              options={options}
              dex={dex.data}
              movimientosEspecie={movimientosMap.get(toId(b.species)) ?? []}
            />
          </div>
          <FieldEditor field={field} setField={setField} speed={tool === 'speed'} gen={rules.gen} />
          {tool === 'damage' ? (
            <section
              className="panel mt-5 rounded-2xl p-5"
              aria-live="polite"
              aria-busy={calculating}
            >
              {calculating ? (
                <p className="mt-4" role="status">
                  {es
                    ? 'Calculando con las reglas seleccionadas…'
                    : 'Calculating with selected rules…'}
                </p>
              ) : result ? (
                <div className="mt-4 text-center">
                  <strong className="text-3xl text-[var(--accent)]">
                    {result.min}–{result.max}
                  </strong>
                  <p>
                    {es ? 'de' : 'of'} {result.hp} {es ? 'PS' : 'HP'} ·{' '}
                    {((100 * result.min) / result.hp).toFixed(1)}–
                    {((100 * result.max) / result.hp).toFixed(1)}%
                  </p>
                  {result.approximate && (
                    <p role="alert" className="mt-2 font-semibold text-[var(--accent)]">
                      {es
                        ? result.approximate
                        : result.approximate.replace('estimación', 'estimate')}
                    </p>
                  )}
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    {es
                      ? 'Daño directo según Smogon Calc. Se presupone que el ataque impacta.'
                      : 'Direct damage from Smogon Calc. Assumes the move hits.'}
                  </p>
                </div>
              ) : (
                <p role="alert" className="mt-4 text-sm">
                  {es
                    ? 'No disponible para esta combinación. Revisa reparto, movimiento, objeto y habilidad. Los golpes múltiples y ataques de estado no se calculan.'
                    : 'Unavailable for this combination. Check spread, move, item and ability. Multi-hit and status moves are not calculated.'}
                </p>
              )}
            </section>
          ) : (
            <>
              {/* Resultado de velocidad primero, prominentemente */}
              <section
                className="panel mt-5 rounded-2xl p-6 text-center"
                aria-live="polite"
                aria-busy={calculating}
              >
                <div className="grid grid-cols-2 gap-6 items-end">
                  {[speedA, speedB].map((s, i) => (
                    <div key={i} className="flex flex-col items-center gap-2">
                      <strong className="text-4xl text-[var(--accent)] font-bold">
                        {s?.effective ?? '—'}
                      </strong>
                      <p className="font-semibold">{i ? b.species : a.species}</p>
                      {s && (
                        <small className="text-[var(--text-muted)]">
                          {es ? 'Estadística base' : 'Base stat'}: {s.base}
                        </small>
                      )}
                    </div>
                  ))}
                </div>
                {speedA && speedB && (
                  <p className="mt-5 font-semibold text-[var(--text-strong)]">
                    {speedA.effective === speedB.effective
                      ? es
                        ? 'Empate de velocidad'
                        : 'Speed tie'
                      : speedA.effective > speedB.effective
                        ? es
                          ? a.species + ' es más rápido'
                          : a.species + ' is faster'
                        : es
                          ? b.species + ' es más rápido'
                          : b.species + ' is faster'}
                  </p>
                )}
                <p className="mt-3 text-xs text-[var(--text-muted)] max-w-md mx-auto">
                  {es
                    ? 'Incluye naturaleza, etapas, objeto, habilidad, estado, clima, terreno y Viento Afín. No incluye Espacio Raro.'
                    : 'Includes nature, stages, item, ability, status, weather, terrain and Tailwind. Trick Room not included.'}
                </p>
              </section>

              {/* Configuración de entrada debajo del resultado */}
              <div className="mt-8 grid gap-5 xl:grid-cols-2">
                <SetEditor
                  title={es ? 'Pokémon A' : 'Pokémon A'}
                  value={a}
                  onChange={setA}
                  rules={rules}
                  options={options}
                  dex={dex.data}
                  movimientosEspecie={movimientosMap.get(toId(a.species)) ?? []}
                />
                <SetEditor
                  title={es ? 'Pokémon B' : 'Pokémon B'}
                  value={b}
                  onChange={setB}
                  rules={rules}
                  options={options}
                  dex={dex.data}
                  movimientosEspecie={movimientosMap.get(toId(b.species)) ?? []}
                />
              </div>
              <FieldEditor field={field} setField={setField} speed={true} gen={rules.gen} />
            </>
          )}
        </>
      )}
    </div>
  );
}

function SetEditor({
  title,
  value,
  onChange,
  rules,
  options,
  dex,
  movimientosEspecie,
}: {
  title: string;
  value: ToolSet;
  onChange: (v: ToolSet) => void;
  rules: Rules;
  options: { value: string; label: string }[];
  dex: DexData;
  movimientosEspecie?: string[];
}) {
  const { lang } = useI18n(),
    es = lang === 'es',
    g = generation(rules);
  const choices = abilities(value.species, dex, rules);
  const LABEL = es ? STATS_ES : STATS_EN;
  const champion = rules.game === 'champions',
    max = champion ? 32 : 252,
    total = STAT_KEYS.reduce((n, k) => n + (value.evs[k] ?? 0), 0);
  return (
    <section className="panel rounded-2xl p-4 sm:p-5">
      <h2 className="ink mb-3 text-xl">{title}</h2>
      <Combobox
        label={es ? 'Pokémon y forma' : 'Pokémon and form'}
        options={options}
        values={value.species ? [toId(value.species)] : []}
        multiple={false}
        onChange={(v) => {
    const entrada = dex.species[v[0]!];
    const especie = entrada ? entrada.n : '';
    const mv = emptySet(especie);
    if (movimientosEspecie?.length) mv.moves = [movimientosEspecie[0]!];
    onChange(mv);
  }}
      />
      {value.species && (
        <div className="mt-3 flex justify-center">
          <Sprite especie={value.species} size={92} />
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <label>
          {es ? 'Nivel' : 'Level'}
          <input
            className="input"
            type="number"
            disabled={champion}
            min={1}
            max={100}
            value={value.level}
            onChange={(e) => onChange({ ...value, level: Number(e.target.value) })}
          />
        </label>
        <label>
          {es ? 'Naturaleza' : 'Nature'}
          <select
            className="input"
            value={value.nature}
            onChange={(e) => onChange({ ...value, nature: e.target.value })}
          >
            {natures.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          {es ? 'Habilidad' : 'Ability'}
          <select
            className="input"
            value={value.ability}
            onChange={(e) => onChange({ ...value, ability: e.target.value })}
          >
            <option value="">
              {es ? 'Automática' : 'Automatic'} · {choices[0]}
            </option>
            {choices.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </label>
        <label>
          {es ? 'Objeto' : 'Item'}
          <select
            className="input"
            value={value.item}
            onChange={(e) => onChange({ ...value, item: e.target.value })}
          >
            <option value="">{es ? 'Ninguno' : 'None'}</option>
            {[...g.items].map((i) => (
              <option key={i.name}>{i.name}</option>
            ))}
          </select>
        </label>
      </div>
      {champion && value.species && !choices.length && (
        <p role="alert" className="mt-2 text-sm">
          {es
            ? 'El motor aún no reconoce la habilidad de esta forma: '
            : 'This form’s ability is not yet supported: '}
          {dex.species[toId(value.species)]?.a?.join(' / ')}
        </p>
      )}
      <h3 className="label mt-4">
        {champion ? (es ? 'Puntos de Champions' : 'Champions points') : 'EVs'} · {total}/
        {champion ? 66 : 510}
      </h3>
      {total > (champion ? 66 : 510) && (
        <p role="alert" className="text-xs text-[var(--accent)]">
          {es ? 'Reparto no válido' : 'Invalid spread'}
        </p>
      )}
      <div className="grid grid-cols-2 gap-x-3">
        {STAT_KEYS.map((k) => (
          <div key={k}>
            <label className="flex justify-between text-xs">
              <span>{LABEL[k]}</span>
              <span>
                {champion ? '' : 'IV '}{' '}
                {!champion && (
                  <input
                    aria-label={`IV ${LABEL[k]}`}
                    className="w-10 bg-transparent text-right"
                    type="number"
                    min={0}
                    max={31}
                    value={value.ivs[k] ?? 31}
                    onChange={(e) =>
                      onChange({ ...value, ivs: { ...value.ivs, [k]: Number(e.target.value) } })
                    }
                  />
                )}
              </span>
            </label>
            <input
              aria-label={`${LABEL[k]} ${champion ? 'puntos' : 'EV'}`}
              className="input"
              type="number"
              min={0}
              max={max}
              value={value.evs[k] ?? 0}
              onChange={(e) =>
                onChange({ ...value, evs: { ...value.evs, [k]: Number(e.target.value) } })
              }
            />
            {k !== 'hp' && (
              <label className="text-xs">
                {es ? 'Etapa' : 'Stage'}
                <select
                  className="input"
                  value={value.boosts[k]}
                  onChange={(e) =>
                    onChange({ ...value, boosts: { ...value.boosts, [k]: Number(e.target.value) } })
                  }
                >
                  {[-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n > 0 ? '+' + n : n}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        ))}
      </div>
      <label className="mt-3 block">
        {es ? 'Estado' : 'Status'}
        <select
          className="input"
          value={value.status}
          onChange={(e) => onChange({ ...value, status: e.target.value as ToolSet['status'] })}
        >
          <option value="">{es ? 'Ninguno' : 'None'}</option>
          <option value="par">{es ? 'Parálisis' : 'Paralysis'}</option>
          <option value="brn">{es ? 'Quemadura' : 'Burn'}</option>
          <option value="psn">{es ? 'Envenenamiento' : 'Poison'}</option>
          <option value="slp">{es ? 'Sueño' : 'Sleep'}</option>
          <option value="frz">{es ? 'Congelación' : 'Freeze'}</option>
        </select>
      </label>
      <label className="mt-2 block">
        <input
          type="checkbox"
          checked={!!value.abilityOn}
          onChange={(e) => onChange({ ...value, abilityOn: e.target.checked })}
        />{' '}
        {es ? 'Habilidad condicional activa' : 'Conditional ability active'}
      </label>
      {rules.gen === 9 && rules.game !== 'champions' && (
        <label className="mt-2 block">
          Tera
          <select
            className="input"
            value={value.teraType ?? ''}
            onChange={(e) => onChange({ ...value, teraType: e.target.value || undefined })}
          >
            <option value="">{es ? 'Sin teracristalizar' : 'Not Terastallized'}</option>
            {[...g.types]
              .filter((t) => !['???', 'Stellar'].includes(t.name))
              .map((t) => (
                <option key={t.name}>{t.name}</option>
              ))}
          </select>
        </label>
      )}
    </section>
  );
}

function FieldEditor({
  field,
  setField,
  speed,
  gen,
}: {
  field: ToolField;
  setField: (f: ToolField) => void;
  speed: boolean;
  gen: number;
}) {
  const { lang } = useI18n(),
    es = lang === 'es';
  return (
    <section className="panel mt-5 rounded-2xl p-4">
      <h2 className="label">{es ? 'Campo de combate' : 'Battle field'}</h2>
      <div className="grid grid-cols-2 gap-3">
        <label>
          {es ? 'Clima' : 'Weather'}
          <select
            className="input"
            value={field.weather}
            onChange={(e) => setField({ ...field, weather: e.target.value })}
          >
            <option value="">{es ? 'Ninguno' : 'None'}</option>
            <option value="sunnyday">{es ? 'Sol' : 'Sun'}</option>
            <option value="raindance">{es ? 'Lluvia' : 'Rain'}</option>
            <option value="sandstorm">{es ? 'Arena' : 'Sand'}</option>
            {gen >= 9 ? (
              <option value="snowscape">{es ? 'Nieve' : 'Snow'}</option>
            ) : (
              <option value="hail">{es ? 'Granizo' : 'Hail'}</option>
            )}
          </select>
        </label>
        {gen >= 6 && (
          <label>
            {es ? 'Terreno' : 'Terrain'}
            <select
              className="input"
              value={field.terrain}
              onChange={(e) => setField({ ...field, terrain: e.target.value })}
            >
              <option value="">{es ? 'Ninguno' : 'None'}</option>
              <option value="electricterrain">{es ? 'Eléctrico' : 'Electric'}</option>
              <option value="grassyterrain">{es ? 'Hierba' : 'Grass'}</option>
              <option value="mistyterrain">{es ? 'Neblina' : 'Misty'}</option>
              {gen >= 7 && <option value="psychicterrain">{es ? 'Psíquico' : 'Psychic'}</option>}
            </select>
          </label>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-sm">
        <label>
          <input
            type="checkbox"
            checked={speed ? field.tailwindA : field.doubles}
            onChange={(e) =>
              setField(
                speed
                  ? { ...field, tailwindA: e.target.checked }
                  : { ...field, doubles: e.target.checked },
              )
            }
          />{' '}
          {speed ? (es ? 'Viento Afín A' : 'Tailwind A') : es ? 'Dobles' : 'Doubles'}
        </label>
        {speed ? (
          <label>
            <input
              type="checkbox"
              checked={field.tailwindB}
              onChange={(e) => setField({ ...field, tailwindB: e.target.checked })}
            />{' '}
            {es ? 'Viento Afín B' : 'Tailwind B'}
          </label>
        ) : (
          <>
            <label>
              <input
                type="checkbox"
                checked={field.crit}
                onChange={(e) => setField({ ...field, crit: e.target.checked })}
              />{' '}
              {es ? 'Crítico' : 'Critical hit'}
            </label>
            <label>
              <input
                type="checkbox"
                checked={field.helpingHand}
                onChange={(e) => setField({ ...field, helpingHand: e.target.checked })}
              />{' '}
              {es ? 'Refuerzo' : 'Helping Hand'}
            </label>
            <label>
              <input
                type="checkbox"
                checked={field.reflect}
                onChange={(e) => setField({ ...field, reflect: e.target.checked })}
              />{' '}
              {es ? 'Reflejo' : 'Reflect'}
            </label>
            <label>
              <input
                type="checkbox"
                checked={field.lightScreen}
                onChange={(e) => setField({ ...field, lightScreen: e.target.checked })}
              />{' '}
              {es ? 'Pantalla Luz' : 'Light Screen'}
            </label>
          </>
        )}
      </div>
    </section>
  );
}

function Coverage({
  dex,
  team,
  setTeam,
  options,
  rules,
}: {
  dex: DexData;
  team: string[];
  setTeam: (t: string[]) => void;
  options: { value: string; label: string }[];
  rules: Rules;
}) {
  const { lang } = useI18n(),
    es = lang === 'es';
  const [attacks, setAttacks] = useState<Record<string, string[]>>({});
  const [modoCobertura, setModoCobertura] = useState<'defensiva' | 'ofensiva'>('defensiva');
  const rows = coverage(team, dex, rules.gen, attacks);
  const g = generation(rules);
  const moveOptions = [...g.moves]
    .filter((m) => m.category && m.category !== 'Status')
    .map((m) => ({ value: m.id, label: m.name }));
  return (
    <div>
      <Combobox
        label={es ? 'Equipo (hasta 6)' : 'Team (up to 6)'}
        values={team}
        options={options}
        onChange={(v) => setTeam(v.slice(0, 6))}
      />
      <div className="my-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {team.map((id) => (
          <div className="panel rounded-xl p-3" key={id}>
            <div className="flex items-center gap-2">
              <Sprite especie={dex.species[id]?.n ?? id} size={52} />
              <strong>{dex.species[id]?.n ?? id}</strong>
            </div>
            <Combobox
              label={es ? 'Movimientos de ataque' : 'Attacking moves'}
              values={attacks[id] ?? []}
              options={moveOptions}
              onChange={(v) => setAttacks({ ...attacks, [id]: v.slice(0, 4) })}
            />
          </div>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setModoCobertura('defensiva')}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${modoCobertura === 'defensiva' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--hover)]'}`}
        >
          {es ? 'Cobertura defensiva' : 'Defensive coverage'}
        </button>
        <button
          type="button"
          onClick={() => setModoCobertura('ofensiva')}
          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${modoCobertura === 'ofensiva' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface)] text-[var(--text-muted)] hover:bg-[var(--hover)]'}`}
        >
          {es ? 'Cobertura ofensiva' : 'Offensive coverage'}
        </button>
      </div>
      <div className="panel overflow-x-auto rounded-2xl p-4">
        <table className="w-full min-w-[500px] text-center text-sm">
          <thead>
            <tr>
              <th>{es ? 'Tipo atacante' : 'Attacking type'}</th>
              <th
                className={modoCobertura === 'defensiva' ? 'bg-[var(--accent)]/10' : ''}
              >{es ? 'Débiles' : 'Weak'}</th>
              <th
                className={modoCobertura === 'defensiva' ? 'bg-[var(--accent)]/10' : ''}
                >{es ? 'Resisten' : 'Resist'}</th>
              <th
                className={modoCobertura === 'defensiva' ? 'bg-[var(--accent)]/10' : ''}
                >{es ? 'Inmunes' : 'Immune'}</th>
              <th
                className={modoCobertura === 'ofensiva' ? 'bg-[var(--accent)]/10' : ''}
              >{es ? 'Cobertura ofensiva' : 'Offensive coverage'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.type} className="border-t border-[var(--border)]">
                <td className="py-2 text-left">
                  <TypeBadge type={r.type} small />
                </td>
                <td>{r.weak}</td>
                <td>{r.resist}</td>
                <td>{r.immune}</td>
                <td
                  title={r.cubiertoPor.map((id) => dex.species[id]?.n ?? id).join(', ')}
                >
                  {r.cubiertoPor.length}/{team.length}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-[var(--text-muted)]">
          {es
            ? 'Defensa por tipos, sin objetos ni habilidades. En ataque se cuenta una vez a cada integrante con un movimiento de tipo supereficaz frente a ese monotipo.'
            : 'Type-only defense, without items or abilities. Offense counts each member with a super-effective move type against that single type once.'}
        </p>
      </div>
    </div>
  );
}
