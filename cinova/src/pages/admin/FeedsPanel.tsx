import { useState } from 'react';
import { Check, Clock, Film, Loader2, RefreshCw, Sparkles, Trash2 } from 'lucide-react';
import { ErrorState } from '../../components/Common';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiDelete, apiPost } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { cn, formatRuntime, getYear } from '../../lib/utils';

interface FeedJobStatus {
  running: boolean;
  lastRunAt: string | null;
  nextRunAt: string;
  durationMs: number | null;
  staged: number;
  skipped: number;
  failed: number;
  added: string[];
  errors: Array<{ title: string; message: string }>;
  error: string | null;
  configured?: boolean;
}

interface FeedStatus {
  enabled: boolean;
  intervalHours: number;
  tmdbConfigured: boolean;
  pending: number;
  archive: FeedJobStatus;
  tmdb: FeedJobStatus;
}

interface PendingMovie {
  id: number;
  source: string;
  sourceKey: string;
  title: string;
  createdAt: string;
  movie: {
    title: string;
    overview: string;
    releaseDate: string;
    runtime: number | null;
    genres: string[];
    posterUrl: string;
    videoUrl: string;
    trailerUrl: string;
    license: string;
    rating: number | null;
    language: string;
  } | null;
}

interface PendingList {
  items: PendingMovie[];
  total: number;
}

interface FeedsPanelProps {
  onChanged: () => void;
  onGoToTab: (tab: string) => void;
}

