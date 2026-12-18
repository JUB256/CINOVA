import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bookmark, Check, Play, Star } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiPost } from '../lib/api';
import { cn, formatRating, formatRuntime, getYear, progressPercent } from '../lib/utils';
import type { Movie } from '../types';

export function MovieCard({
  movie,
  className,
  fill = false,
  showProgress = false,
}: {
  movie: Movie;
  className?: string;
  fill?: boolean;
  showProgress?: boolean;
}) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [inList, setInList] = useState(Boolean(movie.inWatchlist));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setInList(Boolean(movie.inWatchlist));
  }, [movie.id, movie.inWatchlist]);

  const toggleList = async () => {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
      return;
    }
    setBusy(true);
    try {
      const result = await apiPost<{ inWatchlist: boolean }>('/me/watchlist/toggle', { movieId: movie.id });
      setInList(result.inWatchlist);
      window.dispatchEvent(new CustomEvent('cinova:watchlist', { detail: { movieId: movie.id, inWatchlist: result.inWatchlist } }));
      toast.success(result.inWatchlist ? 'Added to My List' : 'Removed from My List', movie.title);
    } catch (error) {
      toast.error('Could not update your list', (error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const detailPath = `/movie/${movie.slug}`;
  const playPath = movie.streamable ? `/watch/${movie.slug}` : detailPath;
  const pct = showProgress && movie.progress && !movie.progress.completed ? progressPercent(movie.progress.seconds, movie.progress.duration) : 0;

  return (
    <article className={cn('group relative', fill ? 'w-full' : 'w-[158px] shrink-0 sm:w-[184px] lg:w-[202px]', className)}>
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/8 bg-panel shadow-[0_14px_34px_-20px_rgba(0,0,0,0.9)] transition-all duration-300 group-hover:-translate-y-1.5 group-hover:border-brand/50 group-hover:shadow-[0_24px_55px_-22px_rgba(229,9,36,0.65)]">
        {movie.posterUrl ? (
          <img
            src={movie.posterUrl}
            alt={`${movie.title} poster`}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.07]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-brand/25 via-panel to-black p-4 text-center">
            <span className="font-display text-4xl text-white/80">{movie.title.slice(0, 2).toUpperCase()}</span>
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black via-black/15 to-black/25 opacity-85 transition-opacity duration-300 group-hover:opacity-95" aria-hidden="true" />
        <Link to={detailPath} className="absolute inset-0 z-[1]" aria-label={`View details for ${movie.title}`}>
          <span className="sr-only">{movie.title}</span>
        </Link>

        <div className="pointer-events-none absolute left-2.5 top-2.5 z-[2] inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/65 px-1.5 py-1 text-[0.7rem] font-extrabold text-white backdrop-blur-md">
          <Star size={11} className="fill-[#f5c518] text-[#f5c518]" aria-hidden="true" />
          {formatRating(movie.rating)}
        </div>

        <button
          type="button"
          onClick={toggleList}
          disabled={busy}
          aria-label={inList ? `Remove ${movie.title} from My List` : `Add ${movie.title} to My List`}
          aria-pressed={inList}
          title={inList ? 'Remove from My List' : 'Add to My List'}
          className={cn(
            'absolute right-2.5 top-2.5 z-[3] flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition-all duration-200',
            inList
              ? 'border-brand bg-brand text-white opacity-100'
              : 'border-white/15 bg-black/60 text-white opacity-100 hover:border-white/40 hover:bg-black/85 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100',
          )}
        >
          {inList ? <Check size={15} aria-hidden="true" /> : <Bookmark size={14} aria-hidden="true" />}
        </button>

        <Link
          to={playPath}
          className="absolute bottom-3 left-3 z-[3] flex h-9 w-9 translate-y-1 items-center justify-center rounded-full bg-brand text-white opacity-100 shadow-[0_8px_20px_-6px_rgba(229,9,36,0.95)] transition-all duration-300 hover:scale-105 hover:bg-brand-soft sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100 sm:group-focus-within:translate-y-0 sm:group-focus-within:opacity-100"
          aria-label={movie.streamable ? `Play ${movie.title}` : `View ${movie.title}`}
        >
          <Play size={15} className="ml-0.5 fill-current" aria-hidden="true" />
        </Link>

        {!movie.streamable && (
          <span className="pointer-events-none absolute bottom-3.5 right-2.5 z-[2] rounded-md border border-amber-300/25 bg-black/70 px-1.5 py-1 text-[0.6rem] font-bold uppercase tracking-wider text-amber-200 backdrop-blur-md">
            Trailer only
          </span>
        )}

        {pct > 0 && (
          <div className="absolute inset-x-0 bottom-0 z-[3] h-1 bg-black/60" aria-hidden="true">
            <div className="h-full bg-brand" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>

      <div className="mt-2.5 px-0.5">
        <Link to={detailPath} className="block truncate text-[0.9rem] font-bold leading-snug text-neutral-100 transition-colors group-hover:text-brand-soft sm:text-[0.95rem]">
          {movie.title}
        </Link>
        <p className="mt-1 flex items-center gap-1.5 truncate text-[0.72rem] font-medium text-neutral-500">
          <span>{getYear(movie.releaseDate) || '—'}</span>
          {movie.runtime ? <><span aria-hidden="true">·</span><span>{formatRuntime(movie.runtime)}</span></> : null}
          {movie.genres[0] ? <><span aria-hidden="true">·</span><span className="truncate">{movie.genres[0]}</span></> : null}
        </p>
      </div>
    </article>
  );
}
