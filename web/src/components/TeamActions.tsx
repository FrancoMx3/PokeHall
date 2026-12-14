import { slugify, type Equipo, type TorneoResumen } from '@pokehall/shared';
import { forwardRef, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { useI18n } from '../i18n';
import { compareStore, useCompare } from '../lib/compare';
import { formatDate } from '../lib/format';
import { IconImage, IconScale } from './Icons';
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

/** Tarjeta 1200×630 con estética de Hall de la Fama (arte original, sprites estáticos). */
const ShareCard = forwardRef<HTMLDivElement, { equipo: Equipo; torneoNombre: string }>(function ShareCard({ equipo: e, torneoNombre }, ref) {
  const { t, lang } = useI18n();
  const tone = rankTone(e.puesto);
  const puesto = e.etiqueta_puesto ?? t(`puesto.${e.puesto}` as 'puesto.1');
  return (
    <div
      ref={ref}
      style={{
        width: 1200,
        height: 630,
        position: 'relative',
        overflow: 'hidden',
        color: '#f5ead0',
        fontFamily: "'Inter Variable', Inter, sans-serif",
        background: 'radial-gradient(ellipse at 50% -10%, #1d2a52 0%, #0b1122 55%, #05070f 100%)',
      }}
    >
      {/* Haces de luz y columnas */}
      <div style={{ position: 'absolute', left: 430, top: -40, width: 340, height: 720, background: 'linear-gradient(#ffe9a84d, #ffe9a800 80%)', clipPath: 'polygon(40% 0,60% 0,100% 100%,0 100%)' }} />
      {[50, 1080].map((x) => (
        <div key={x} style={{ position: 'absolute', left: x, bottom: 0, width: 70, height: 600, background: 'linear-gradient(90deg,#0d1428,#1b2647 45%,#0d1428)', borderLeft: '1px solid #d4a62a22', borderRight: '1px solid #d4a62a22' }} />
      ))}
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 40 }}>
        <div style={{ fontFamily: "'Cinzel Variable', Cinzel, serif", letterSpacing: '0.45em', fontSize: 18, color: '#f0c75a' }}>POKEHALL · HALL DE LA FAMA</div>
        <div style={{ marginTop: 22, display: 'flex', alignItems: 'center', gap: 18 }}>
          <Medal puesto={e.puesto} etiqueta={e.etiqueta_puesto} size={64} />
          <div>
            <div style={{ fontSize: 22, color: tone.color, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.12em' }}>{puesto}</div>
            <div
              style={{
                fontFamily: "'Cinzel Variable', Cinzel, serif",
                fontWeight: 700,
                fontSize: 60,
                lineHeight: 1.05,
                background: 'linear-gradient(#fff1c2, #f0c75a 45%, #b0841a)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                maxWidth: 900,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {e.jugador_nombre}
            </div>
          </div>
        </div>
        <div style={{ marginTop: 10, fontSize: 22, color: '#d9ccaa', maxWidth: 1000, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {torneoNombre} · {formatDate(e.fecha, lang, { dateStyle: 'long' })} · {e.regulacion.toUpperCase()}
        </div>
        {/* Seis pedestales iluminados */}
        <div style={{ position: 'absolute', bottom: 0, display: 'flex', gap: 14, alignItems: 'flex-end' }}>
          {e.pokemon.map((p, i) => (
            <div key={`${p.especie}-${i}`} style={{ width: 150, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <Sprite especie={p.especie} size={120} animated={false} />
              <div style={{ fontSize: 16, fontWeight: 600, marginTop: 4, maxWidth: 150, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.especie}</div>
              <div style={{ fontSize: 13, color: '#b8ab8a', height: 18, maxWidth: 150, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.objeto ?? ''}</div>
              <div
                style={{
                  marginTop: 8,
                  width: '100%',
                  height: 70,
                  background: 'linear-gradient(#1b2647, #0b1122)',
                  borderTop: `3px solid ${tone.color}`,
                  boxShadow: `0 -12px 40px -14px ${tone.color}`,
                  borderRadius: '6px 6px 0 0',
                }}
              />
            </div>
          ))}
        </div>
      </div>
      <div style={{ position: 'absolute', right: 24, top: 20, fontSize: 14, color: '#8f8570' }}>pokehall.pages.dev</div>
    </div>
  );
});
