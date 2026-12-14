import { slugify, type Equipo, type TorneoResumen } from '@pokehall/shared';
import { forwardRef, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { compareStore, useCompare } from '../lib/compare';
import { formatDate } from '../lib/format';
import { IconImage, IconScale } from './Icons';
import { LogoMark } from './Logo';
import { Medal, rankTone } from './Medal';
import { Sprite } from './Sprite';

/** Acciones secundarias de un equipo: comparador y exportar una imagen para compartir. */
export function TeamActions({ equipo, torneo }: { equipo: Equipo; torneo?: TorneoResumen }) {
  const { t } = useI18n();
  const list = useCompare();
  const ref = `${equipo.regulacion}/${equipo.id}`;
  const inList = list.includes(ref);
  const [exporting, setExporting] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  async function exportImage() {
    setExporting(true);
    try {
      // Espera a que la tarjeta oculta se pinte y carguen sus sprites estáticos.
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 50)));
      const node = cardRef.current;
      if (!node) return;
      // Los sprites usan loading="lazy" y fuera de pantalla nunca cargarían: se fuerzan.
      const imgs = [...node.querySelectorAll('img')];
      imgs.forEach((img) => (img.loading = 'eager'));
      await Promise.race([
        Promise.all(imgs.map((img) => (img.complete ? null : new Promise((r) => ((img.onload = r), (img.onerror = r)))))),
        new Promise((r) => setTimeout(r, 4000)),
      ]);
      await document.fonts.ready;
      const { toPng } = await import('html-to-image');
      const url = await toPng(node, { pixelRatio: 1, width: 1200, height: 630, cacheBust: false });
      const a = document.createElement('a');
      a.href = url;
      a.download = `pokehall-${slugify(equipo.jugador_nombre)}-${equipo.torneo_id}.png`;
      a.click();
    } catch (err) {
      console.error('No se pudo generar la imagen', err);
    } finally {
      setExporting(false);
    }
  }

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
      <button type="button" className="btn btn-ghost" onClick={exportImage} disabled={exporting} aria-busy={exporting}>
        <IconImage size={16} /> {exporting ? t('equipo.generando') : t('equipo.compartir')}
      </button>
      {exporting &&
        createPortal(
          <div aria-hidden style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }}>
            <ShareCard ref={cardRef} equipo={equipo} torneoNombre={torneo?.nombre ?? equipo.torneo_id} />
          </div>,
          document.body,
        )}
    </>
  );
}

/** Tarjeta 1200×630 con la estética del Hall: carbón cálido, banda vino y tipografía serif (sprites estáticos). */
const ShareCard = forwardRef<HTMLDivElement, { equipo: Equipo; torneoNombre: string }>(function ShareCard({ equipo: e, torneoNombre }, ref) {
  const { t, lang } = useI18n();
  const tone = rankTone(e.puesto);
  const puesto = e.etiqueta_puesto ?? t(`puesto.${e.puesto}` as 'puesto.1');
  const serif = "'Cormorant Garamond Variable', 'Cormorant Garamond', Georgia, serif";
  const ellipsis = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;
  return (
    <div
      ref={ref}
      style={{
        width: 1200,
        height: 630,
        position: 'relative',
        overflow: 'hidden',
        color: '#ece3d5',
        fontFamily: "'Instrument Sans Variable', 'Instrument Sans', sans-serif",
        background: 'radial-gradient(ellipse 70% 60% at 50% -15%, #4b1222 0%, #1a1214 55%, #110c0e 100%)',
      }}
    >
      <div style={{ position: 'absolute', insetInline: 0, top: 0, height: 8, background: '#82213a' }} />
      <div style={{ position: 'absolute', inset: 18, border: '1px solid rgb(236 222 200 / 0.14)', borderRadius: 18 }} />
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 46 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <LogoMark size={34} />
          <span style={{ fontFamily: serif, fontSize: 30, fontWeight: 600 }}>
            Poke<span style={{ fontStyle: 'italic', fontWeight: 500, color: '#d4808f' }}>Hall</span>
          </span>
        </div>
        <div style={{ marginTop: 26, display: 'flex', alignItems: 'center', gap: 20 }}>
          <Medal puesto={e.puesto} etiqueta={e.etiqueta_puesto} size={66} />
          <div>
            <div style={{ fontSize: 17, color: tone.color, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.2em' }}>{puesto}</div>
            <div style={{ fontFamily: serif, fontWeight: 600, fontSize: 68, lineHeight: 1, color: '#f6eee2', maxWidth: 880, ...ellipsis }}>{e.jugador_nombre}</div>
          </div>
        </div>
        <div style={{ marginTop: 14, fontSize: 21, color: '#b2a597', maxWidth: 1000, ...ellipsis }}>
          {torneoNombre} · {formatDate(e.fecha, lang, { dateStyle: 'long' })}
        </div>
        {/* Seis plintos de piedra */}
        <div style={{ position: 'absolute', bottom: 0, display: 'flex', gap: 14, alignItems: 'flex-end' }}>
          {e.pokemon.map((p, i) => (
            <div key={`${p.especie}-${i}`} style={{ width: 150, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Sprite especie={p.especie} size={120} animated={false} />
              <div style={{ fontSize: 16, fontWeight: 600, marginTop: 4, maxWidth: 150, ...ellipsis }}>{p.especie}</div>
              <div style={{ fontSize: 13, color: '#85776c', height: 18, maxWidth: 150, ...ellipsis }}>{p.objeto ?? ''}</div>
              <div
                style={{
                  marginTop: 8,
                  width: '100%',
                  height: 64,
                  background: 'linear-gradient(#241a1c, #140e10)',
                  borderTop: `3px solid ${tone.color}`,
                  borderRadius: '4px 4px 0 0',
                }}
              />
            </div>
          ))}
        </div>
      </div>
      <div style={{ position: 'absolute', right: 40, top: 40, fontSize: 14, color: '#85776c' }}>pokehall.pages.dev</div>
    </div>
  );
});
