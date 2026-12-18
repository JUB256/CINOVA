import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, Search, SearchX, TrendingUp, X } from 'lucide-react';
import { apiGet } from '../lib/api';
import { useDebouncedValue, useEscape, useLockBody } from '../lib/hooks';
import { formatRuntime, getYear } from '../lib/utils';
import type { Movie, Paginated } from '../types';

export function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Movie[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Movie[]>([]);
  const [nonce, setNonce] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const debounced = useDebouncedValue(query.trim(), 220);

  useLockBody(open);
  useEscape(onClose, open);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setResults(null);
    setError(null);
    setTotal(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    apiGet<Paginated<Movie>>('/movies?sort=trending&limit=6')
      .then((data) => setSuggestions(data.items))
      .catch(() => undefined);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (debounced.length < 2) {
      setResults(null);
      setLoading(false);
      setError(null);
      setTotal(0);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    apiGet<Paginated<Movie>>(`/movies?q=${encodeURIComponent(debounced)}&limit=8`, controller.signal)
      .then((data) => {
        setResults(data.items);
        setTotal(data.total);
      })
      .catch((err) => {
        if ((err as Error).name !== 'AbortError') setError((err as Error).message || 'Search failed.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [debounced, open, nonce]);

  if (!open) return null;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    if (!q) return;
    onClose();
    navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  const goTo = (path: string) => {
    onClose();
    navigate(path);
  };

  return createPortal(
    <div className="fixed inset-0 z-[95] overflow-y-auto bg-black/90 backdrop-blur-2xl" role="dialog" aria-modal="true" aria-label="Search CINOVA" onClick={onClose}>
      <div className="mx-auto min-h-full w-full max-w-3xl px-4 pb-16 pt-7 sm:px-6 sm:pt-12" onClick={(event) => event.stopPropagation()}>
        <div className="mb-6 flex items-center justify-between">
          <p className="eyebrow text-brand-soft">Search CINOVA</p>
          <button type="button" onClick={onClose} className="btn btn-ghost btn-icon !h-10 !w-10 rounded-full" aria-label="Close search">
            <X size={19} />
          </button>
        </div>

        <form onSubmit={submit} role="search" className="relative">
          <Search size={22} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search movies, cast or directors…"
            aria-label="Search movies"
            autoComplete="off"
            spellCheck={false}
            className="field !min-h-[3.6rem] w-full !rounded-2xl !border-white/15 !bg-white/8 !pl-12 !pr-12 !text-base sm:!text-lg"
          />
          {query && (
            <button type="button" onClick={() => { setQuery(''); inputRef.current?.focus(); }} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-2 text-neutral-400 transition hover:bg-white/10 hover:text-white" aria-label="Clear search">
              <X size={17} />
            </button>
          )}
        </form>

        <div className="mt-7 min-h-[220px]">
          {loading && (
            <div className="space-y-2" aria-live="polite" aria-busy="true">
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="flex items-center gap-4 rounded-xl p-2.5">
                  <div className="skeleton h-[74px] w-12 rounded-lg" />
                  <div className="flex-1">
                    <div className="skeleton h-4 w-1/2" />
                    <div className="skeleton mt-2 h-3 w-1/3" />
                    <div className="skeleton mt-2 h-3 w-4/5" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="card-surface p-6 text-center" role="alert">
              <p className="text-sm text-neutral-300">{error}</p>
              <button type="button" className="btn btn-outline btn-sm mt-4" onClick={() => setNonce((value) => value + 1)}>Try again</button>
            </div>
          )}

          {!loading && !error && results && results.length === 0 && (
            <div className="flex flex-col items-center py-12 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-neutral-400">
                <SearchX size={24} aria-hidden="true" />
              </div>
              <p className="text-lg font-bold text-white">No matches for “{debounced}”</p>
              <p className="mt-1.5 max-w-sm text-sm text-neutral-400">Try a different title, an actor's name, or browse the full collection.</p>
              <button type="button" className="btn btn-outline btn-sm mt-5" onClick={() => goTo('/movies')}>Browse all movies</button>
            </div>
          )}

          {!loading && !error && results && results.length > 0 && (
            <div>
              <p className="mb-3 text-xs font-semibold text-neutral-500">
                {total} {total === 1 ? 'match' : 'matches'} for “{debounced}”
              </p>
              <div className="space-y-1.5">
                {results.map((movie) => (
                  <Link
                    key={movie.id}
                    to={`/movie/${movie.slug}`}
                    onClick={onClose}
                    className="group flex items-center gap-4 rounded-xl border border-transparent p-2.5 transition hover:border-white/10 hover:bg-white/6"
                  >
                    <div className="h-[76px] w-12 shrink-0 overflow-hidden rounded-lg bg-panel">
                      {movie.posterUrl && <img src={movie.posterUrl} alt="" className="h-full w-full object-cover" loading="lazy" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.95rem] font-bold text-white transition group-hover:text-brand-soft">{movie.title}</p>
                      <p className="mt-1 text-xs text-neutral-400">
                        {[getYear(movie.releaseDate), formatRuntime(movie.runtime), movie.genres.slice(0, 2).join(', ')].filter(Boolean).join(' · ')}
                      </p>
                      <p className="mt-1 line-clamp-1 text-xs text-neutral-500">{movie.overview}</p>
                    </div>
                    <ArrowRight size={17} className="shrink-0 text-neutral-600 transition group-hover:translate-x-0.5 group-hover:text-brand-soft" aria-hidden="true" />
                  </Link>
                ))}
              </div>
              {total > results.length && (
                <button type="button" onClick={() => goTo(`/search?q=${encodeURIComponent(debounced)}`)} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/4 py-3 text-sm font-semibold text-neutral-200 transition hover:border-brand/40 hover:text-white">
                  View all {total} results <ArrowRight size={15} />
                </button>
              )}
            </div>
          )}

          {!loading && !error && !results && (
            <div>
              <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-neutral-500">
                <TrendingUp size={14} className="text-brand-soft" aria-hidden="true" /> Trending on CINOVA
              </p>
              <div className="flex flex-wrap gap-2">
                {suggestions.map((movie) => (
                  <button key={movie.id} type="button" onClick={() => goTo(`/movie/${movie.slug}`)} className="chip !py-2.5 !pl-2.5 !pr-4">
                    <img src={movie.posterUrl} alt="" className="h-9 w-6 rounded object-cover" loading="lazy" />
                    <span>{movie.title}</span>
                  </button>
                ))}
              </div>
              <div className="mt-8 grid gap-3 sm:grid-cols-3">
                {[
                  ['By title', 'Search any film in the catalogue.'],
                  ['By people', 'Try “Cary Grant” or “Chaplin”.'],
                  ['By mood', 'Try “horror”, “romance” or “heist”.'],
                ].map(([title, text]) => (
                  <div key={title} className="rounded-xl border border-white/8 bg-white/3 p-4">
                    <p className="text-sm font-bold text-white">{title}</p>
                    <p className="mt-1 text-xs leading-relaxed text-neutral-400">{text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-8 flex items-center justify-between border-t border-white/8 pt-4 text-[0.7rem] text-neutral-600">
          <span className="hidden sm:inline">Press <kbd className="rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-sans text-neutral-400">Enter</kbd> to see every result</span>
          <span className="inline-flex items-center gap-1.5"><Loader2 size={12} className={loading ? 'animate-spin text-brand' : 'hidden'} aria-hidden="true" /> Powered by the CINOVA catalogue</span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
