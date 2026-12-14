import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import './styles/index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// PWA: el service worker se actualiza solo y cachea los datos ya vistos para usarlos sin conexión.
if (import.meta.env.PROD) registerSW({ immediate: true });
