import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import { MovieCard } from '../components/MovieCard';
import { EmptyState, ErrorState, PageLoader } from '../components/Common';
import { GridSkeleton } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useDocumentMeta } from '../lib/hooks';
import { apiGet } from '../lib/api';
import type { Movie } from '../types';

export default function MyListPage() {
  const { user, loading: authLoading } = useAuth();
  const location = useLocation();
  const [items, setItems] = useState<Movie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);

  useDocumentMeta({ title: 'My List | CINOVA', description: 'Your personal CINOVA watchlist.' });

  useEffect(() => {
    if (!user) {
      setItems([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    apiGet<{ items: Movie[] }>('/me/watchlist', controller.signal)
      .then((data) => setItems(data.items))
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [user, nonce]);

  useEffect(() => {
    const onToggle = (event: Event) => {
      const detail = (event as CustomEvent<{ movieId: number; inWatchlist: boolean }>).detail;
      if (detail && !detail.inWatchlist) setItems((current) => current.filter((movie) => movie.id !== detail.movieId));
    };
    window.addEventListener('cinova:watchlist', onToggle);
    return () => window.removeEventListener('cinova:watchlist', onToggle);
  }, []);

  if (authLoading) return <div className="pt-24"><PageLoader /></div>;

  const loginLink = `/login?next=${encodeURIComponent('/my-list')}`;

  return (
    <div className="page-enter">
      <section className="relative overflow-hidden border-b border-white/8 pb-10 pt-[108px] sm:pb-12 sm:pt-[128px]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(229,9,36,0.2),transparent_55%)]" aria-hidden="true" />
        <div className="container-cine relative flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow text-brand-soft">Your collection</p>
            <h1 className="font-display mt-3 text-[clamp(2.8rem,6.5vw,5rem)] leading-[0.9] text-white">My List</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-neutral-400 sm:text-[0.95rem]">The films you have saved for a quiet night in. Your list follows you on every device.</p>
          </div>
          {user && !loading && !error && (
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/4 px-4 py-2 text-sm font-semibold text-neutral-200">
              <Bookmark size={15} className="text-brand-soft" aria-hidden="true" /> {items.length} {items.length === 1 ? 'film saved' : 'films saved'}
            </div>
          )}
        </div>
      </section>

      <div className="container-cine pb-16 pt-8">
        {!user && (
          <EmptyState
            icon={Bookmark}
            title="Your list is waiting"
            description="Sign in to save films to your personal watchlist. Anything you add is kept in your account and ready on your next visit."
            action={<><Link to={loginLink} state={{ from: location.pathname }} className="btn btn-primary">Sign in to build your list</Link><Link to="/register?next=%2Fmy-list" className="btn btn-outline">Create an account</Link></>}
          />
        )}

        {user && loading && <GridSkeleton count={10} />}

        {user && !loading && Boolean(error) && (
          <ErrorState title="Could not load your list" message={(error as Error).message || 'Please try again.'} onRetry={() => setNonce((value) => value + 1)} />
        )}

        {user && !loading && !error && items.length === 0 && (
          <EmptyState
            icon={Bookmark}
            title="Nothing saved yet"
            description="Tap the bookmark on any film poster and it will appear here, ready for your next movie night."
            action={<Link to="/movies" className="btn btn-primary">Browse films</Link>}
          />
        )}

        {user && !loading && !error && items.length > 0 && (
          <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
            {items.map((movie) => <MovieCard key={movie.id} movie={movie} fill />)}
          </div>
        )}
      </div>
    </div>
  );
}
