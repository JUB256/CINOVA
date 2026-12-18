import { AlertTriangle, Clapperboard, Loader2, Star } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn, formatCount } from '../lib/utils';

export function Spinner({ className, label = 'Loading' }: { className?: string; label?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)} role="status">
      <Loader2 size={18} className="animate-spin" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageLoader({ label = 'Loading CINOVA…' }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-neutral-400" role="status">
      <img src="/logo-mark.png" alt="" className="h-14 w-14 animate-pulse object-contain" />
      <div className="flex items-center gap-2 text-sm font-medium">
        <Loader2 size={16} className="animate-spin text-brand" aria-hidden="true" />
        {label}
      </div>
    </div>
  );
}

export function RatingBadge({
  rating,
  voteCount,
  className,
  showVotes = false,
}: {
  rating?: number | null;
  voteCount?: number | null;
  className?: string;
  showVotes?: boolean;
}) {
  const hasRating = rating !== null && rating !== undefined;
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm font-bold text-white', className)} title={hasRating ? 'IMDb rating' : 'Not yet rated'}>
      <Star size={15} className="fill-[#f5c518] text-[#f5c518]" aria-hidden="true" />
      <span>{hasRating ? Number(rating).toFixed(1) : 'NR'}</span>
      {showVotes && voteCount ? <span className="text-xs font-medium text-neutral-400">({formatCount(voteCount)} votes)</span> : null}
      <span className="sr-only">IMDb rating</span>
    </span>
  );
}

export function EmptyState({
  icon: Icon = Clapperboard,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('card-surface flex flex-col items-center justify-center px-6 py-14 text-center sm:py-20', className)}>
      <div className="relative mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-gradient-to-br from-brand/25 to-transparent text-brand-soft">
        <Icon size={28} aria-hidden="true" />
      </div>
      <h2 className="font-display text-3xl tracking-wide text-white">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-neutral-400">{description}</p>
      {action && <div className="mt-6 flex flex-wrap items-center justify-center gap-3">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  className,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('card-surface flex flex-col items-center justify-center px-6 py-14 text-center', className)} role="alert">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-brand/30 bg-brand/10 text-brand-soft">
        <AlertTriangle size={24} aria-hidden="true" />
      </div>
      <h2 className="text-xl font-extrabold text-white">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-neutral-400">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn btn-outline mt-6">
          Try again
        </button>
      )}
    </div>
  );
}

export function SectionHeading({
  title,
  subtitle,
  action,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('mb-5 flex items-end justify-between gap-4', className)}>
      <div className="min-w-0">
        <div className="mb-2 h-1 w-9 rounded-full bg-brand" aria-hidden="true" />
        <h2 className="section-title">{title}</h2>
        {subtitle && <p className="mt-1.5 text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function Badge({ children, tone = 'default', className }: { children: ReactNode; tone?: 'default' | 'brand' | 'green' | 'amber' | 'muted'; className?: string }) {
  const tones: Record<string, string> = {
    default: 'border-white/15 bg-white/8 text-neutral-200',
    brand: 'border-brand/40 bg-brand/15 text-brand-soft',
    green: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
    amber: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
    muted: 'border-white/8 bg-white/4 text-neutral-400',
  };
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wider', tones[tone], className)}>
      {children}
    </span>
  );
}
