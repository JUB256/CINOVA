import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Bookmark, Check, Clapperboard, Clock, Globe2, Play, Share2, ShieldCheck, Star, Users,
} from 'lucide-react';
import { MovieCarousel } from '../components/MovieCarousel';
import { TrailerModal } from '../components/TrailerModal';
import { ErrorState, EmptyState, RatingBadge } from '../components/Common';
import { DetailSkeleton } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, apiGet, apiPost } from '../lib/api';
import { useDocumentMeta } from '../lib/hooks';
import { formatCount, formatDate, formatRuntime, formatTime, getInitials, getYear } from '../lib/utils';
import type { MovieDetail } from '../types';

function genreSlug(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export default function MovieDetailsPage() {
  const { slug } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [listBusy, setListBusy] = useState(false);

  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setMovie(null);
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
    title: movie ? `${movie.title} (${getYear(movie.releaseDate)}) | CINOVA` : 'Film details | CINOVA',
    description: movie?.overview || 'View film details, cast, rating and streaming options on CINOVA.',
    image: movie?.backdropUrl || movie?.posterUrl,
    type: 'video.movie',
  });

  const toggleList = async () => {
    if (!movie) return;
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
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

  const share = async () => {
    if (!movie) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${movie.title} on CINOVA`, text: movie.overview, url: window.location.href });
      } else {
        await navigator.clipboard.writeText(window.location.href);
        toast.success('Link copied', 'Share this film with a friend.');
      }
    } catch {
      // Sharing was cancelled by the user.
    }
  };

  if (loading) return <DetailSkeleton />;

  if (error || !movie) {
    const isNotFound = error instanceof ApiError && error.status === 404;
    return (
      <div className="container-cine flex min-h-[78vh] items-center justify-center pb-16 pt-32">
        {isNotFound ? (
          <EmptyState
            icon={Clapperboard}
            title="This reel is missing"
            description="That film is not in the CINOVA catalogue. It may have been removed, or the link could be mistyped."
            action={<><Link to="/movies" className="btn btn-primary">Browse all movies</Link><Link to="/" className="btn btn-outline">Back home</Link></>}
          />
        ) : (
          <ErrorState
            title="Could not load this film"
            message={(error as Error)?.message || 'Please check your connection and try again.'}
            onRetry={() => setNonce((value) => value + 1)}
          />
        )}
      </div>
    );
  }

  const progress = movie.progress;
  const canResume = Boolean(progress && !progress.completed && progress.seconds > 5 && (!progress.duration || progress.seconds < progress.duration - 15));
  const watchLabel = canResume && progress ? `Resume from ${formatTime(progress.seconds)}` : progress?.completed ? 'Watch again' : 'Watch Now';
  const facts = [
    { label: 'Director', value: movie.director || 'Not listed' },
    { label: 'Release date', value: formatDate(movie.releaseDate) },
    { label: 'Runtime', value: formatRuntime(movie.runtime) },
    { label: 'Language', value: movie.language || 'Not listed' },
    { label: 'Certificate', value: movie.certification || 'Not rated' },
    { label: 'Picture', value: movie.cast.length ? 'Feature film' : 'Short film' },
  ];

  return (
    <div className="page-enter relative min-h-screen bg-ink">
      <div className="relative h-[56vh] min-h-[400px] max-h-[700px] w-full overflow-hidden">
        <img src={movie.backdropUrl || movie.posterUrl} alt="" className="absolute inset-0 h-full w-full object-cover object-[center_22%]" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/70 to-ink/15" aria-hidden="true" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-black/55" aria-hidden="true" />
        <div className="container-cine absolute inset-x-0 top-0 z-10 pt-[96px] sm:pt-[112px]">
          <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/movies'))} className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/35 px-3.5 py-2 text-xs font-semibold text-neutral-200 backdrop-blur-md transition hover:border-white/30 hover:text-white">
            <ArrowLeft size={15} aria-hidden="true" /> Back
          </button>
        </div>
      </div>

      <div className="container-cine relative z-10 -mt-36 pb-8 sm:-mt-44 lg:-mt-52">
        <div className="grid gap-8 md:grid-cols-[205px_1fr] lg:grid-cols-[252px_1fr] lg:gap-12">
          <div className="mx-auto w-44 sm:w-52 md:mx-0 md:w-full">
            <div className="relative aspect-[2/3] overflow-hidden rounded-2xl border border-white/12 bg-panel shadow-[0_30px_70px_-24px_rgba(0,0,0,0.95)]">
              {movie.posterUrl ? (
                <img src={movie.posterUrl} alt={`${movie.title} poster`} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center p-6 text-center font-display text-5xl text-white/70">{movie.title}</div>
              )}
              {movie.streamable && (
                <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/25 bg-black/65 px-2 py-1 text-[0.62rem] font-bold uppercase tracking-wider text-emerald-300 backdrop-blur-md">
                  <ShieldCheck size={12} aria-hidden="true" /> Ready to play
                </span>
              )}
            </div>

            <div className="mt-5 hidden rounded-xl border border-white/8 bg-white/3 p-4 md:block">
              <p className="eyebrow mb-2 text-neutral-500">Licence</p>
              <p className="text-sm font-semibold leading-snug text-neutral-100">{movie.license || (movie.source === 'tmdb' ? 'Metadata via TMDB' : 'Licence not listed')}</p>
              {movie.sourceUrl && (
                <a href={movie.sourceUrl} target="_blank" rel="noreferrer noopener" className="mt-2 inline-block text-xs font-semibold text-brand-soft underline decoration-brand/40 underline-offset-4 transition hover:text-white">
                  View source
                </a>
              )}
              {movie.licenseUrl && (
                <a href={movie.licenseUrl} target="_blank" rel="noreferrer noopener" className="ml-3 mt-2 inline-block text-xs font-semibold text-neutral-400 underline underline-offset-4 transition hover:text-white">
                  Licence details
                </a>
              )}
            </div>
          </div>

          <div className="pt-1 md:pt-8 lg:pt-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="eyebrow text-brand-soft">{movie.genres[0] ? `${movie.genres[0]} film` : 'Feature film'}</span>
              <span className="h-1 w-1 rounded-full bg-neutral-600" aria-hidden="true" />
              <span className="text-xs font-semibold text-neutral-400">{getYear(movie.releaseDate)}</span>
              {movie.source === 'tmdb' && <span className="rounded-md border border-white/12 bg-white/5 px-1.5 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider text-neutral-400">TMDB import</span>}
            </div>

            <h1 className="font-display mt-3 text-[clamp(2.8rem,5.8vw,5.2rem)] leading-[0.88] tracking-[0.01em] text-white">{movie.title}</h1>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2.5 text-sm font-semibold text-neutral-300">
              <RatingBadge rating={movie.rating} voteCount={movie.voteCount} showVotes />
              <span className="inline-flex items-center gap-1.5"><Clock size={14} className="text-neutral-500" aria-hidden="true" /> {formatRuntime(movie.runtime)}</span>
              <span>{getYear(movie.releaseDate)}</span>
              <span className="inline-flex items-center gap-1.5"><Globe2 size={14} className="text-neutral-500" aria-hidden="true" /> {movie.language || 'Original language'}</span>
              {movie.certification && <span className="rounded border border-white/20 px-1.5 py-0.5 text-[0.68rem] font-bold text-neutral-200">{movie.certification}</span>}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {movie.genres.map((genre) => (
                <Link key={genre} to={`/movies?genre=${genreSlug(genre)}`} className="chip">{genre}</Link>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2.5 sm:gap-3">
              {movie.streamable ? (
                <Link to={`/watch/${movie.slug}`} className="btn btn-primary btn-lg">
                  <Play size={19} className="fill-current" aria-hidden="true" /> {watchLabel}
                </Link>
              ) : movie.trailerUrl ? (
                <button type="button" onClick={() => setTrailerOpen(true)} className="btn btn-primary btn-lg">
                  <Play size={19} className="fill-current" aria-hidden="true" /> Watch Trailer
                </button>
              ) : null}
              <button type="button" onClick={toggleList} disabled={listBusy} className={`btn btn-ghost btn-lg ${movie.inWatchlist ? '!border-brand/50 !bg-brand/12 !text-white' : ''}`} aria-pressed={Boolean(movie.inWatchlist)}>
                {movie.inWatchlist ? <Check size={18} aria-hidden="true" /> : <Bookmark size={18} aria-hidden="true" />}
                {movie.inWatchlist ? 'In My List' : 'Add to My List'}
              </button>
              {movie.streamable && movie.trailerUrl && (
                <button type="button" onClick={() => setTrailerOpen(true)} className="btn btn-outline btn-lg">
                  <Clapperboard size={18} aria-hidden="true" /> Trailer
                </button>
              )}
              <button type="button" onClick={share} className="btn btn-outline btn-icon btn-lg !w-[3.2rem]" aria-label="Share this film" title="Share">
                <Share2 size={18} aria-hidden="true" />
              </button>
            </div>

            {!movie.streamable && (
              <p className="mt-4 rounded-xl border border-amber-300/20 bg-amber-300/8 px-4 py-3 text-xs leading-relaxed text-amber-100/90">
                <Star size={13} className="mr-1.5 inline text-amber-300" aria-hidden="true" />
                This title is in the catalogue for discovery. The full film is not attached yet — an administrator can add an authorised video URL in the dashboard.
              </p>
            )}

            {movie.overview && (
              <div className="mt-7">
                <h2 className="eyebrow mb-2.5 text-neutral-500">Synopsis</h2>
                <p className="max-w-3xl text-[0.95rem] leading-[1.8] text-neutral-200 sm:text-base">{movie.overview}</p>
              </div>
            )}

            <dl className="mt-7 grid max-w-3xl grid-cols-2 gap-x-6 gap-y-5 rounded-2xl border border-white/8 bg-white/3 p-5 sm:grid-cols-3 sm:p-6">
              {facts.map((fact) => (
                <div key={fact.label}>
                  <dt className="text-[0.65rem] font-bold uppercase tracking-[0.16em] text-neutral-500">{fact.label}</dt>
                  <dd className="mt-1.5 text-sm font-semibold leading-snug text-neutral-100">{fact.value}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500 md:hidden">
              {movie.license && <span>{movie.license}</span>}
              {movie.sourceUrl && <a href={movie.sourceUrl} target="_blank" rel="noreferrer noopener" className="font-semibold text-brand-soft">View source</a>}
            </div>
          </div>
        </div>

        {movie.cast.length > 0 && (
          <section className="mt-12 sm:mt-16" aria-label="Cast">
            <div className="mb-5 flex items-end justify-between gap-4">
              <div>
                <div className="mb-2 h-1 w-9 rounded-full bg-brand" aria-hidden="true" />
                <h2 className="section-title">Top billed cast</h2>
              </div>
              <span className="hidden items-center gap-1.5 text-xs font-semibold text-neutral-500 sm:inline-flex"><Users size={14} aria-hidden="true" /> {movie.cast.length} cast members</span>
            </div>
            <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-3">
              {movie.cast.map((member, index) => (
                <div key={`${member.name}-${index}`} className="flex w-[228px] shrink-0 items-center gap-3 rounded-xl border border-white/8 bg-white/4 p-3 transition hover:border-white/16 hover:bg-white/6">
                  {member.profileUrl ? (
                    <img src={member.profileUrl} alt="" className="h-12 w-12 shrink-0 rounded-full object-cover ring-2 ring-white/10" loading="lazy" />
                  ) : (
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand/70 to-[#3a0a12] text-xs font-extrabold text-white ring-2 ring-white/10" aria-hidden="true">
                      {getInitials(member.name)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-white">{member.name}</p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-neutral-400">{member.character || 'Cast'}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/8 pt-5 text-xs text-neutral-500">
          <span className="inline-flex items-center gap-1.5"><ShieldCheck size={14} className="text-emerald-400" aria-hidden="true" /> Authorised stream</span>
          {movie.voteCount ? <span>{formatCount(movie.voteCount)} IMDb ratings</span> : null}
          {movie.updatedAt && <span>Listed on CINOVA {formatDate(movie.createdAt.slice(0, 10))}</span>}
        </div>
      </div>

      {movie.similar.length > 0 && (
        <div className="pb-6">
          <MovieCarousel
            title="More like this"
            subtitle={`Because you are browsing ${movie.title}.`}
            items={movie.similar}
            viewAllTo={movie.genres[0] ? `/movies?genre=${genreSlug(movie.genres[0])}` : '/movies'}
            viewAllLabel={movie.genres[0] ? `All ${movie.genres[0]}` : 'View all'}
          />
        </div>
      )}

      <TrailerModal open={trailerOpen} onClose={() => setTrailerOpen(false)} title={movie.title} trailerUrl={movie.trailerUrl} />
    </div>
  );
}
