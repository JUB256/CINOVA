import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, Bookmark, Clapperboard, Database, ExternalLink, Film, LayoutDashboard, LayoutTemplate, PlayCircle, RefreshCw, ShieldCheck, Tags, Users,
} from 'lucide-react';
import { ErrorState, PageLoader, Spinner } from '../components/Common';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { useApi, useDocumentMeta } from '../lib/hooks';
import { cn, formatCount, formatRating, formatShortDate, getYear, sourceLabel } from '../lib/utils';
import type { AdminStats } from '../types';
import { MoviesAdmin } from './admin/MoviesAdmin';
import { GenresPanel, HomepagePanel, TmdbPanel, UsersPanel } from './admin/AdminPanels';
import { FeedsPanel } from './admin/FeedsPanel';

const TABS = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'movies', label: 'Movies', icon: Film },
  { key: 'genres', label: 'Genres', icon: Tags },
  { key: 'users', label: 'Users', icon: Users },
  { key: 'homepage', label: 'Homepage', icon: LayoutTemplate },
  { key: 'feeds', label: 'Auto updates', icon: RefreshCw },
  { key: 'tmdb', label: 'TMDB', icon: Database },
] as const;

function StatCard({ label, value, hint, icon: Icon, tone = 'brand' }: { label: string; value: string | number; hint: string; icon: typeof Film; tone?: 'brand' | 'green' | 'amber' | 'violet' }) {
  const tones = {
    brand: 'border-brand/25 bg-brand/10 text-brand-soft',
    green: 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300',
    amber: 'border-amber-300/25 bg-amber-300/10 text-amber-200',
    violet: 'border-violet-400/25 bg-violet-400/10 text-violet-300',
  };
  return (
    <div className="card-surface p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.15em] text-neutral-500">{label}</p>
          <p className="mt-2 text-3xl font-extrabold tracking-tight text-white">{value}</p>
        </div>
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', tones[tone])}><Icon size={19} aria-hidden="true" /></span>
      </div>
      <p className="mt-2.5 text-xs leading-relaxed text-neutral-500">{hint}</p>
    </div>
  );
}

