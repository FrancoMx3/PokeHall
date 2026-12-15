import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { toId, type MetaStats } from '@pokehall/shared';
import { useData } from '../lib/data';
import { Combobox } from './Combobox';
import { useI18n } from '../i18n';

interface BuildFilterProps {
  reg: string;
  especie: string | null;
  onChange: (patch: Record<string, string>) => void;
}

/** Filtro de build con sugerencias ordenadas por uso para el Pokémon seleccionado. */
export function BuildFilter({ reg, especie, onChange }: BuildFilterProps) {
  const { lang } = useI18n();
  const es = lang === 'es';
  const [params, set] = useSearchParams();

  const meta = useData<MetaStats>(reg ? `meta/${reg}.json` : null);

  const especieId = especie ? toId(especie) : '';
  const especieData = meta?.data?.especies.find((e) => e.id === especieId);

  const opciones = useMemo(() => {
    const movs = especieData?.movimientos?.map((m) => ({
      value: m.n,
      label: m.n,
      hint: String(m.c),
    })) ?? [];
    const objs = especieData?.objetos?.map((o) => ({
      value: o.n,
      label: o.n,
      hint: String(o.c),
    })) ?? [];
    const habs = especieData?.habilidades?.map((h) => ({
      value: h.n,
      label: h.n,
      hint: String(h.c),
    })) ?? [];
    const teras = especieData?.teratipos?.map((t) => ({
      value: t.n,
      label: t.n,
      hint: String(t.c),
    })) ?? [];
    return { movs, objs, habs, teras };
  }, [especieData]);

  const currentMovs = (params.get('mov') ?? '').split(',').filter(Boolean);
  const currentObj = params.get('obj') ?? '';
  const currentHab = params.get('hab') ?? '';
  const currentTera = params.get('tera') ?? '';

  function patch(key: string, value: string | string[]) {
    const p = new URLSearchParams(params);
    const val = Array.isArray(value) ? value.join(',') : value;
    if (val) p.set(key, val);
    else p.delete(key);
    set(p);
    onChange({ [key]: val });
  }

  return (
    <section className="mt-6 panel rounded-2xl p-4 border border-[var(--border-strong)]">
      <h3 className="mb-4 text-lg font-semibold">
        {es ? 'Aplicar la build a' : 'Match build on'}
      </h3>
      <p className="mb-3 text-xs text-[var(--text-muted)]">
        {es
          ? 'Nombres exactos del set de un mismo Pokémon. Separa los movimientos con comas.'
          : 'Exact names on one Pokémon. Separate moves with commas.'}
      </p>

      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="label">{es ? 'Movimientos' : 'Moves'}</span>
          <p className="text-[10px] text-[var(--text-muted)]">
            {es ? 'Hasta 4, separados por comas' : 'Up to 4, comma-separated'}
          </p>
          <Combobox
            label={es ? 'Movimientos' : 'Moves'}
            options={opciones.movs}
            values={currentMovs}
            multiple
            max={4}
            onChange={(v) => patch('mov', v)}
          />
        </label>
        <label className="block">
          <span className="label">{es ? 'Objeto' : 'Item'}</span>
          <Combobox
            label={es ? 'Objeto' : 'Item'}
            options={opciones.objs}
            values={currentObj ? [currentObj] : []}
            multiple={false}
            onChange={(v) => patch('obj', v[0] ?? '')}
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 mt-3">
        <label className="block">
          <span className="label">{es ? 'Habilidad' : 'Ability'}</span>
          <Combobox
            label={es ? 'Habilidad' : 'Ability'}
            options={opciones.habs}
            values={currentHab ? [currentHab] : []}
            multiple={false}
            onChange={(v) => patch('hab', v[0] ?? '')}
          />
        </label>
      </div>

      <label className="block mt-3">
        <span className="label">{es ? 'Teratipo' : 'Tera Type'}</span>
        <Combobox
          label={es ? 'Teratipo' : 'Tera Type'}
          options={opciones.teras}
          values={currentTera ? [currentTera] : []}
          multiple={false}
          onChange={(v) => patch('tera', v[0] ?? '')}
        />
      </label>

      {especieData && (
        <p className="mt-3 text-xs text-[var(--text-muted)]">
          {es
            ? 'Sugerencias ordenadas por uso en la regulación ' + reg.toUpperCase() + '.'
            : 'Suggestions ordered by usage in regulation ' + reg.toUpperCase() + '.'}
        </p>
      )}
    </section>
  );
}
