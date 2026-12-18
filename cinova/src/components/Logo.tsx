import { Link } from 'react-router-dom';
import { cn } from '../lib/utils';

export function Logo({ className, markOnly = false, onClick }: { className?: string; markOnly?: boolean; onClick?: () => void }) {
  return (
    <Link to="/" onClick={onClick} className={cn('inline-flex shrink-0 items-center gap-2.5', className)} aria-label="CINOVA home">
      <img src="/logo-mark.png" alt="" width={40} height={40} className="h-9 w-9 object-contain drop-shadow-[0_0_14px_rgba(229,9,36,0.32)] sm:h-10 sm:w-10" />
      {!markOnly && (
        <span className="font-display pt-0.5 text-[1.72rem] leading-none tracking-[0.13em] text-white sm:text-[1.9rem]">
          CINO<span className="text-brand">V</span>A
        </span>
      )}
    </Link>
  );
}

export function FooterLogo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn('inline-block', className)} aria-label="CINOVA home">
      <img src="/logo-full.png" alt="CINOVA — Your World of Cinema" width={1383} height={751} className="h-auto w-44 sm:w-52" loading="lazy" />
    </Link>
  );
}
