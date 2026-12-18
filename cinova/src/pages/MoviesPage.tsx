import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDown, Loader2, Search, SlidersHorizontal, X } from 'lucide-react';
import { MovieCard } from '../components/MovieCard';
import { EmptyState, ErrorState } from '../components/Common';
import { GridSkeleton } from '../components/Skeleton';
import { useToast } from '../context/ToastContext';
import { apiGet } from '../lib/api';
import { useApi, useDocumentMeta } from '../lib/hooks';
import { cn } from '../lib/utils';
import type { Genre, Movie, Paginated } from '../types';

const SORT_OPTIONS = [
  { value: 'featured', label: 'Featured' },
  { value: 'trending', label: 'Trending' },
  { value: 'popular', label: 'Most popular' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'newest', label: 'Recently added' },
  { value: 'release', label: 'Newest release' },
  { value: 'runtime', label: 'Longest runtime' },
  { value: 'title', label: 'A – Z' },
];

export default function MoviesPage({ searchMode = false }: { searchMode?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const q = searchParams.get('q') || '';
  const genre = searchParams.get('genre') || '';
  const sort = searchParams.get('sort') || 'featured';
  const streamable = searchParams.get('streamable') === '1';

  const [searchText, setSearchText] = useState(q);
  const [items, setItems] = useState<Movie[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [nonce, setNonce] = useState(0);
  const { data: genreData } = useApi<{ genres: Genre[] }>('/genres');

  useDocumentMeta({
    title: searchMode && q ? `Search: “${q}” | CINOVA` : 'Movies | CINOVA',
    description: 'Browse the full CINOVA film collection. Filter by genre, sort by rating or popularity, and find your next favourite film.',
  });

  useEffect(() => {
    setSearchText(q);
  }, [q]);

  const buildParams = (targetPage = 1) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (genre) params.set('genre', genre);
    if (sort && sort !== 'featured') params.set('sort', sort);
    if (streamable) params.set('streamable', '1');
    params.set('limit', '24');
    params.set('page', String(targetPage));
    return params.toString();
  };

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    apiGet<Paginated<Movie>>(`/movies?${buildParams(1)}`, controller.signal)
      .then((data) => {
        setItems(data.items);
        setTotal(data.total);
        setPage(1);
        setTotalPages(data.totalPages);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, genre, sort, streamable, nonce]);

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === '') next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const value = searchText.trim();
    if (searchMode) {
      updateParams({ q: value || null });
    } else if (value) {
      setSearchParams(value ? new URLSearchParams({ q: value }) : new URLSearchParams());
    } else {
      updateParams({ q: null });
    }
  };

  const loadMore = async () => {
    if (loadingMore || page >= totalPages) return;
    setLoadingMore(true);
    try {
      const data = await apiGet<Paginated<Movie>>(`/movies?${buildParams(page + 1)}`);
      setItems((current) => {
        const seen = new Set(current.map((movie) => movie.id));
        return [...current, ...data.items.filter((movie) => !seen.has(movie.id))];
      });
      setPage(data.page);
      setTotalPages(data.totalPages);
    } catch (err) {
      toast.error('Could not load more films', (err as Error).message);
    } finally {
      setLoadingMore(false);
    }
  };

  const activeGenre = genreData?.genres.find((item) => item.slug === genre);
  const hasFilters = Boolean(q || genre || sort !== 'featured' || streamable);
  const clearAll = () => setSearchParams(new URLSearchParams(), { replace: true });
  const title = searchMode
    ? q ? `Results for “${q}”` : 'Search the collection'
    : activeGenre ? `${activeGenre.name} films` : 'Find your next favourite film';

  return (
    <div className="page-enter">
      <section className="relative overflow-hidden border-b border-white/8 pb-9 pt-[104px] sm:pb-11 sm:pt-[124px]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(229,9,36,0.2),transparent_55%)]" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-24 top-10 h-72 w-72 rounded-full bg-brand/10 blur-3xl" aria-hidden="true" />
        <div className="container-cine relative">
          <p className="eyebrow text-brand-soft">{searchMode ? 'Search' : 'The collection'}</p>
          <div className="mt-3 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <h1 className="font-display text-[clamp(2.8rem,6vw,4.7rem)] leading-[0.9] text-white">{title}</h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-neutral-400 sm:text-[0.95rem]">
                {searchMode
                  ? 'Search by film title, director, cast member or keyword. Every result comes straight from the CINOVA catalogue.'
                  : 'Classics, cult favourites, Oscar winners and open-source animation — all licensed, all ready to stream.'}
              </p>
            </div>
            <form onSubmit={submitSearch} role="search" className="relative w-full lg:max-w-md">
              <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
              <input
                type="search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search films, cast, directors…"
                aria-label="Search the film collection"
                className="field !min-h-[3.1rem] w-full !rounded-full !bg-white/6 !pl-11 !pr-24"
              />
              {searchText && (
                <button
                  type="button"
                  onClick={() => { setSearchText(''); if (searchMode) updateParams({ q: null }); }}
                  className="absolute right-[86px] top-1/2 -translate-y-1/2 rounded-full p-1.5 text-neutral-500 transition hover:bg-white/10 hover:text-white"
                  aria-label="Clear search field"
                >
                  <X size={15} />
                </button>
              )}
              <button type="submit" className="btn btn-primary btn-sm absolute right-1.5 top-1/2 -translate-y-1/2 !rounded-full !px-4">Search</button>
            </form>
          </div>
        </div>
      </section>

      <div className="container-cine pb-16 pt-7">
        <div className="mb-6 flex flex-col gap-5">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Filter by genre">
              <button type="button" onClick={() => updateParams({ genre: null })} className={cn('chip', !genre && 'chip-active')}>All genres</button>
              {genreData?.genres.map((item) => (
                <button key={item.slug} type="button" onClick={() => updateParams({ genre: item.slug })} className={cn('chip', genre === item.slug && 'chip-active')}>
                  {item.name}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => updateParams({ streamable: streamable ? null : '1' })}
                aria-pressed={streamable}
                className={cn('chip', streamable && 'chip-active')}
              >
                Ready to stream
              </button>
              <label className="relative inline-flex items-center">
                <SlidersHorizontal size={15} className="pointer-events-none absolute left-3.5 text-neutral-400" aria-hidden="true" />
                <span className="sr-only">Sort films</span>
                <select
                  value={sort}
                  onChange={(event) => updateParams({ sort: event.target.value === 'featured' ? null : event.target.value })}
                  className="field !min-h-[2.4rem] !w-auto !cursor-pointer appearance-none !rounded-full !py-1.5 !pl-9 !pr-8 !text-xs !font-semibold"
                >
                  {SORT_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>Sort: {option.label}</option>
                  ))}
                </select>
                <ArrowDown size={14} className="pointer-events-none absolute right-3 text-neutral-400" aria-hidden="true" />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/6 pt-4 text-sm text-neutral-400">
            <p aria-live="polite">
              {loading ? 'Finding films…' : (
                <>
                  Showing <span className="font-bold text-white">{items.length}</span> of <span className="font-bold text-white">{total}</span> {total === 1 ? 'film' : 'films'}
                  {activeGenre ? <> in <span className="font-semibold text-neutral-200">{activeGenre.name}</span></> : null}
                  {q ? <> matching <span className="font-semibold text-neutral-200">“{q}”</span></> : null}
                </>
              )}
            </p>
            {hasFilters && (
              <button type="button" onClick={clearAll} className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-soft transition hover:text-white">
                <X size={14} aria-hidden="true" /> Clear all filters
              </button>
            )}
          </div>
        </div>

        {loading && <GridSkeleton count={12} />}

        {!loading && Boolean(error) && (
          <ErrorState
            title="Could not load the collection"
            message={(error as Error).message || 'Please check your connection and try again.'}
            onRetry={() => setNonce((value) => value + 1)}
          />
        )}

        {!loading && !error && items.length === 0 && (
          <EmptyState
            icon={Search}
            title="No films match those filters"
            description={q ? `We could not find anything for “${q}” with the current filters. Try a shorter phrase, a director's name, or clear the filters.` : 'Try a different genre or clear the filters to see the full collection.'}
            action={
              <>
                <button type="button" className="btn btn-primary" onClick={clearAll}>Clear all filters</button>
                <Link to="/genres" className="btn btn-outline">Browse by genre</Link>
              </>
            }
          />
        )}

        {!loading && !error && items.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 sm:grid-cols-3 sm:gap-x-5 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {items.map((movie) => (
                <MovieCard key={movie.id} movie={movie} fill />
              ))}
            </div>
            {page < totalPages && (
              <div className="mt-12 flex flex-col items-center gap-2">
                <button type="button" onClick={loadMore} disabled={loadingMore} className="btn btn-outline btn-lg !min-w-[200px]">
                  {loadingMore ? <><Loader2 size={17} className="animate-spin" aria-hidden="true" /> Loading…</> : <>Load more films</>}
                </button>
                <p className="text-xs text-neutral-500">Page {page} of {totalPages}</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
