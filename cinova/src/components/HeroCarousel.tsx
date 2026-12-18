import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Info, Play, ShieldCheck, Star } from 'lucide-react';
import { cn, formatCount, formatRating, formatRuntime, getYear } from '../lib/utils';
import type { Movie } from '../types';

const ROTATE_MS = 9000;

export function HeroCarousel({ movies }: { movies: Movie[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const count = movies.length;

  useEffect(() => {
    if (index >= count) setIndex(0);
  }, [count, index]);

  useEffect(() => {
    if (paused || hovered || count < 2) return;
    const timer = window.setTimeout(() => setIndex((value) => (value + 1) % count), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [index, paused, hovered, count]);

  if (!count) return null;
  const active = movies[Math.min(index, count - 1)];

  const go = (next: number) => setIndex((next + count) % count);

  return (
    <section
      ref={sectionRef}
      className="relative h-[100svh] min-h-[660px] max-h-[940px] w-full overflow-hidden bg-ink"
      aria-roledescription="carousel"
      aria-label="Featured films"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setPaused(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowRight') go(index + 1);
        if (event.key === 'ArrowLeft') go(index - 1);
      }}
    >
      {movies.map((movie, i) => (
        <div
          key={movie.id}
          className={cn('absolute inset-0 transition-opacity duration-[1100ms] ease-out', i === index ? 'z-0 opacity-100' : 'z-0 opacity-0')}
          aria-hidden={i !== index}
        >
          {movie.backdropUrl || movie.posterUrl ? (
            <img
              src={movie.backdropUrl || movie.posterUrl}
              alt=""
              className={cn('h-full w-full object-cover object-center', i === index && 'hero-pan')}
              draggable={false}
            />
          ) : (
            <div className="h-full w-full bg-[radial-gradient(circle_at_70%_30%,rgba(229,9,36,0.35),transparent_60%)]" />
          )}
        </div>
      ))}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-ink/10 sm:via-ink/65 lg:to-transparent" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/15 to-black/55" aria-hidden="true" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" aria-hidden="true" />

      <div className="container-cine relative z-10 flex h-full flex-col justify-end pb-14 pt-28 sm:pb-20 lg:pb-24">
        <div key={active.id} className="max-w-[690px]">
          <div className="rise flex flex-wrap items-center gap-3" style={{ animationDelay: '40ms' }}>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand/35 bg-brand/12 px-3 py-1.5 text-[0.66rem] font-extrabold uppercase tracking-[0.2em] text-white backdrop-blur-md">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand-soft" aria-hidden="true" /> Featured on CINOVA
            </span>
            {active.certification && (
              <span className="rounded-md border border-white/20 bg-black/30 px-2 py-1 text-[0.66rem] font-bold text-neutral-200 backdrop-blur-md">{active.certification}</span>
            )}
          </div>

          <h1 className="rise font-display mt-4 text-[clamp(3.3rem,8.2vw,7.4rem)] leading-[0.86] tracking-[0.015em] text-white drop-shadow-[0_10px_40px_rgba(0,0,0,0.7)]" style={{ animationDelay: '100ms' }}>
            {active.title}
          </h1>

          <div className="rise mt-5 flex flex-wrap items-center gap-x-3.5 gap-y-2 text-sm font-semibold text-neutral-200" style={{ animationDelay: '160ms' }}>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-white/8 px-2 py-1 backdrop-blur-md">
              <Star size={14} className="fill-[#f5c518] text-[#f5c518]" aria-hidden="true" />
              {formatRating(active.rating)}
              <span className="text-xs font-medium text-neutral-400">IMDb</span>
            </span>
            <span>{getYear(active.releaseDate)}</span>
            <span className="h-1 w-1 rounded-full bg-neutral-500" aria-hidden="true" />
            <span>{formatRuntime(active.runtime)}</span>
            <span className="h-1 w-1 rounded-full bg-neutral-500" aria-hidden="true" />
            <span>{active.genres.slice(0, 2).join(' · ')}</span>
            {active.voteCount ? (
              <>
                <span className="hidden h-1 w-1 rounded-full bg-neutral-500 sm:block" aria-hidden="true" />
                <span className="hidden text-neutral-400 sm:inline">{formatCount(active.voteCount)} ratings</span>
              </>
            ) : null}
          </div>

          <p className="rise mt-4 line-clamp-3 max-w-xl text-[0.95rem] leading-relaxed text-neutral-200/90 sm:text-base" style={{ animationDelay: '220ms' }}>
            {active.overview || 'Discover this film on CINOVA.'}
          </p>

          <div className="rise mt-7 flex flex-wrap items-center gap-3" style={{ animationDelay: '280ms' }}>
            {active.streamable ? (
              <Link to={`/watch/${active.slug}`} className="btn btn-primary btn-lg !min-w-[154px]">
                <Play size={19} className="fill-current" aria-hidden="true" /> Play Now
              </Link>
            ) : active.trailerUrl ? (
              <Link to={`/movie/${active.slug}`} className="btn btn-primary btn-lg !min-w-[154px]">
                <Play size={19} className="fill-current" aria-hidden="true" /> Watch Trailer
              </Link>
            ) : null}
            <Link to={`/movie/${active.slug}`} className="btn btn-ghost btn-lg !min-w-[144px]">
              <Info size={19} aria-hidden="true" /> More Info
            </Link>
          </div>

          <div className="rise mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[0.72rem] text-neutral-400" style={{ animationDelay: '330ms' }}>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={13} className="text-emerald-400" aria-hidden="true" /> {active.streamable ? 'Licensed stream · Watch in HD' : 'Trailer available now'}</span>
            {active.license && <span className="hidden sm:inline">{active.license}</span>}
          </div>
        </div>

        <div className="rise mt-8 flex items-center justify-between gap-4 sm:mt-10" style={{ animationDelay: '380ms' }}>
          <div className="flex items-center gap-2.5" role="tablist" aria-label="Featured film slides">
            {movies.map((movie, i) => (
              <button
                key={movie.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Slide ${i + 1}: ${movie.title}`}
                onClick={() => go(i)}
                className={cn(
                  'group relative h-1 overflow-hidden rounded-full bg-white/25 transition-all duration-300',
                  i === index ? 'w-14 bg-white/25' : 'w-6 hover:bg-white/50',
                )}
              >
                {i === index && (
                  <span
                    key={`${index}-${paused || hovered ? 'paused' : 'playing'}`}
                    className="absolute inset-y-0 left-0 rounded-full bg-brand"
                    style={{
                      width: paused || hovered ? '100%' : undefined,
                      animation: paused || hovered || count < 2 ? undefined : `hero-bar ${ROTATE_MS}ms linear both`,
                    }}
                    aria-hidden="true"
                  />
                )}
              </button>
            ))}
            <span className="ml-2 font-display text-lg tracking-widest text-neutral-400">
              <span className="text-white">{String(index + 1).padStart(2, '0')}</span> / {String(count).padStart(2, '0')}
            </span>
          </div>
          <div className="hidden items-center gap-2 sm:flex">
            <button type="button" onClick={() => go(index - 1)} className="btn btn-ghost btn-icon !h-10 !w-10 !rounded-full" aria-label="Previous featured film">
              <ChevronLeft size={19} />
            </button>
            <button type="button" onClick={() => go(index + 1)} className="btn btn-ghost btn-icon !h-10 !w-10 !rounded-full" aria-label="Next featured film">
              <ChevronRight size={19} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
