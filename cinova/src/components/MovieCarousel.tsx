import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../lib/utils';
import type { Movie } from '../types';
import { MovieCard } from './MovieCard';

export function MovieCarousel({
  title,
  subtitle,
  items,
  viewAllTo,
  viewAllLabel = 'View all',
  showProgress = false,
  className,
  id,
}: {
  title: string;
  subtitle?: string;
  items: Movie[];
  viewAllTo?: string;
  viewAllLabel?: string;
  showProgress?: boolean;
  className?: string;
  id?: string;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateArrows = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 6);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 6);
  }, []);

  useEffect(() => {
    updateArrows();
    const el = scrollerRef.current;
    if (!el) return;
    const observer = new ResizeObserver(updateArrows);
    observer.observe(el);
    window.addEventListener('resize', updateArrows);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateArrows);
    };
  }, [updateArrows, items.length]);

  const scroll = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(el.clientWidth * 0.78, 280), behavior: 'smooth' });
  };

  if (!items.length) return null;

  return (
    <section className={cn('relative py-6 sm:py-7', className)} id={id} aria-label={title}>
      <div className="container-cine">
        <div className="mb-4 flex items-end justify-between gap-4 sm:mb-5">
          <div className="min-w-0">
            <div className="mb-2 h-1 w-9 rounded-full bg-brand" aria-hidden="true" />
            <h2 className="section-title">{title}</h2>
            {subtitle && <p className="mt-1.5 line-clamp-1 text-sm text-neutral-400">{subtitle}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {viewAllTo && (
              <Link to={viewAllTo} className="group inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-bold text-neutral-300 transition hover:text-brand-soft sm:text-sm">
                {viewAllLabel} <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            )}
            <div className="ml-1 hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => scroll(-1)}
                disabled={!canScrollLeft}
                className="btn btn-ghost btn-icon !h-9 !w-9 !rounded-full disabled:opacity-25"
                aria-label={`Scroll ${title} left`}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => scroll(1)}
                disabled={!canScrollRight}
                className="btn btn-ghost btn-icon !h-9 !w-9 !rounded-full disabled:opacity-25"
                aria-label={`Scroll ${title} right`}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="relative">
          <div
            ref={scrollerRef}
            onScroll={updateArrows}
            onKeyDown={(event) => {
              if (event.key === 'ArrowRight') { event.preventDefault(); scroll(1); }
              if (event.key === 'ArrowLeft') { event.preventDefault(); scroll(-1); }
            }}
            tabIndex={0}
            role="region"
            aria-label={`${title} — scrollable movie row`}
            className="no-scrollbar -mx-1 flex gap-3.5 overflow-x-auto scroll-smooth px-1 pb-4 pt-1 sm:gap-4.5"
          >
            {items.map((movie) => (
              <MovieCard key={`${title}-${movie.id}`} movie={movie} showProgress={showProgress} />
            ))}
          </div>
          {canScrollRight && (
            <div className="pointer-events-none absolute inset-y-0 right-[-1px] hidden w-16 bg-gradient-to-l from-ink to-transparent sm:block" aria-hidden="true" />
          )}
        </div>
      </div>
    </section>
  );
}
