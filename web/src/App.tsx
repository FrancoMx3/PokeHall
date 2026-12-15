import { MotionConfig } from 'framer-motion';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { Loading, NotFound } from './components/States';
import { I18nProvider } from './i18n';
import { HomePage } from './pages/Home';

// Las páginas secundarias se cargan bajo demanda para que la portada sea ligera.
const SearchPage = lazy(() => import('./pages/Search'));
const TeamPage = lazy(() => import('./pages/Team'));
const PlayerPage = lazy(() => import('./pages/Player'));
const PlayersPage = lazy(() => import('./pages/Players'));
const TournamentPage = lazy(() => import('./pages/Tournament'));
const TournamentsPage = lazy(() => import('./pages/Tournaments'));
const AboutPage = lazy(() => import('./pages/About'));
const MetaPage = lazy(() => import('./pages/Meta'));
const ToolsPage = lazy(() => import('./pages/Tools'));

export function App() {
  return (
    <I18nProvider>
      {/* reducedMotion="user": respeta prefers-reduced-motion en todas las animaciones. */}
      <MotionConfig reducedMotion="user">
        <BrowserRouter>
          <Layout>
            <Suspense fallback={<Loading />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/buscar" element={<SearchPage />} />
                <Route path="/equipo/:reg/:id" element={<TeamPage />} />
                <Route path="/jugador/:id" element={<PlayerPage />} />
                <Route path="/jugadores" element={<PlayersPage />} />
                <Route path="/torneo/:id" element={<TournamentPage />} />
                <Route path="/torneos" element={<TournamentsPage />} />
                <Route path="/biblioteca" element={<Navigate to="/buscar" replace />} />
                <Route path="/meta" element={<MetaPage />} />
                <Route path="/meta/:reg" element={<MetaPage />} />
                <Route path="/herramientas" element={<ToolsPage />} />
                <Route path="/acerca" element={<AboutPage />} />
                {/* El comparador se retiró: los enlaces antiguos llevan al buscador. */}
                <Route path="/comparar" element={<Navigate to="/buscar" replace />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </Layout>
        </BrowserRouter>
      </MotionConfig>
    </I18nProvider>
  );
}
