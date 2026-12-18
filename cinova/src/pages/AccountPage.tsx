import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bookmark, CalendarDays, Check, Clock, Film, History, Mail, Play, Save, ShieldCheck, Trash2, UserRound, X,
} from 'lucide-react';
import { ConfirmDialog } from '../components/Modal';
import { EmptyState, ErrorState, PageLoader, Spinner } from '../components/Common';
import { GridSkeleton } from '../components/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, apiDelete, apiGet, apiPatch } from '../lib/api';
import { useDocumentMeta } from '../lib/hooks';
import { cn, formatDate, formatShortDate, formatTime, progressPercent } from '../lib/utils';
import type { Movie } from '../types';

const TABS = [
  { key: 'profile', label: 'Profile & settings', icon: UserRound },
  { key: 'security', label: 'Security', icon: ShieldCheck },
  { key: 'history', label: 'Watch history', icon: History },
] as const;

const COLORS = ['#E50924', '#7C3AED', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#F4F4F5', '#64748B'];

export default function AccountPage() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const tab = TABS.some((item) => item.key === rawTab) ? (rawTab as string) : 'profile';

  const [name, setName] = useState(user?.name || '');
  const [avatarColor, setAvatarColor] = useState(user?.avatarColor || '#E50924');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [profileError, setProfileError] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [securityBusy, setSecurityBusy] = useState(false);
  const [securityErrors, setSecurityErrors] = useState<Record<string, string>>({});
  const [securityError, setSecurityError] = useState('');

  const [history, setHistory] = useState<Movie[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<unknown>(null);
  const [historyNonce, setHistoryNonce] = useState(0);
  const [watchlistCount, setWatchlistCount] = useState<number | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  useDocumentMeta({ title: 'Your account | CINOVA', description: 'Manage your CINOVA profile, password and watch history.' });

  useEffect(() => {
    if (user) {
      setName(user.name);
      setAvatarColor(user.avatarColor);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    setHistoryLoading(true);
    setHistoryError(null);
    apiGet<{ items: Movie[] }>('/me/history', controller.signal)
      .then((data) => setHistory(data.items))
      .catch((error) => {
        if ((error as Error).name !== 'AbortError') setHistoryError(error);
      })
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false);
      });
    return () => controller.abort();
  }, [user, historyNonce]);

  useEffect(() => {
    if (!user) return;
    apiGet<{ items: Movie[] }>('/me/watchlist')
      .then((data) => setWatchlistCount(data.items.length))
      .catch(() => undefined);
  }, [user]);

  if (!user) return <div className="pt-24"><PageLoader /></div>;

  const changeTab = (key: string) => {
    const next = new URLSearchParams(searchParams);
    if (key === 'profile') next.delete('tab');
    else next.set('tab', key);
    setSearchParams(next, { replace: true });
  };

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileError('');
    const errors: Record<string, string> = {};
    if (name.trim().length < 2) errors.name = 'Enter your full name.';
    setProfileErrors(errors);
    if (Object.keys(errors).length) return;
    setProfileBusy(true);
    try {
      const data = await apiPatch<{ user: typeof user }>('/account', { name: name.trim(), avatarColor });
      setUser(data.user);
      toast.success('Profile updated', 'Your changes are live.');
    } catch (error) {
      if (error instanceof ApiError) {
        setProfileError(error.message);
        if (error.fields) setProfileErrors(error.fields);
      } else setProfileError('Could not update your profile.');
    } finally {
      setProfileBusy(false);
    }
  };

  const savePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setSecurityError('');
    const errors: Record<string, string> = {};
    if (!currentPassword) errors.currentPassword = 'Enter your current password.';
    if (newPassword.length < 8) errors.newPassword = 'New password must be at least 8 characters.';
    else if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) errors.newPassword = 'Use at least one letter and one number.';
    if (confirmPassword !== newPassword) errors.confirmPassword = 'Passwords do not match.';
    setSecurityErrors(errors);
    if (Object.keys(errors).length) return;
    setSecurityBusy(true);
    try {
      const data = await apiPatch<{ message: string }>('/account/password', { currentPassword, newPassword });
      toast.success('Password changed', data.message || 'Other devices have been signed out.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setSecurityErrors({});
    } catch (error) {
      if (error instanceof ApiError) {
        setSecurityError(error.message);
        if (error.fields) setSecurityErrors(error.fields);
      } else setSecurityError('Could not update your password.');
    } finally {
      setSecurityBusy(false);
    }
  };

  const removeHistoryItem = async (movieId: number) => {
    try {
      await apiDelete(`/me/history/${movieId}`);
      setHistory((current) => current.filter((movie) => movie.id !== movieId));
      toast.success('Removed from watch history');
    } catch (error) {
      toast.error('Could not remove that entry', (error as Error).message);
    }
  };

  const clearHistory = async () => {
    setClearing(true);
    try {
      await apiDelete('/me/history');
      setHistory([]);
      setClearOpen(false);
      toast.success('Watch history cleared');
    } catch (error) {
      toast.error('Could not clear history', (error as Error).message);
    } finally {
      setClearing(false);
    }
  };

  const finishedCount = history.filter((movie) => movie.progress?.completed).length;

  return (
    <div className="page-enter">
      <section className="relative overflow-hidden border-b border-white/8 pb-8 pt-[104px] sm:pt-[122px]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(229,9,36,0.22),transparent_58%)]" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-16 top-0 h-72 w-72 rounded-full bg-brand/10 blur-3xl" aria-hidden="true" />
        <div className="container-cine relative">
          <p className="eyebrow text-brand-soft">Your account</p>
          <div className="mt-4 flex flex-col gap-5 sm:flex-row sm:items-center">
            <span
              className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl text-2xl font-extrabold text-white shadow-[0_18px_40px_-16px_rgba(0,0,0,0.9)] ring-2 ring-white/15"
              style={{ background: `linear-gradient(140deg, ${user.avatarColor}, ${user.avatarColor}88)` }}
              aria-hidden="true"
            >
              {user.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('')}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-[clamp(2.4rem,5vw,3.8rem)] leading-none text-white">{user.name}</h1>
                {user.role === 'admin' && <span className="rounded-md border border-brand/35 bg-brand/12 px-2 py-1 text-[0.62rem] font-bold uppercase tracking-wider text-brand-soft">Administrator</span>}
              </div>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-neutral-400">
                <span className="inline-flex items-center gap-1.5"><Mail size={14} aria-hidden="true" /> {user.email}</span>
                <span className="inline-flex items-center gap-1.5"><CalendarDays size={14} aria-hidden="true" /> Member since {formatDate(user.createdAt.slice(0, 10))}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="container-cine pb-16 pt-7">
        <div className="no-scrollbar -mx-1 mb-7 flex gap-2 overflow-x-auto px-1" role="tablist" aria-label="Account sections">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => changeTab(item.key)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm font-semibold transition',
                  active ? 'border-brand bg-brand text-white shadow-[0_10px_24px_-12px_rgba(229,9,36,0.9)]' : 'border-white/10 bg-white/4 text-neutral-300 hover:border-white/25 hover:text-white',
                )}
              >
                <Icon size={15} aria-hidden="true" /> {item.label}
                {item.key === 'history' && history.length > 0 && <span className={cn('rounded-full px-1.5 py-0.5 text-[0.65rem] font-extrabold', active ? 'bg-black/25 text-white' : 'bg-white/10 text-neutral-300')}>{history.length}</span>}
              </button>
            );
          })}
        </div>

        {tab === 'profile' && (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <form onSubmit={saveProfile} className="card-surface p-5 sm:p-7" noValidate>
              <h2 className="text-xl font-extrabold text-white">Profile details</h2>
              <p className="mt-1.5 text-sm text-neutral-400">This is how you appear across CINOVA.</p>
              {profileError && <div className="mt-5 rounded-xl border border-brand/35 bg-brand/10 px-3.5 py-3 text-sm text-red-200" role="alert">{profileError}</div>}
              <div className="mt-6 space-y-5">
                <div>
                  <label htmlFor="account-name" className="field-label">Display name</label>
                  <input id="account-name" type="text" value={name} onChange={(event) => setName(event.target.value)} className={`field ${profileErrors.name ? '!border-brand' : ''}`} autoComplete="name" aria-invalid={Boolean(profileErrors.name)} />
                  {profileErrors.name && <p className="mt-1.5 text-xs font-medium text-brand-soft">{profileErrors.name}</p>}
                </div>
                <div>
                  <label htmlFor="account-email" className="field-label">Email address</label>
                  <input id="account-email" type="email" value={user.email} readOnly disabled className="field !cursor-not-allowed opacity-60" />
                  <p className="mt-1.5 text-xs text-neutral-500">Your email is used to sign in and cannot be changed here.</p>
                </div>
                <div>
                  <p className="field-label">Avatar colour</p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {COLORS.map((color) => (
                      <button
                        key={color}
                        type="button"
                        onClick={() => setAvatarColor(color)}
                        className={cn('h-9 w-9 rounded-full border-2 transition', avatarColor.toLowerCase() === color.toLowerCase() ? 'border-white scale-110 shadow-lg' : 'border-transparent opacity-80 hover:opacity-100')}
                        style={{ backgroundColor: color }}
                        aria-label={`Choose avatar colour ${color}`}
                        aria-pressed={avatarColor.toLowerCase() === color.toLowerCase()}
                      >
                        {avatarColor.toLowerCase() === color.toLowerCase() && <Check size={16} className="mx-auto text-white drop-shadow" aria-hidden="true" />}
                      </button>
                    ))}
                    <label className="relative inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-white/12 bg-white/4 px-3 text-xs font-semibold text-neutral-300 transition hover:border-white/25 hover:text-white">
                      Custom
                      <input type="color" value={avatarColor} onChange={(event) => setAvatarColor(event.target.value)} className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0" aria-label="Choose a custom avatar colour" />
                    </label>
                  </div>
                </div>
              </div>
              <div className="mt-7 flex justify-end">
                <button type="submit" disabled={profileBusy} className="btn btn-primary">
                  {profileBusy ? <><Spinner label="Saving profile" /> Saving…</> : <><Save size={16} aria-hidden="true" /> Save changes</>}
                </button>
              </div>
            </form>

            <aside className="space-y-4">
              <div className="card-surface p-5">
                <p className="eyebrow mb-4 text-neutral-500">At a glance</p>
                <dl className="space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-sm text-neutral-400"><Bookmark size={15} className="text-brand-soft" aria-hidden="true" /> In My List</dt>
                    <dd className="text-sm font-extrabold text-white">{watchlistCount === null ? '—' : watchlistCount}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-sm text-neutral-400"><History size={15} className="text-brand-soft" aria-hidden="true" /> Films watched</dt>
                    <dd className="text-sm font-extrabold text-white">{historyLoading ? '—' : finishedCount}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-sm text-neutral-400"><Film size={15} className="text-brand-soft" aria-hidden="true" /> In progress</dt>
                    <dd className="text-sm font-extrabold text-white">{historyLoading ? '—' : history.filter((movie) => !movie.progress?.completed).length}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-sm text-neutral-400"><ShieldCheck size={15} className="text-brand-soft" aria-hidden="true" /> Account role</dt>
                    <dd className="text-sm font-extrabold capitalize text-white">{user.role}</dd>
                  </div>
                </dl>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/my-list" className="btn btn-outline btn-sm flex-1"><Bookmark size={15} aria-hidden="true" /> My List</Link>
                <button type="button" onClick={() => changeTab('history')} className="btn btn-outline btn-sm flex-1"><History size={15} aria-hidden="true" /> History</button>
              </div>
            </aside>
          </div>
        )}

        {tab === 'security' && (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <form onSubmit={savePassword} className="card-surface p-5 sm:p-7" noValidate>
              <h2 className="text-xl font-extrabold text-white">Change password</h2>
              <p className="mt-1.5 text-sm text-neutral-400">Use at least 8 characters with a letter and a number. Changing your password signs out other devices.</p>
              {securityError && <div className="mt-5 rounded-xl border border-brand/35 bg-brand/10 px-3.5 py-3 text-sm text-red-200" role="alert">{securityError}</div>}
              <div className="mt-6 max-w-lg space-y-5">
                <div>
                  <label htmlFor="current-password" className="field-label">Current password</label>
                  <input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} className={`field ${securityErrors.currentPassword ? '!border-brand' : ''}`} aria-invalid={Boolean(securityErrors.currentPassword)} />
                  {securityErrors.currentPassword && <p className="mt-1.5 text-xs font-medium text-brand-soft">{securityErrors.currentPassword}</p>}
                </div>
                <div>
                  <label htmlFor="new-password" className="field-label">New password</label>
                  <input id="new-password" type="password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={`field ${securityErrors.newPassword ? '!border-brand' : ''}`} aria-invalid={Boolean(securityErrors.newPassword)} />
                  {securityErrors.newPassword && <p className="mt-1.5 text-xs font-medium text-brand-soft">{securityErrors.newPassword}</p>}
                </div>
                <div>
                  <label htmlFor="confirm-password" className="field-label">Confirm new password</label>
                  <input id="confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={`field ${securityErrors.confirmPassword ? '!border-brand' : ''}`} aria-invalid={Boolean(securityErrors.confirmPassword)} />
                  {securityErrors.confirmPassword && <p className="mt-1.5 text-xs font-medium text-brand-soft">{securityErrors.confirmPassword}</p>}
                </div>
              </div>
              <div className="mt-7 flex justify-end">
                <button type="submit" disabled={securityBusy} className="btn btn-primary">
                  {securityBusy ? <><Spinner label="Updating password" /> Updating…</> : <><ShieldCheck size={16} aria-hidden="true" /> Update password</>}
                </button>
              </div>
            </form>
            <aside className="card-surface h-fit p-5">
              <p className="eyebrow mb-3 text-neutral-500">How CINOVA protects you</p>
              <ul className="space-y-3 text-sm leading-relaxed text-neutral-400">
                <li className="flex gap-2.5"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" /> Passwords are hashed with bcrypt and never stored in plain text.</li>
                <li className="flex gap-2.5"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" /> Sessions use secure, HTTP-only cookies with CSRF protection.</li>
                <li className="flex gap-2.5"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-emerald-400" aria-hidden="true" /> Sign-in attempts are rate-limited against guessing.</li>
              </ul>
            </aside>
          </div>
        )}

        {tab === 'history' && (
          <div>
            <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h2 className="text-xl font-extrabold text-white">Recently watched</h2>
                <p className="mt-1 text-sm text-neutral-400">Your place is saved automatically. Resume any film from where you stopped.</p>
              </div>
              {history.length > 0 && (
                <button type="button" onClick={() => setClearOpen(true)} className="btn btn-danger btn-sm w-fit"><Trash2 size={14} aria-hidden="true" /> Clear history</button>
              )}
            </div>

            {historyLoading && (
              <div className="space-y-3">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="flex items-center gap-4 rounded-2xl border border-white/8 bg-white/3 p-3.5">
                    <div className="skeleton h-[96px] w-16 rounded-lg" />
                    <div className="flex-1"><div className="skeleton h-5 w-1/2" /><div className="skeleton mt-2 h-3 w-1/3" /><div className="skeleton mt-3 h-2 w-2/3" /></div>
                  </div>
                ))}
              </div>
            )}

            {!historyLoading && Boolean(historyError) && (
              <ErrorState title="Could not load your history" message={(historyError as Error).message || 'Please try again.'} onRetry={() => setHistoryNonce((value) => value + 1)} />
            )}

            {!historyLoading && !historyError && history.length === 0 && (
              <EmptyState
                icon={Clock}
                title="No watch history yet"
                description="Start a film and CINOVA will remember your place. Your progress and recently watched titles appear here."
                action={<Link to="/movies" className="btn btn-primary"><Play size={16} aria-hidden="true" /> Find a film to watch</Link>}
              />
            )}

            {!historyLoading && !historyError && history.length > 0 && (
              <div className="space-y-3">
                {history.map((movie) => {
                  const p = movie.progress;
                  const pct = progressPercent(p?.seconds, p?.duration);
                  return (
                    <article key={movie.id} className="flex flex-col gap-4 rounded-2xl border border-white/8 bg-white/3 p-3.5 transition hover:border-white/15 sm:flex-row sm:items-center">
                      <Link to={`/movie/${movie.slug}`} className="block h-[110px] w-[74px] shrink-0 overflow-hidden rounded-lg border border-white/8 bg-panel sm:h-[102px] sm:w-[68px]">
                        {movie.posterUrl ? <img src={movie.posterUrl} alt="" className="h-full w-full object-cover" loading="lazy" /> : null}
                      </Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link to={`/movie/${movie.slug}`} className="text-base font-extrabold text-white transition hover:text-brand-soft">{movie.title}</Link>
                          {p?.completed ? (
                            <span className="rounded-md border border-emerald-400/25 bg-emerald-400/10 px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-emerald-300">Finished</span>
                          ) : p && p.seconds > 0 ? (
                            <span className="rounded-md border border-brand/30 bg-brand/10 px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider text-brand-soft">In progress</span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-neutral-400">
                          {p?.updatedAt ? `Last watched ${formatShortDate(p.updatedAt.slice(0, 10))}` : 'Recently watched'}
                          {p && p.duration > 0 ? ` · ${p.completed ? 'Completed' : `${formatTime(p.seconds)} of ${formatTime(p.duration)}`}` : ''}
                        </p>
                        {p && p.duration > 0 && (
                          <div className="mt-3 h-1.5 w-full max-w-md overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                            <div className={cn('h-full rounded-full', p.completed ? 'bg-emerald-400' : 'bg-brand')} style={{ width: `${p.completed ? 100 : pct}%` }} />
                          </div>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {movie.streamable ? (
                          <Link to={`/watch/${movie.slug}`} className="btn btn-primary btn-sm">
                            <Play size={14} className="fill-current" aria-hidden="true" /> {p?.completed ? 'Watch again' : p && p.seconds > 5 ? 'Resume' : 'Watch'}
                          </Link>
                        ) : (
                          <Link to={`/movie/${movie.slug}`} className="btn btn-outline btn-sm">Details</Link>
                        )}
                        <button type="button" onClick={() => removeHistoryItem(movie.id)} className="btn btn-ghost btn-icon btn-sm !h-9 !w-9 !rounded-full" aria-label={`Remove ${movie.title} from watch history`} title="Remove from history">
                          <X size={15} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={clearOpen}
        title="Clear watch history?"
        message="This removes every film from your recently watched list and resets Continue Watching. Your My List is not affected."
        confirmLabel="Clear history"
        busy={clearing}
        onCancel={() => setClearOpen(false)}
        onConfirm={clearHistory}
      />
    </div>
  );
}