function when(value?: string | null): string {
  if (!value) return 'Not run yet';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function JobCard({
  title,
  description,
  icon,
  badge,
  badgeTone,
  job,
  busy,
  disabledReason,
  actionLabel,
  onRun,
  footer,
}: {
  title: string;
  description: string;
  icon: 'archive' | 'tmdb';
  badge: string;
  badgeTone: 'green' | 'amber' | 'muted';
  job: FeedJobStatus;
  busy: boolean;
  disabledReason?: string;
  actionLabel: string;
  onRun: () => void;
  footer?: React.ReactNode;
}) {
  const tones = {
    green: 'border-emerald-400/25 bg-emerald-400/8 text-emerald-300',
    amber: 'border-amber-300/25 bg-amber-300/8 text-amber-200',
    muted: 'border-white/12 bg-white/5 text-neutral-400',
  };
  const isRunning = job.running || busy;
  return (
    <section className="card-surface flex flex-col p-5" aria-label={title}>
      <div className="flex items-start gap-3">
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border', icon === 'archive' ? 'border-brand/25 bg-brand/10 text-brand-soft' : 'border-violet-400/25 bg-violet-400/10 text-violet-300')}>
          {icon === 'archive' ? <Film size={19} aria-hidden="true" /> : <Sparkles size={19} aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-extrabold text-white">{title}</h3>
            <span className={cn('rounded-full border px-2 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider', tones[badgeTone])}>{badge}</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-neutral-400">{description}</p>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-white/8 bg-white/3 p-3.5 text-xs">
        <div>
          <dt className="flex items-center gap-1.5 text-[0.62rem] font-bold uppercase tracking-wider text-neutral-500"><Clock size={11} aria-hidden="true" /> Last run</dt>
          <dd className="mt-1 font-semibold text-neutral-200">{when(job.lastRunAt)}</dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 text-[0.62rem] font-bold uppercase tracking-wider text-neutral-500"><Clock size={11} aria-hidden="true" /> Next check</dt>
          <dd className="mt-1 font-semibold text-neutral-200">{when(job.nextRunAt)}</dd>
        </div>
      </dl>

      {job.lastRunAt && !job.error && (
        <p className="mt-3 text-xs text-neutral-400" role="status">
          Last run: <strong className="text-neutral-200">{job.staged} waiting for approval</strong> · {job.skipped} skipped · {job.failed} failed
        </p>
      )}

      {job.added.length > 0 && !job.error && (
        <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">Sent for approval: {job.added.slice(0, 5).join(', ')}{job.added.length > 5 ? '…' : ''}</p>
      )}

      {job.error && (
        <p className="mt-3 rounded-lg border border-brand/30 bg-brand/8 px-3 py-2 text-xs leading-relaxed text-red-200" role="alert">{job.error}</p>
      )}

      {job.errors.length > 0 && (
        <ul className="mt-2 space-y-1 text-[0.68rem] text-red-300">
          {job.errors.slice(0, 3).map((item, index) => <li key={index}>• {item.title}: {item.message}</li>)}
        </ul>
      )}

      {footer}

      <div className="mt-4 flex flex-1 items-end">
        {disabledReason ? (
          <p className="text-xs leading-relaxed text-amber-200/90">{disabledReason}</p>
        ) : (
          <button type="button" onClick={onRun} disabled={isRunning} className="btn btn-primary btn-sm w-full sm:w-auto">
            {isRunning ? <><Loader2 size={14} className="animate-spin" aria-hidden="true" /> Updating…</> : <><RefreshCw size={14} aria-hidden="true" /> {actionLabel}</>}
          </button>
        )}
      </div>
    </section>
  );
}

function PendingRow({
  item,
  busy,
  onApprove,
  onReject,
}: {
  item: PendingMovie;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  const movie = item.movie;
  const streamable = Boolean(movie?.videoUrl);
  return (
    <li className="flex flex-col gap-4 rounded-xl border border-white/8 bg-white/3 p-3.5 sm:flex-row">
      <div className="h-[126px] w-[84px] shrink-0 self-start overflow-hidden rounded-lg border border-white/8 bg-panel">
        {movie?.posterUrl ? (
          <img src={movie.posterUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-neutral-600">No poster</div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h3 className="text-base font-extrabold text-white">{movie?.title || item.title}</h3>
          <span className={cn('rounded-full border px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider', item.source === 'tmdb' ? 'border-violet-400/25 bg-violet-400/10 text-violet-300' : 'border-brand/25 bg-brand/10 text-brand-soft')}>
            {item.source === 'tmdb' ? 'TMDB' : 'Internet Archive'}
          </span>
          <span className={cn('rounded-full border px-2 py-0.5 text-[0.6rem] font-bold uppercase tracking-wider', streamable ? 'border-emerald-400/25 bg-emerald-400/8 text-emerald-300' : 'border-amber-300/25 bg-amber-300/8 text-amber-200')}>
            {streamable ? 'Full film' : 'Trailer only'}
          </span>
        </div>
        <p className="mt-1.5 text-xs font-semibold text-neutral-400">
          {[getYear(movie?.releaseDate), formatRuntime(movie?.runtime), (movie?.genres || []).join(' · ')].filter(Boolean).join('  •  ') || 'Details not listed'}
          {movie?.rating ? `  •  ★ ${movie.rating.toFixed(1)}` : ''}
        </p>
        {movie?.license && <p className="mt-1 text-[0.68rem] text-neutral-500">{movie.license}</p>}
        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-neutral-400">{movie?.overview || 'No synopsis available.'}</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={onApprove} disabled={busy} className="btn btn-primary btn-sm">
            {busy ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Check size={14} aria-hidden="true" />} Approve & add
          </button>
          <button type="button" onClick={onReject} disabled={busy} className="btn btn-outline btn-sm">
            <Trash2 size={14} aria-hidden="true" /> Reject
          </button>
        </div>
      </div>
    </li>
  );
}

export function FeedsPanel({ onChanged, onGoToTab }: FeedsPanelProps) {
  const { data: status, loading, error, reload } = useApi<FeedStatus>('/admin/feeds/status');
  const pendingApi = useApi<PendingList>('/admin/feeds/pending');
  const toast = useToast();
  const [busy, setBusy] = useState<'archive' | 'tmdb' | null>(null);
  const [busyRow, setBusyRow] = useState<number | 'all' | null>(null);

  const refreshAll = () => {
    reload();
    pendingApi.reload();
    onChanged();
  };

  const run = async (job: 'archive' | 'tmdb') => {
    if (busy) return;
    setBusy(job);
    try {
      const data = await apiPost<Record<string, { staged: number; skipped: number; failed: number }>>('/admin/feeds/run', { job });
      const result = data[job];
      if (result?.staged) {
        toast.success(`${result.staged} ${result.staged === 1 ? 'film is' : 'films are'} waiting for your approval`, 'Review the list below before they go live.');
      } else if (result?.failed) {
        toast.error('Update finished with errors', `${result.failed} titles could not be checked.`);
      } else {
        toast.info('Nothing new to add', 'Everything available is already in the catalogue or waiting for approval.');
      }
      refreshAll();
    } catch (err) {
      toast.error('Update failed', (err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const approve = async (item: PendingMovie) => {
    if (busyRow !== null) return;
    setBusyRow(item.id);
    try {
      await apiPost(`/admin/feeds/pending/${item.id}/approve`, {});
      toast.success('Film added to the catalogue', item.movie?.title || item.title);
      refreshAll();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'ALREADY_EXISTS') toast.info('Already in the catalogue', item.movie?.title || item.title);
      else toast.error('Could not add the film', (err as Error).message);
      refreshAll();
    } finally {
      setBusyRow(null);
    }
  };

  const reject = async (item: PendingMovie) => {
    if (busyRow !== null) return;
    setBusyRow(item.id);
    try {
      await apiDelete(`/admin/feeds/pending/${item.id}`);
      toast.success('Removed from the queue', item.movie?.title || item.title);
      refreshAll();
    } catch (err) {
      toast.error('Could not remove the film', (err as Error).message);
      refreshAll();
    } finally {
      setBusyRow(null);
    }
  };

  const approveAll = async () => {
    if (busyRow !== null) return;
    setBusyRow('all');
    try {
      const result = await apiPost<{ approved: number; skipped: number }>('/admin/feeds/pending/approve-all', {});
      if (result.approved > 0) toast.success(`${result.approved} ${result.approved === 1 ? 'film' : 'films'} added to the catalogue`, result.skipped ? `${result.skipped} skipped as duplicates or damage.` : 'They are live on the site now.');
      else toast.info('Nothing was added', 'The waiting films were duplicates or could not be added.');
      refreshAll();
    } catch (err) {
      toast.error('Could not approve the list', (err as Error).message);
    } finally {
      setBusyRow(null);
    }
  };

  if (loading && !status) return <div className="space-y-3"><div className="skeleton h-32 rounded-2xl" /><div className="skeleton h-64 rounded-2xl" /></div>;
  if (!status) return <ErrorState title="Could not load update status" message={(error as Error)?.message || 'Please try again.'} onRetry={reload} />;

  const pendingItems = pendingApi.data?.items || [];

  return (
    <div>
      <div className="mb-6">
        <h2 className="text-xl font-extrabold text-white">Automatic updates</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-neutral-400">
          Two jobs run on the server every {status.intervalHours} {status.intervalHours === 1 ? 'hour' : 'hours'} to find new films. Nothing goes live until you approve it. You can also run either job now.
        </p>
      </div>

      {!status.enabled && (
        <div className="mb-5 rounded-xl border border-amber-300/25 bg-amber-300/8 px-4 py-3 text-xs leading-relaxed text-amber-100/90" role="status">
          Automatic updates are turned off on this server (<code className="rounded bg-white/8 px-1.5 py-0.5">AUTO_FEED=false</code>). You can still run updates by hand below.
        </div>
      )}

      {pendingItems.length > 0 && (
        <section className="mb-5 rounded-2xl border border-brand/30 bg-brand/[0.06] p-4 sm:p-5" aria-label="Films waiting for approval">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-base font-extrabold text-white">
                Waiting for your approval
                <span className="rounded-full bg-brand px-2 py-0.5 text-[0.65rem] font-bold text-white">{pendingItems.length}</span>
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-neutral-400">These films were found automatically. They are not in the live catalogue until you approve them.</p>
            </div>
            <button type="button" onClick={approveAll} disabled={busyRow !== null} className="btn btn-outline btn-sm">
              {busyRow === 'all' ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Check size={14} aria-hidden="true" />} Approve all
            </button>
          </div>
          {Boolean(pendingApi.error) && <p className="mt-2 text-xs text-red-300">Could not refresh the waiting list. <button type="button" onClick={pendingApi.reload} className="font-bold underline">Try again</button></p>}
          <ul className="mt-3 space-y-2.5">
            {pendingItems.map((item) => (
              <PendingRow
                key={item.id}
                item={item}
                busy={busyRow !== null}
                onApprove={() => approve(item)}
                onReject={() => reject(item)}
              />
            ))}
          </ul>
        </section>
      )}

      {pendingApi.loading && !pendingApi.data && <div className="mb-5 skeleton h-24 rounded-2xl" />}

      <div className="grid gap-5 xl:grid-cols-2">
        <JobCard
          title="Free films from Internet Archive"
          description="Checks Internet Archive for public-domain and Creative Commons feature films. Approved films arrive with the full film video, poster, synopsis, cast and licence."
          icon="archive"
          badge={status.enabled ? 'Daily · on' : 'Automatic off'}
          badgeTone={status.enabled ? 'green' : 'muted'}
          job={status.archive}
          busy={busy !== null}
          actionLabel="Find new archive films"
          onRun={() => run('archive')}
        />

        <JobCard
          title="New films from TMDB"
          description="Checks TMDB for new and trending films, including now playing and upcoming. Approved titles arrive with real posters, details and trailers. They are marked “Trailer only” until you add a licensed video URL."
          icon="tmdb"
          badge={status.tmdbConfigured ? (status.enabled ? 'Daily · on' : 'Automatic off') : 'Needs TMDB key'}
          badgeTone={status.tmdbConfigured ? (status.enabled ? 'green' : 'muted') : 'amber'}
          job={status.tmdb}
          busy={busy !== null}
          actionLabel="Find new TMDB films"
          onRun={() => run('tmdb')}
          disabledReason={status.tmdbConfigured ? undefined : 'TMDB is not connected yet, so this job is waiting. Add a free TMDB key and it starts automatically.'}
          footer={!status.tmdbConfigured ? (
            <button type="button" onClick={() => onGoToTab('tmdb')} className="btn btn-outline btn-sm mt-3 w-full sm:w-auto">
              Open TMDB setup
            </button>
          ) : undefined}
        />
      </div>

      <p className="mt-5 text-xs leading-relaxed text-neutral-500">
        CINOVA only adds films it can show legally. Internet Archive films use public-domain or Creative Commons licences and include the full film. Automatic additions rely on the licence recorded by Internet Archive, so review new titles if you need strict legal clearance. TMDB supplies metadata and trailers only, so those titles never claim to stream a full film unless you attach a licensed video link.
      </p>
    </div>
  );
}