function OverviewPanel({ data, onGoToTab }: { data: AdminStats; onGoToTab: (tab: string) => void }) {
  const { stats, recentUsers, recentMovies, topMovies, genreCounts, tmdb } = data;
  const maxGenre = Math.max(1, ...genreCounts.map((genre) => genre.count));
  return (
    <div>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-extrabold text-white">Platform overview</h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-400">A live snapshot of the CINOVA library, audience and editorial picks.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => onGoToTab('movies')} className="btn btn-primary btn-sm"><Film size={14} aria-hidden="true" /> Add movie</button>
          <button type="button" onClick={() => onGoToTab('tmdb')} className="btn btn-outline btn-sm"><Database size={14} aria-hidden="true" /> TMDB import</button>
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Films in library" value={stats.movies} hint={`${stats.featured} featured in the hero carousel`} icon={Film} />
        <StatCard label="Ready to stream" value={stats.streamable} hint="Films with an authorised video source attached" icon={PlayCircle} tone="green" />
        <StatCard label="Registered users" value={stats.users} hint={`${stats.watchlistSaves} titles saved across all watchlists`} icon={Users} tone="violet" />
        <StatCard label="Watchlist saves" value={stats.watchlistSaves} hint="Every time a viewer bookmarks a film, it counts here" icon={Bookmark} tone="amber" />
        <StatCard label="Genres in use" value={stats.genres} hint="Categories used to organise the collection" icon={Tags} />
        <StatCard label="Viewing sessions tracked" value={stats.viewsTracked} hint={`${stats.tmdbImports} titles imported through TMDB`} icon={Clapperboard} tone="violet" />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-2">
        <section className="card-surface p-5" aria-label="Most watched titles">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-neutral-300">Most watched titles</h3>
            <button type="button" onClick={() => onGoToTab('movies')} className="inline-flex items-center gap-1 text-xs font-bold text-brand-soft transition hover:text-white">Manage films <ArrowRight size={13} aria-hidden="true" /></button>
          </div>
          {topMovies.length === 0 ? (
            <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-neutral-500">No viewing data yet. Plays and saves will appear here.</p>
          ) : (
            <ol className="space-y-2.5">
              {topMovies.map((movie, index) => (
                <li key={movie.id} className="flex items-center gap-3">
                  <span className="w-4 text-center text-xs font-extrabold text-brand-soft">{index + 1}</span>
                  <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md bg-panel">
                    {movie.posterUrl ? <img src={movie.posterUrl} alt="" className="h-full w-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <a href={`/movie/${movie.slug}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 truncate text-sm font-bold text-white transition hover:text-brand-soft">{movie.title} <ArrowUpRight size={12} aria-hidden="true" /></a>
                    <p className="mt-0.5 text-[0.68rem] text-neutral-500">{movie.plays} {movie.plays === 1 ? 'session' : 'sessions'} tracked</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/4 px-2 py-1 text-[0.68rem] font-bold text-neutral-300"><Bookmark size={11} aria-hidden="true" /> {movie.saves}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="card-surface p-5" aria-label="Newest films">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-neutral-300">Recently added films</h3>
            <span className="text-xs text-neutral-500">Newest first</span>
          </div>
          <div className="space-y-2.5">
            {recentMovies.map((movie) => (
              <div key={movie.id} className="flex items-center gap-3">
                <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md bg-panel">
                  {movie.posterUrl ? <img src={movie.posterUrl} alt="" className="h-full w-full object-cover" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <a href={`/movie/${movie.slug}`} target="_blank" rel="noreferrer" className="block truncate text-sm font-bold text-white transition hover:text-brand-soft">{movie.title}</a>
                  <p className="mt-0.5 text-[0.68rem] text-neutral-500">{sourceLabel(movie.source)} · ★ {formatRating(movie.rating)} · added {formatShortDate((movie.createdAt || '').slice(0, 10))}</p>
                </div>
              </div>
            ))}
            {recentMovies.length === 0 && <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-neutral-500">No films yet.</p>}
          </div>
        </section>

        <section className="card-surface p-5" aria-label="Newest users">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-neutral-300">Newest users</h3>
            <button type="button" onClick={() => onGoToTab('users')} className="inline-flex items-center gap-1 text-xs font-bold text-brand-soft transition hover:text-white">Manage users <ArrowRight size={13} aria-hidden="true" /></button>
          </div>
          <div className="space-y-2.5">
            {recentUsers.map((person) => (
              <div key={person.id} className="flex items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[0.65rem] font-extrabold text-white ring-2 ring-white/10" style={{ background: `linear-gradient(140deg, ${person.avatarColor}, ${person.avatarColor}88)` }} aria-hidden="true">
                  {person.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{person.name}</p>
                  <p className="truncate text-[0.68rem] text-neutral-500">{person.email} · joined {formatShortDate(person.createdAt.slice(0, 10))}</p>
                </div>
                <span className={cn('rounded-md border px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider', person.role === 'admin' ? 'border-brand/35 bg-brand/12 text-brand-soft' : 'border-white/10 bg-white/4 text-neutral-400')}>{person.role}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="card-surface p-5" aria-label="Genre distribution">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold uppercase tracking-wider text-neutral-300">Library by genre</h3>
            <button type="button" onClick={() => onGoToTab('genres')} className="inline-flex items-center gap-1 text-xs font-bold text-brand-soft transition hover:text-white">Manage genres <ArrowRight size={13} aria-hidden="true" /></button>
          </div>
          {genreCounts.length === 0 ? <p className="text-xs text-neutral-500">No genres yet.</p> : (
            <div className="space-y-3">
              {genreCounts.slice(0, 7).map((genre) => (
                <div key={genre.name}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-neutral-200">{genre.name}</span>
                    <span className="font-bold text-neutral-500">{genre.count}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/8">
                    <div className="h-full rounded-full bg-gradient-to-r from-brand to-brand-soft" style={{ width: `${Math.max(6, (genre.count / maxGenre) * 100)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="mt-5 flex flex-col items-start justify-between gap-4 rounded-2xl border border-white/10 bg-gradient-to-r from-brand/12 via-white/3 to-transparent p-5 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', tmdb.configured ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-300' : 'border-amber-300/25 bg-amber-300/10 text-amber-200')}>
            <Database size={19} aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-white">TMDB metadata {tmdb.configured ? 'is connected' : 'is not connected yet'}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-neutral-400">{tmdb.configured ? 'Import real films and series metadata, artwork, cast and trailers from TMDB.' : 'Add a TMDB key on the server to unlock one-click film imports and live TV series discovery.'}</p>
          </div>
        </div>
        <button type="button" onClick={() => onGoToTab('tmdb')} className="btn btn-outline btn-sm shrink-0">{tmdb.configured ? 'Open TMDB tools' : 'View TMDB setup'} <ArrowRight size={14} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const tab = TABS.some((item) => item.key === rawTab) ? (rawTab as string) : 'overview';
  const { data, loading, error, reload } = useApi<AdminStats>('/admin/stats');
  const [promptDismissed, setPromptDismissed] = useState(false);
  const pendingCount = data?.stats.pendingMovies ?? 0;

  useDocumentMeta({ title: 'Admin dashboard | CINOVA', description: 'Manage the CINOVA film library, users, homepage and TMDB integration.' });

  const goToTab = (key: string) => {
    const next = new URLSearchParams(searchParams);
    if (key === 'overview') next.delete('tab');
    else next.set('tab', key);
    setSearchParams(next, { replace: true });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeTab = TABS.find((item) => item.key === tab) || TABS[0];

  return (
    <div className="page-enter">
      <section className="relative overflow-hidden border-b border-white/8 pb-8 pt-[104px] sm:pt-[122px]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(229,9,36,0.2),transparent_58%)]" aria-hidden="true" />
        <div className="container-cine relative flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow flex items-center gap-2 text-brand-soft"><ShieldCheck size={13} aria-hidden="true" /> Control room</p>
            <h1 className="font-display mt-3 text-[clamp(2.8rem,6vw,4.8rem)] leading-[0.9] text-white">Admin dashboard</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-neutral-400 sm:text-[0.95rem]">Curate the catalogue, manage the homepage, look after registered viewers and connect real metadata from TMDB.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="rounded-full border border-white/10 bg-white/4 px-3.5 py-2 text-xs font-semibold text-neutral-300">Signed in as {user?.name}</span>
            <Link to="/" className="btn btn-outline btn-sm">View site <ExternalLink size={14} aria-hidden="true" /></Link>
          </div>
        </div>
      </section>

      <div className="container-cine pb-16 pt-7">
        <div className="grid gap-5 lg:grid-cols-[214px_minmax(0,1fr)] xl:gap-7">
          <aside className="lg:sticky lg:top-[96px] lg:h-fit">
            <nav aria-label="Admin sections" className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto rounded-xl border border-white/8 bg-[#101010] p-1.5 lg:mx-0 lg:flex-col lg:overflow-visible">
              {TABS.map((item) => {
                const Icon = item.icon;
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => goToTab(item.key)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex shrink-0 items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-sm font-semibold transition',
                      active ? 'bg-brand text-white shadow-[0_10px_24px_-12px_rgba(229,9,36,0.9)]' : 'text-neutral-400 hover:bg-white/6 hover:text-white',
                    )}
                  >
                    <Icon size={16} aria-hidden="true" /> {item.label}
                    {item.key === 'feeds' && pendingCount > 0 && (
                      <span className={cn('ml-auto rounded-full px-1.5 py-0.5 text-[0.62rem] font-bold leading-none', active ? 'bg-white text-brand' : 'bg-brand text-white')}>{pendingCount}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="mt-4 hidden rounded-xl border border-white/8 bg-white/3 p-4 lg:block">
              <p className="eyebrow mb-2 text-neutral-500">Quick tip</p>
              <p className="text-xs leading-relaxed text-neutral-400">Only attach video URLs you are authorised to distribute. CINOVA is built for licensed and public-domain cinema.</p>
            </div>
          </aside>

          <div className="min-w-0 rounded-2xl border border-white/8 bg-[#101010] p-4 sm:p-6 xl:p-7">
            <div className="mb-4 flex items-center gap-2 text-[0.68rem] font-bold uppercase tracking-[0.16em] text-neutral-600 lg:hidden">
              <activeTab.icon size={13} aria-hidden="true" /> {activeTab.label}
            </div>

            {tab === 'overview' && (
              <>
                {loading && !data && <div className="flex min-h-[320px] items-center justify-center"><Spinner className="text-white" /><span className="ml-2 text-sm text-neutral-400">Loading platform statistics…</span></div>}
                {!loading && error && !data && <ErrorState title="Could not load statistics" message={(error as Error).message || 'Please try again.'} onRetry={reload} />}
                {data && (
                  <>
                    {error && (
                      <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-brand/30 bg-brand/8 px-4 py-3 text-xs text-red-200">
                        <span>Statistics may be out of date.</span>
                        <button type="button" onClick={reload} className="inline-flex items-center gap-1.5 font-bold text-white"><RefreshCw size={13} aria-hidden="true" /> Refresh</button>
                      </div>
                    )}
                    <OverviewPanel data={data} onGoToTab={goToTab} />
                  </>
                )}
              </>
            )}

            {tab === 'movies' && <MoviesAdmin onChanged={reload} onGoToTab={goToTab} />}
            {tab === 'genres' && <GenresPanel onChanged={reload} />}
            {tab === 'users' && <UsersPanel onChanged={reload} />}
            {tab === 'homepage' && <HomepagePanel onChanged={reload} />}
            {tab === 'feeds' && <FeedsPanel onChanged={reload} onGoToTab={goToTab} />}
            {tab === 'tmdb' && <TmdbPanel onChanged={reload} onGoToTab={goToTab} />}
          </div>
        </div>
      </div>

      {pendingCount > 0 && !promptDismissed && (
        <Modal open onClose={() => setPromptDismissed(true)} title="New films need your approval" eyebrow="Admin check" size="sm">
          <div className="p-5 sm:p-6">
            <p className="text-sm leading-relaxed text-neutral-300">
              {pendingCount === 1 ? '1 film was found automatically and is waiting' : `${pendingCount} films were found automatically and are waiting`} for your approval. Nothing is loaded into the live catalogue until you approve it.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" className="btn btn-outline" onClick={() => setPromptDismissed(true)}>Not now</button>
              <button type="button" className="btn btn-primary" onClick={() => { setPromptDismissed(true); goToTab('feeds'); }}>Review films</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
