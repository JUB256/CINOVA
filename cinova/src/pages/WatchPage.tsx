import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Bookmark, Check, ChevronRight, Info, Play, ShieldCheck } from 'lucide-react';
import { VideoPlayer } from '../components/VideoPlayer';
import { MovieCarousel } from '../components/MovieCarousel';
import { ErrorState, EmptyState, RatingBadge } from '../components/Common';
import { PageLoader } from '../components/Common';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, apiGet, apiPost } from '../lib/api';
import { useDocumentMeta } from '../lib/hooks';
import { formatRating, formatRuntime, formatTime, getYear } from '../lib/utils';
import type { MovieDetail } from '../types';

export default function WatchPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);
  const [listBusy, setListBusy] = useState(false);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setFinished(false);
    apiGet<{ movie: MovieDetail }>(`/movies/${encodeURIComponent(slug)}`, controller.signal)
      .then((data) => setMovie(data.movie))
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [slug, nonce, user?.id]);

  useDocumentMeta({
    title: movie ? `Watching ${movie.title} | CINOVA` : 'Watch | CINOVA',
    description: movie?.overview || 'Stream films on CINOVA.',
  });

  const handleProgress = useCallback((seconds: number, duration: number, completed: boolean) => {
    if (!user || !movie) return;
    apiPost('/me/progress', {
      movieId: movie.id,
      progressSeconds: Math.max(0, seconds),
      durationSeconds: Math.max(0, duration),
      completed,
    }).catch(() => undefined);
  }, [user, movie]);

  const toggleList = async () => {
    if (!movie) return;
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/watch/${movie.slug}`)}`);
      return;
    }
    setListBusy(true);
    try {
      const result = await apiPost<{ inWatchlist: boolean }>('/me/watchlist/toggle', { movieId: movie.id });
      setMovie((current) => (current ? { ...current, inWatchlist: result.inWatchlist } : current));
      toast.success(result.inWatchlist ? 'Added to My List' : 'Removed from My List', movie.title);
    } catch (err) {
      toast.error('Could not update your list', (err as Error).message);
    } finally {
      setListBusy(false);
    }
  };

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center bg-ink"><PageLoader label="Preparing the screening room…" /></div>;
  }

  if (error || !movie) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-ink px-4 py-16">
        {isNotFound ? (
          <EmptyState
            icon={Info}
            title="Film not found"
            description="This film is not in the CINOVA catalogue."
            action={<Link to="/movies" className="btn btn-primary">Browse movies</Link>}
          />
        ) : (
          <ErrorState message={(error as Error)?.message || 'Could not load this film.'} onRetry={() => setNonce((value) => value + 1)} className="w-full max-w-xl" />
        )}
      </div>
    );
  }

  const progress = movie.progress;
  const resumeAt = progress && !progress.completed && progress.seconds > 5 && (!progress.duration || progress.seconds < progress.duration - 15) ? progress.seconds : 0;

  return (
    <div className="min-h-screen bg-[#050505]">
      <header className="sticky top-0 z-40 border-b border-white/8 bg-[#080808]/92 backdrop-blur-xl">
        <div className="container-cine flex h-16 items-center justify-between gap-3">
          <Link to={`/movie/${movie.slug}`} className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-neutral-300 transition hover:text-white">
            <ArrowLeft size={18} aria-hidden="true" /> <span className="hidden sm:inline">Back to film</span><span className="sm:hidden">Back</span>
          </Link>
          <Link to="/" className="absolute left-1/2 -translate-x-1/2" aria-label="CINOVA home">
            <img src="/logo-mark.png" alt="CINOVA" className="h-9 w-9 object-contain sm:h-10 sm:w-10" />
          </Link>
          <div className="flex items-center gap-2">
            {!user && (
              <Link to={`/login?next=${encodeURIComponent(`/watch/${movie.slug}`)}`} className="btn btn-outline btn-sm hidden sm:inline-flex">Sign in to save progress</Link>
            )}
            <button
              type="button"
              onClick={toggleList}
              disabled={listBusy}
              aria-pressed={Boolean(movie.inWatchlist)}
              className={`btn btn-sm ${movie.inWatchlist ? '!border-brand/50 !bg-brand/12 !text-white' : 'btn-ghost'}`}
            >
              {movie.inWatchlist ? <Check size={15} aria-hidden="true" /> : <Bookmark size={15} aria-hidden="true" />}
              <span className="hidden sm:inline">{movie.inWatchlist ? 'In My List' : 'Add to List'}</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1440px] px-0 pb-10 pt-0 sm:px-5 sm:pt-5 lg:px-8">
        <div className="overflow-hidden border-y border-white/8 bg-black shadow-[0_30px_90px_-30px_rgba(0,0,0,0.95)] sm:rounded-2xl sm:border">
          {movie.videoUrl ? (
            <VideoPlayer
              key={movie.id}
              src={movie.videoUrl}
              type={movie.videoType}
              poster={movie.backdropUrl || movie.posterUrl}
              title={movie.title}
              subtitles={movie.subtitles}
              initialTime={resumeAt}
              onProgress={handleProgress}
              onEnded={() => setFinished(true)}
            />
          ) : (
            <div className="flex aspect-video w-full flex-col items-center justify-center bg-[#0b0b0b] p-6 text-center">
              <Info size={30} className="mb-3 text-amber-300" aria-hidden="true" />
              <h1 className="text-xl font-extrabold text-white">This film is not ready to stream yet</h1>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-neutral-400">
                CINOVA only plays authorised sources. An administrator can attach a licensed video URL from the dashboard.
              </p>
              <Link to={`/movie/${movie.slug}`} className="btn btn-primary mt-5">Back to film details</Link>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-col gap-5 px-4 sm:mt-7 sm:px-0 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="eyebrow text-brand-soft">Now streaming</p>
            <h1 className="font-display mt-1.5 text-4xl leading-none text-white sm:text-5xl">{movie.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-neutral-400">
              <RatingBadge rating={movie.rating} />
              <span>{getYear(movie.releaseDate)}</span>
              <span>{formatRuntime(movie.runtime)}</span>
              <span>{movie.genres.join(' · ')}</span>
              {movie.license && <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500"><ShieldCheck size={13} className="text-emerald-400" aria-hidden="true" /> {movie.license}</span>}
            </div>
            {movie.overview && <p className="mt-4 max-w-3xl text-sm leading-relaxed text-neutral-300 sm:text-[0.95rem]">{movie.overview}</p>}
            {resumeAt > 0 && (
              <p className="mt-3 text-xs font-semibold text-brand-soft">Resuming from {formatTime(resumeAt)}. Your progress saves automatically.</p>
            )}
            {!user && (
              <p className="mt-3 text-xs text-neutral-400">
                <Link to={`/login?next=${encodeURIComponent(`/watch/${movie.slug}`)}`} className="font-bold text-brand-soft underline underline-offset-4 hover:text-white">Sign in</Link> to keep your place, build a watchlist and continue on any device.
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap gap-2.5">
            <Link to={`/movie/${movie.slug}`} className="btn btn-outline btn-sm"><Info size={15} aria-hidden="true" /> Film details</Link>
            <button type="button" onClick={toggleList} disabled={listBusy} className="btn btn-outline btn-sm">
              {movie.inWatchlist ? <Check size={15} aria-hidden="true" /> : <Bookmark size={15} aria-hidden="true" />}
              {movie.inWatchlist ? 'In My List' : 'Add to My List'}
            </button>
          </div>
        </div>

        {finished && (
          <div className="mx-4 mt-6 flex flex-col items-start justify-between gap-4 rounded-2xl border border-brand/25 bg-brand/8 p-5 sm:mx-0 sm:flex-row sm:items-center">
            <div>
              <p className="text-sm font-bold text-white">You finished {movie.title}. Bravo.</p>
              <p className="mt-1 text-xs text-neutral-400">Ready for the next one? Your progress has been marked complete.</p>
            </div>
            <Link to={`/movie/${movie.slug}`} className="btn btn-primary btn-sm">Find something similar <ChevronRight size={15} aria-hidden="true" /></Link>
          </div>
        )}

        {movie.similar.length > 0 && (
          <div className="-mx-0 mt-4 sm:mt-8">
            <MovieCarousel title="Up next" subtitle="More films that share this mood." items={movie.similar} viewAllTo="/movies" />
          </div>
        )}
      </div>
    </div>
  );
}
