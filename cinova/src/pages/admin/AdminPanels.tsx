import { useEffect, useState } from 'react';
import {
  ArrowDown, ArrowUp, Check, ExternalLink, Film, FolderPlus, Loader2, Plus, RefreshCw, Save, Search, Sparkles, Trash2, X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/Modal';
import { EmptyState, ErrorState, Spinner } from '../../components/Common';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost, apiPut } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { cn, formatCount, getYear } from '../../lib/utils';
import type { Genre, Movie, TmdbSearchItem } from '../../types';

interface PanelProps {
  onChanged: () => void;
  onGoToTab: (tab: string) => void;
}

/* ============================== GENRES ============================== */

function GenreRow({ genre, onChanged }: { genre: Genre; onChanged: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(genre.name);
  const [busy, setBusy] = useState<'save' | 'delete' | null>(null);

  useEffect(() => setName(genre.name), [genre.name]);

  const save = async () => {
    if (!name.trim() || name.trim() === genre.name || busy) return;
    setBusy('save');
    try {
      await apiPatch(`/admin/genres/${genre.id}`, { name: name.trim() });
      toast.success('Genre renamed', 'Linked films were updated too.');
      onChanged();
    } catch (error) {
      toast.error('Could not rename genre', (error as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (genre.count > 0 || busy) return;
    setBusy('delete');
    try {
      await apiDelete(`/admin/genres/${genre.id}`);
      toast.success('Genre removed');
      onChanged();
    } catch (error) {
      toast.error('Could not remove genre', (error as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/8 bg-white/3 p-3.5 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <label className="sr-only" htmlFor={`genre-${genre.id}`}>Genre name for {genre.name}</label>
        <input id={`genre-${genre.id}`} type="text" value={name} onChange={(event) => setName(event.target.value)} className="field !min-h-[2.4rem] !py-1.5 !text-sm" maxLength={40} />
        <p className="mt-1.5 text-[0.68rem] text-neutral-500">Slug: {genre.slug}</p>
      </div>
      <span className={cn('w-fit rounded-full border px-2.5 py-1 text-[0.68rem] font-bold', genre.count > 0 ? 'border-white/12 bg-white/5 text-neutral-300' : 'border-amber-300/25 bg-amber-300/8 text-amber-200')}>
        {genre.count} {genre.count === 1 ? 'film' : 'films'}
      </span>
      <div className="flex items-center gap-1.5">
        <button type="button" onClick={save} disabled={busy !== null || !name.trim() || name.trim() === genre.name} className="btn btn-outline btn-sm" title="Save new name">
          {busy === 'save' ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Save size={14} aria-hidden="true" />} Save
        </button>
        <button type="button" onClick={remove} disabled={busy !== null || genre.count > 0} className="btn btn-danger btn-icon btn-sm !h-9 !w-9" title={genre.count > 0 ? 'Remove this genre from its films before deleting it.' : 'Delete genre'} aria-label={`Delete ${genre.name}`}>
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function GenresPanel({ onChanged }: { onChanged: () => void }) {
  const { data, loading, error, reload } = useApi<{ genres: Genre[] }>('/admin/genres');
  const toast = useToast();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) return;
    setBusy(true);
    try {
      await apiPost('/admin/genres', { name: name.trim() });
      setName('');
      toast.success('Genre added', 'It is now available when editing films.');
      reload();
      onChanged();
    } catch (err) {
      toast.error('Could not add genre', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-xl font-extrabold text-white">Genres & categories</h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-400">Rename a genre and every linked film updates. Genres can be deleted once no film uses them.</p>
        </div>
      </div>

      <form onSubmit={add} className="card-surface mb-5 flex flex-col gap-2.5 p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <FolderPlus size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
          <input type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="New genre name, e.g. Documentary" className="field !pl-10" maxLength={40} aria-label="New genre name" />
        </div>
        <button type="submit" disabled={busy || name.trim().length < 2} className="btn btn-primary sm:min-w-[130px]">
          {busy ? <Spinner label="Adding genre" /> : <Plus size={16} aria-hidden="true" />} Add genre
        </button>
      </form>

      {loading && <div className="space-y-2.5">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="skeleton h-[74px] rounded-xl" />)}</div>}
      {!loading && Boolean(error) && <ErrorState title="Could not load genres" message={(error as Error).message} onRetry={reload} />}
      {!loading && !error && data && data.genres.length === 0 && <EmptyState icon={FolderPlus} title="No genres yet" description="Add your first genre above." />}
      {!loading && !error && data && data.genres.length > 0 && (
        <div className="space-y-2.5">
          {data.genres.map((genre) => <GenreRow key={`${genre.id}-${genre.name}`} genre={genre} onChanged={() => { reload(); onChanged(); }} />)}
        </div>
      )}
    </div>
  );
}

/* ============================== USERS ============================== */

interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: 'user' | 'admin';
  avatarColor: string;
  createdAt: string;
  watchlistCount: number;
  watchedCount: number;
}

export function UsersPanel({ onChanged }: { onChanged: () => void }) {
  const { data, loading, error, reload } = useApi<{ users: AdminUser[] }>('/admin/users');
  const { user: me } = useAuth();
  const toast = useToast();
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [roleBusy, setRoleBusy] = useState<number | null>(null);

  const changeRole = async (target: AdminUser, role: 'user' | 'admin') => {
    setRoleBusy(target.id);
    try {
      await apiPatch(`/admin/users/${target.id}`, { role });
      toast.success('Role updated', `${target.name} is now ${role === 'admin' ? 'an administrator' : 'a viewer'}.`);
      reload();
      onChanged();
    } catch (err) {
      toast.error('Could not update role', (err as Error).message);
    } finally {
      setRoleBusy(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await apiDelete(`/admin/users/${deleteTarget.id}`);
      toast.success('User deleted', `${deleteTarget.name}'s account and personal data were removed.`);
      setDeleteTarget(null);
      reload();
      onChanged();
    } catch (err) {
      toast.error('Could not delete user', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-extrabold text-white">Registered users</h2>
        <p className="mt-1 max-w-2xl text-sm text-neutral-400">Promote viewers to administrators or remove accounts. You cannot delete or demote yourself here.</p>
      </div>

      {loading && <div className="space-y-2.5">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="skeleton h-[82px] rounded-xl" />)}</div>}
      {!loading && Boolean(error) && <ErrorState title="Could not load users" message={(error as Error).message} onRetry={reload} />}
      {!loading && !error && data && (
        <div className="space-y-2.5">
          {data.users.map((person) => {
            const isSelf = person.id === me?.id;
            return (
              <div key={person.id} className="flex flex-col gap-4 rounded-xl border border-white/8 bg-white/3 p-4 lg:flex-row lg:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-xs font-extrabold text-white ring-2 ring-white/10" style={{ background: `linear-gradient(140deg, ${person.avatarColor}, ${person.avatarColor}88)` }} aria-hidden="true">
                    {person.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-white">
                      <span className="truncate">{person.name}</span>
                      {isSelf && <span className="rounded-md border border-white/12 bg-white/5 px-1.5 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider text-neutral-400">You</span>}
                    </p>
                    <p className="truncate text-xs text-neutral-400">{person.email}</p>
                    <p className="mt-1 text-[0.68rem] text-neutral-500">Joined {person.createdAt.slice(0, 10)} · {person.watchlistCount} saved · {person.watchedCount} watched</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor={`role-${person.id}`}>Role for {person.name}</label>
                  <select
                    id={`role-${person.id}`}
                    value={person.role}
                    disabled={isSelf || roleBusy === person.id}
                    onChange={(event) => changeRole(person, event.target.value as 'user' | 'admin')}
                    className="field !min-h-[2.3rem] !w-auto !py-1.5 !text-xs !font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <option value="user">Viewer</option>
                    <option value="admin">Administrator</option>
                  </select>
                  <button type="button" onClick={() => setDeleteTarget(person)} disabled={isSelf} className="btn btn-danger btn-sm" title={isSelf ? 'You cannot delete your own account here.' : 'Delete user'}>
                    <Trash2 size={14} aria-hidden="true" /> Delete
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this account?"
        message={deleteTarget ? `This permanently removes ${deleteTarget.name} (${deleteTarget.email}), along with their watchlist and watch history. This cannot be undone.` : ''}
        confirmLabel="Delete account"
        busy={busy}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

/* ============================== HOMEPAGE ============================== */

interface HomepageSettingsData {
  sections: Array<{ key: string; title: string; enabled: boolean; limit: number }>;
  genreCollections: string[];
  featuredIds: number[];
  movies: Array<{ id: number; title: string; posterUrl: string; year?: string; releaseDate?: string; rating: number | null }>;
  genres: string[];
}

const SECTION_HELP: Record<string, string> = {
  trending: 'Films flagged as trending, sorted by featured order then rating.',
  popular: 'Films flagged as popular, sorted by number of ratings.',
  recent: 'The newest additions to the catalogue, by date added.',
  top_rated: 'Films flagged as top rated, sorted by rating.',
};

export function HomepagePanel({ onChanged }: { onChanged: () => void }) {
  const { data, loading, error, reload } = useApi<HomepageSettingsData>('/admin/homepage');
  const toast = useToast();
  const [sections, setSections] = useState<HomepageSettingsData['sections']>([]);
  const [genreCollections, setGenreCollections] = useState<string[]>([]);
  const [featuredIds, setFeaturedIds] = useState<number[]>([]);
  const [addId, setAddId] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    setSections(data.sections);
    setGenreCollections(data.genreCollections);
    setFeaturedIds(data.featuredIds);
  }, [data]);

  if (loading) return <div className="space-y-3">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="skeleton h-24 rounded-2xl" />)}</div>;
  if (error || !data) return <ErrorState title="Could not load homepage settings" message={(error as Error)?.message || 'Please try again.'} onRetry={reload} />;

  const movieById = new Map(data.movies.map((movie) => [movie.id, movie]));
  const featuredMovies = featuredIds.map((id) => movieById.get(id)).filter(Boolean) as HomepageSettingsData['movies'];
  const availableMovies = data.movies.filter((movie) => !featuredIds.includes(movie.id));

  const updateSection = (key: string, patch: Partial<HomepageSettingsData['sections'][number]>) => {
    setSections((current) => current.map((section) => (section.key === key ? { ...section, ...patch } : section)));
  };

  const toggleGenre = (name: string) => {
    setGenreCollections((current) => {
      if (current.includes(name)) return current.filter((item) => item !== name);
      if (current.length >= 8) { toast.info('Up to 8 genre collections', 'Remove one before adding another.'); return current; }
      return [...current, name];
    });
  };

  const addFeatured = () => {
    const id = Number(addId);
    if (!id || featuredIds.includes(id)) return;
    if (featuredIds.length >= 6) { toast.info('Hero carousel is full', 'Remove a film before adding another.'); return; }
    setFeaturedIds((current) => [...current, id]);
    setAddId('');
  };

  const moveFeatured = (index: number, direction: -1 | 1) => {
    const next = index + direction;
    if (next < 0 || next >= featuredIds.length) return;
    setFeaturedIds((current) => {
      const copy = [...current];
      [copy[index], copy[next]] = [copy[next], copy[index]];
      return copy;
    });
  };

  const save = async () => {
    if (sections.some((section) => !section.title.trim())) { toast.error('Every section needs a title'); return; }
    setSaving(true);
    try {
      await apiPut('/admin/homepage', { sections, genreCollections, featuredIds });
      toast.success('Homepage updated', 'Your changes are live on the home page.');
      reload();
      onChanged();
    } catch (err) {
      toast.error('Could not save homepage settings', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-extrabold text-white">Homepage sections</h2>
        <p className="mt-1 max-w-2xl text-sm text-neutral-400">Turn sections on or off, rename them and control the hero carousel. Changes go live as soon as you save.</p>
      </div>

      <section className="card-surface mb-5 p-5" aria-label="Homepage sections">
        <h3 className="mb-4 text-sm font-extrabold uppercase tracking-wider text-neutral-300">Sections</h3>
        <div className="space-y-3">
          {sections.map((section) => (
            <div key={section.key} className={cn('rounded-xl border p-4 transition', section.enabled ? 'border-white/12 bg-white/4' : 'border-white/6 bg-white/2 opacity-70')}>
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <button
                  type="button"
                  role="switch"
                  aria-checked={section.enabled}
                  aria-label={`${section.enabled ? 'Hide' : 'Show'} ${section.key} section`}
                  onClick={() => updateSection(section.key, { enabled: !section.enabled })}
                  className={cn('relative h-6 w-11 shrink-0 rounded-full border transition', section.enabled ? 'border-brand bg-brand' : 'border-white/15 bg-white/10')}
                >
                  <span className={cn('absolute top-0.5 h-4.5 w-4.5 rounded-full bg-white shadow transition-all', section.enabled ? 'left-[22px]' : 'left-0.5')} style={{ width: 18, height: 18 }} />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white">{section.key.replace('_', ' ').replace(/^\w/, (c) => c.toUpperCase())}</p>
                  <p className="mt-0.5 text-xs text-neutral-500">{SECTION_HELP[section.key]}</p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <label className="flex items-center gap-2 text-xs font-semibold text-neutral-400">
                    <span className="w-10">Title</span>
                    <input type="text" value={section.title} onChange={(event) => updateSection(section.key, { title: event.target.value })} className="field !min-h-[2.3rem] !w-full !py-1.5 !text-xs sm:!w-48" maxLength={40} aria-label={`Title for ${section.key} section`} />
                  </label>
                  <label className="flex items-center gap-2 text-xs font-semibold text-neutral-400">
                    <span className="w-10">Items</span>
                    <input type="number" min={4} max={24} value={section.limit} onChange={(event) => updateSection(section.key, { limit: Math.max(4, Math.min(24, Number(event.target.value) || 12)) })} className="field !min-h-[2.3rem] !w-20 !py-1.5 !text-xs" aria-label={`Number of films in ${section.key} section`} />
                  </label>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="card-surface mb-5 p-5" aria-label="Genre collections">
        <div className="mb-1 flex items-center justify-between gap-3">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-neutral-300">Genre collections</h3>
          <span className="text-xs text-neutral-500">{genreCollections.length} / 8 selected</span>
        </div>
        <p className="mb-4 text-xs leading-relaxed text-neutral-500">Each selected genre gets its own carousel on the homepage. Only genres with films can render.</p>
        <div className="flex flex-wrap gap-2">
          {data.genres.map((genre) => {
            const active = genreCollections.includes(genre);
            return (
              <button key={genre} type="button" onClick={() => toggleGenre(genre)} aria-pressed={active} className={cn('chip', active && 'chip-active')}>
                {active && <Check size={13} aria-hidden="true" />} {genre}
              </button>
            );
          })}
          {data.genres.length === 0 && <p className="text-xs text-neutral-500">No genres available yet.</p>}
        </div>
      </section>

      <section className="card-surface mb-5 p-5" aria-label="Featured films">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold uppercase tracking-wider text-neutral-300">Hero carousel</h3>
          <span className="text-xs text-neutral-500">{featuredMovies.length} / 6 featured</span>
        </div>
        <p className="mb-4 text-xs leading-relaxed text-neutral-500">These films rotate in the large hero at the top of the homepage, in this order. If none are featured, the highest-rated films are shown instead.</p>

        {featuredMovies.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/12 p-5 text-center text-sm text-neutral-500">No featured films yet. Add one below.</div>
        ) : (
          <ol className="space-y-2">
            {featuredMovies.map((movie, index) => (
              <li key={movie.id} className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/3 p-2.5">
                <span className="w-5 text-center text-xs font-extrabold text-brand-soft">{index + 1}</span>
                <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-panel">
                  {movie.posterUrl ? <img src={movie.posterUrl} alt="" className="h-full w-full object-cover" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{movie.title}</p>
                  <p className="text-xs text-neutral-500">{getYear(movie.releaseDate) || '—'} · Rating {movie.rating ?? 'NR'}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => moveFeatured(index, -1)} disabled={index === 0} className="btn btn-ghost btn-icon btn-sm !h-8 !w-8" aria-label={`Move ${movie.title} up`}><ArrowUp size={14} /></button>
                  <button type="button" onClick={() => moveFeatured(index, 1)} disabled={index === featuredMovies.length - 1} className="btn btn-ghost btn-icon btn-sm !h-8 !w-8" aria-label={`Move ${movie.title} down`}><ArrowDown size={14} /></button>
                  <button type="button" onClick={() => setFeaturedIds((current) => current.filter((id) => id !== movie.id))} className="btn btn-ghost btn-icon btn-sm !h-8 !w-8 hover:!text-brand-soft" aria-label={`Remove ${movie.title} from the hero`}><X size={14} /></button>
                </div>
              </li>
            ))}
          </ol>
        )}

        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="featured-add">Add film to hero carousel</label>
          <select id="featured-add" value={addId} onChange={(event) => setAddId(event.target.value)} className="field flex-1 !text-sm" disabled={featuredMovies.length >= 6}>
            <option value="">{featuredMovies.length >= 6 ? 'Carousel is full — remove a film first' : 'Choose a film to feature…'}</option>
            {availableMovies.map((movie) => <option key={movie.id} value={movie.id}>{movie.title} ({getYear(movie.releaseDate) || '—'})</option>)}
          </select>
          <button type="button" onClick={addFeatured} disabled={!addId || featuredMovies.length >= 6} className="btn btn-outline"><Plus size={15} aria-hidden="true" /> Add to hero</button>
        </div>
      </section>

      <div className="flex justify-end">
        <button type="button" onClick={save} disabled={saving} className="btn btn-primary btn-lg">
          {saving ? <><Spinner label="Saving homepage" /> Saving…</> : <><Save size={17} aria-hidden="true" /> Save homepage</>}
        </button>
      </div>
    </div>
  );
}

/* ============================== TMDB ============================== */

interface TmdbStatus {
  configured: boolean;
  authMode: string | null;
  language: string;
}

interface SyncResult {
  total: number;
  imported: number;
  skipped: number;
  failed: number;
  errors: Array<{ title: string; message: string }>;
}

export function TmdbPanel({ onChanged, onGoToTab }: PanelProps) {
  const { data: status, loading: statusLoading, error: statusError, reload: reloadStatus } = useApi<TmdbStatus>('/admin/tmdb/status');
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TmdbSearchItem[] | null>(null);
  const [lastQuery, setLastQuery] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [importingId, setImportingId] = useState<number | null>(null);
  const [importedIds, setImportedIds] = useState<Set<number>>(new Set());
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);

  const search = async (rawQuery: string, targetPage = 1) => {
    const q = rawQuery.trim();
    if (!q) return;
    setSearching(true);
    setSearchError('');
    try {
      const data = await apiGet<{ results: TmdbSearchItem[]; page: number; totalPages: number; totalResults: number }>(`/admin/tmdb/search?q=${encodeURIComponent(q)}&page=${targetPage}`);
      setResults(data.results);
      setLastQuery(q);
      setPage(data.page);
      setTotalPages(data.totalPages);
      setTotalResults(data.totalResults);
    } catch (error) {
      setSearchError((error as Error).message || 'TMDB search failed.');
      setResults(null);
    } finally {
      setSearching(false);
    }
  };

  const importMovie = async (item: TmdbSearchItem) => {
    if (importingId) return;
    setImportingId(item.tmdbId);
    try {
      const data = await apiPost<{ movie: Movie }>('/admin/tmdb/import', { tmdbId: item.tmdbId });
      setImportedIds((current) => new Set(current).add(item.tmdbId));
      toast.success(`Imported ${data.movie.title}`, 'Add a licensed video URL in the Movies tab to make it streamable.');
      onChanged();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'ALREADY_EXISTS') {
        setImportedIds((current) => new Set(current).add(item.tmdbId));
        toast.info('Already in your catalogue', item.title);
      } else {
        toast.error('Import failed', (error as Error).message);
      }
    } finally {
      setImportingId(null);
    }
  };

  const runSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncResult(null);
    try {
      const result = await apiPost<SyncResult>('/admin/tmdb/sync');
      setSyncResult(result);
      if (result.imported > 0) toast.success(`Imported ${result.imported} ${result.imported === 1 ? 'title' : 'titles'} from TMDB`, `${result.skipped} already present · ${result.failed} failed`);
      else if (result.failed > 0) toast.error('TMDB sync finished with errors', `${result.failed} titles could not be imported.`);
      else toast.info('Everything is already up to date', `${result.skipped} titles were already in the catalogue.`);
      onChanged();
    } catch (error) {
      toast.error('TMDB sync failed', (error as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  if (statusLoading) return <div className="space-y-3"><div className="skeleton h-32 rounded-2xl" /><div className="skeleton h-20 rounded-2xl" /></div>;
  if (statusError || !status) return <ErrorState title="Could not check TMDB status" message={(statusError as Error)?.message || 'Please try again.'} onRetry={reloadStatus} />;

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-extrabold text-white">TMDB integration</h2>
        <p className="mt-1 max-w-2xl text-sm text-neutral-400">Pull real titles, descriptions, posters, backdrops, genres, cast, ratings and trailers straight from TMDB. Keys stay on the server and never reach the browser.</p>
      </div>

      {!status.configured ? (
        <div className="card-surface overflow-hidden">
          <div className="relative border-b border-white/8 bg-gradient-to-br from-brand/16 via-transparent to-transparent p-6 sm:p-8">
            <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/25 bg-amber-300/8 px-3 py-1.5 text-xs font-bold text-amber-200">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-300" aria-hidden="true" /> Not connected
            </span>
            <h3 className="mt-4 font-display text-3xl tracking-wide text-white sm:text-4xl">Connect TMDB in three steps</h3>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-neutral-400">No TMDB data is shown until a key is configured. CINOVA never invents movie metadata to fill the gap.</p>
          </div>
          <ol className="space-y-5 p-6 sm:p-8">
            <li className="flex gap-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-extrabold text-white">1</span>
              <div>
                <p className="text-sm font-bold text-white">Get a free API key</p>
                <p className="mt-1 text-sm leading-relaxed text-neutral-400">Create a TMDB account and request an API key (v3 auth) or a v4 read access token.</p>
                <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer noopener" className="btn btn-outline btn-sm mt-3">Open TMDB API settings <ExternalLink size={14} aria-hidden="true" /></a>
              </div>
            </li>
            <li className="flex gap-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-extrabold text-white">2</span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white">Add it to the server environment</p>
                <p className="mt-1 text-sm leading-relaxed text-neutral-400">Set one of these variables in <code className="rounded bg-white/8 px-1.5 py-0.5 text-xs">.env</code> or your hosting provider's secrets:</p>
                <pre className="mt-3 overflow-x-auto rounded-xl border border-white/8 bg-black/40 p-3.5 text-xs leading-relaxed text-neutral-300">{'TMDB_API_KEY=your_v3_key\n# or\nTMDB_ACCESS_TOKEN=your_v4_read_token\nTMDB_LANGUAGE=en-US'}</pre>
              </div>
            </li>
            <li className="flex gap-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-extrabold text-white">3</span>
              <div>
                <p className="text-sm font-bold text-white">Restart CINOVA</p>
                <p className="mt-1 text-sm leading-relaxed text-neutral-400">Reload this page. Search, one-click import and the trending/popular/top-rated sync will unlock automatically. The TV Shows page also uses this connection.</p>
              </div>
            </li>
          </ol>
        </div>
      ) : (
        <>
          <div className="card-surface mb-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-400/10 text-emerald-300"><Sparkles size={19} aria-hidden="true" /></span>
              <div>
                <p className="flex items-center gap-2 text-sm font-bold text-white">TMDB is connected <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" /></p>
                <p className="mt-0.5 text-xs text-neutral-400">Auth: {status.authMode === 'bearer' ? 'v4 read access token' : 'v3 API key'} · Language: {status.language}</p>
              </div>
            </div>
            <button type="button" onClick={runSync} disabled={syncing} className="btn btn-primary">
              {syncing ? <><Spinner label="Syncing TMDB" /> Syncing…</> : <><RefreshCw size={16} aria-hidden="true" /> Sync trending, popular & top rated</>}
            </button>
          </div>

          {syncResult && (
            <div className="mb-5 rounded-2xl border border-white/10 bg-white/4 p-4 sm:p-5" role="status">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-bold text-white">Last sync: {syncResult.imported} imported, {syncResult.skipped} already present, {syncResult.failed} failed</p>
                <button type="button" onClick={() => onGoToTab('movies')} className="btn btn-outline btn-sm">Open movies <Film size={14} aria-hidden="true" /></button>
              </div>
              {syncResult.imported > 0 && <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">Imported titles include metadata and trailers. They show “Trailer only” until you add a licensed video URL by editing each film in the Movies tab.</p>}
              {syncResult.errors.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-red-300">
                  {syncResult.errors.map((item, index) => <li key={index}>• {item.title}: {item.message}</li>)}
                </ul>
              )}
            </div>
          )}

          <form onSubmit={(event) => { event.preventDefault(); search(query, 1); }} className="card-surface mb-5 flex flex-col gap-2.5 p-4 sm:flex-row" role="search">
            <div className="relative flex-1">
              <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-500" aria-hidden="true" />
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search TMDB for a movie, e.g. Inception" className="field !pl-10" aria-label="Search TMDB for a movie" />
            </div>
            <button type="submit" disabled={searching || query.trim().length < 2} className="btn btn-primary sm:min-w-[130px]">
              {searching ? <Spinner label="Searching TMDB" /> : <Search size={16} aria-hidden="true" />} Search TMDB
            </button>
          </form>

          {searchError && <ErrorState title="TMDB search failed" message={searchError} onRetry={() => search(lastQuery || query, page)} />}

          {searching && <div className="space-y-2.5">{Array.from({ length: 3 }).map((_, index) => <div key={index} className="skeleton h-32 rounded-xl" />)}</div>}

          {!searching && !searchError && results && results.length === 0 && (
            <EmptyState icon={Search} title="No TMDB matches" description={`TMDB returned no movies for “${lastQuery}”. Try a different spelling or a shorter title.`} />
          )}

          {!searching && !searchError && results && results.length > 0 && (
            <div>
              <p className="mb-3 text-xs font-semibold text-neutral-500">{totalResults} TMDB {totalResults === 1 ? 'result' : 'results'} for “{lastQuery}” · page {page} of {Math.max(totalPages, 1)}</p>
              <div className="space-y-2.5">
                {results.map((item) => {
                  const already = importedIds.has(item.tmdbId);
                  return (
                    <div key={item.tmdbId} className="flex flex-col gap-4 rounded-xl border border-white/8 bg-white/3 p-3.5 sm:flex-row">
                      <div className="h-[126px] w-[84px] shrink-0 self-start overflow-hidden rounded-lg border border-white/8 bg-panel">
                        {item.posterUrl ? <img src={item.posterUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : <div className="flex h-full items-center justify-center text-xs text-neutral-600">No poster</div>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <h3 className="text-base font-extrabold text-white">{item.title}</h3>
                          <span className="text-xs font-semibold text-neutral-400">{getYear(item.releaseDate) || '—'}</span>
                          {item.rating ? <span className="text-xs font-bold text-amber-300">★ {item.rating.toFixed(1)}</span> : null}
                          {item.voteCount ? <span className="text-xs text-neutral-500">{formatCount(item.voteCount)} votes</span> : null}
                        </div>
                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-neutral-400">{item.overview || 'No overview available from TMDB.'}</p>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => importMovie(item)} disabled={importingId !== null || already} className={cn('btn btn-sm', already ? 'btn-outline !border-emerald-400/30 !text-emerald-300' : 'btn-primary')}>
                            {importingId === item.tmdbId ? <><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Importing…</> : already ? <><Check size={14} aria-hidden="true" /> In catalogue</> : <><Plus size={14} aria-hidden="true" /> Import</>}
                          </button>
                          <span className="text-[0.68rem] text-neutral-500">TMDB ID {item.tmdbId}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {totalPages > 1 && (
                <div className="mt-5 flex items-center justify-center gap-3">
                  <button type="button" onClick={() => search(lastQuery, page - 1)} disabled={page <= 1 || searching} className="btn btn-outline btn-sm">Previous</button>
                  <span className="text-xs font-semibold text-neutral-400">Page {page} of {totalPages}</span>
                  <button type="button" onClick={() => search(lastQuery, page + 1)} disabled={page >= totalPages || searching} className="btn btn-outline btn-sm">Next</button>
                </div>
              )}
            </div>
          )}

          {!searching && !searchError && !results && (
            <div className="card-surface p-6 text-center">
              <p className="text-sm font-bold text-white">Search TMDB to add a film</p>
              <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-neutral-400">Imported films arrive with title, synopsis, release date, runtime, genres, director, cast, rating, poster, backdrop and trailer. You add the authorised video URL yourself, so CINOVA never streams unlicensed content.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
