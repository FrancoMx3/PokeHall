import type { JuegoResumen, Manifest, RegResumen } from '@pokehall/shared';
import { useI18n } from '../i18n';
import { useData } from '../lib/data';

export function useManifest() {
  return useData<Manifest>('manifest.json');
}

export function regInfo(manifest: Manifest | null, id: string): RegResumen | undefined {
  return manifest?.regulaciones.find((r) => r.id === id);
}

export function juegoInfo(manifest: Manifest | null, id: string | null | undefined): JuegoResumen | undefined {
  return id ? manifest?.juegos.find((j) => j.id === id) : undefined;
}

/** Función regulación → juego para los filtros compartidos (TeamFilters.juego). */
export function juegoDeFactory(manifest: Manifest | null) {
  const map = new Map(manifest?.regulaciones.map((r) => [r.id, r.juego]));
  return (reg: string) => map.get(reg);
}

/** Etiqueta compacta de regulación ("M-D", "Reg H", "VGC 2014") con el juego en el título. */
export function RegChip({ id, long = false }: { id: string; long?: boolean }) {
  const { lang } = useI18n();
  const { data } = useManifest();
  const r = regInfo(data, id);
  const j = juegoInfo(data, r?.juego);
  const nombre = r ? (lang === 'en' ? r.nombre_en : r.nombre) : id;
  const juego = j ? (lang === 'en' ? j.nombre_en : j.nombre) : '';
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-md border border-[var(--border-strong)] px-1.5 py-0.5 text-[11px] font-semibold tracking-wide text-[var(--accent)]"
      title={juego ? `${nombre} · ${juego}` : nombre}
    >
      {long ? nombre : (r?.corto ?? id.toUpperCase())}
    </span>
  );
}
