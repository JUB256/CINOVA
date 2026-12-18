import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { PageLoader } from './components/Common';
import { ProtectedRoute } from './components/ProtectedRoute';

const HomePage = lazy(() => import('./pages/HomePage'));
const MoviesPage = lazy(() => import('./pages/MoviesPage'));
const MovieDetailsPage = lazy(() => import('./pages/MovieDetailsPage'));
const WatchPage = lazy(() => import('./pages/WatchPage'));
const GenresPage = lazy(() => import('./pages/GenresPage'));
const TvShowsPage = lazy(() => import('./pages/TvShowsPage'));
const MyListPage = lazy(() => import('./pages/MyListPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const AdminPage = lazy(() => import('./pages/AdminPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior });
  }, [pathname]);
  return null;
}

function Shell() {
  const location = useLocation();
  const isWatch = location.pathname.startsWith('/watch/');
  const isAuth = location.pathname === '/login' || location.pathname === '/register';
  return (
    <div className="flex min-h-screen flex-col bg-ink">
      <a href="#main-content" className="sr-only z-[200] rounded-lg bg-brand px-4 py-3 font-bold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to main content
      </a>
      <ScrollToTop />
      {!isWatch && !isAuth && <Navbar />}
      <main id="main-content" className="flex-1">
        <Suspense fallback={<div className="pt-24"><PageLoader /></div>}>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/movies" element={<MoviesPage />} />
            <Route path="/search" element={<MoviesPage searchMode />} />
            <Route path="/movie/:slug" element={<MovieDetailsPage />} />
            <Route path="/watch/:slug" element={<WatchPage />} />
            <Route path="/genres" element={<GenresPage />} />
            <Route path="/tv" element={<TvShowsPage />} />
            <Route path="/my-list" element={<MyListPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
            <Route path="/admin" element={<ProtectedRoute adminOnly><AdminPage /></ProtectedRoute>} />
            <Route path="/home" element={<Navigate to="/" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </main>
      {!isWatch && !isAuth && <Footer />}
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Shell />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
