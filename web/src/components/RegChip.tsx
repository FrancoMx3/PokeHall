import type { RegResumen } from '@pokehall/shared';
import { useData } from '../lib/data';
import type { Manifest } from '@pokehall/shared';

export function useManifest() {
  return useData<Manifest>('manifest.json');
}

export function regInfo(manifest: Manifest | null, id: string): RegResumen | undefined {
  return manifest?.regulaciones.find((r) => r.id === id);
}

export function RegChip({ id, long = false }: { id: string; long?: boolean }) {
  const { data } = useManifest();
  const r = regInfo(data, id);
  return (
    <span className="chip !px-2 !py-0 text-[11px]" title={r ? `${r.nombre} · ${r.juego}` : id}>
      <span className="pixel text-[10px] text-[var(--accent)]">{r?.formato === 'vgc' ? 'VGC' : (r?.corto ?? id).toUpperCase()}</span>
      {r?.formato === 'vgc' && <span>{long ? r.nombre : r.corto}</span>}
    </span>
  );
}
