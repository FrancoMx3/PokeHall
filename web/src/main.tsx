import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill';
import flagsFont from 'country-flag-emoji-polyfill/dist/TwemojiCountryFlags.woff2?url';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import './styles/index.css';

// Windows no trae emojis de bandera: si el navegador no los pinta, se carga una fuente de banderas
// (78 KB, autoalojada; solo cubre los indicadores regionales gracias a unicode-range).
polyfillCountryFlagEmojis('Twemoji Country Flags', flagsFont);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// PWA: el service worker se actualiza solo y cachea los datos ya vistos para usarlos sin conexión.
if (import.meta.env.PROD) registerSW({ immediate: true });
