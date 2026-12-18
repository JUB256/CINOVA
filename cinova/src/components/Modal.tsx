import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useEscape, useLockBody } from '../lib/hooks';
import { cn } from '../lib/utils';

const sizes: Record<string, string> = {
  sm: 'sm:max-w-md',
  md: 'sm:max-w-xl',
  lg: 'sm:max-w-3xl',
  xl: 'sm:max-w-5xl',
  full: 'sm:max-w-[1100px]',
};

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  children,
  size = 'md',
  className,
  hideClose = false,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  eyebrow?: string;
  children: ReactNode;
  size?: keyof typeof sizes;
  className?: string;
  hideClose?: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  useLockBody(open);
  useEscape(onClose, open);

  useEffect(() => {
    if (!open) return;
    previousFocus.current = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => {
      const focusable = panelRef.current?.querySelector<HTMLElement>('input, textarea, select, button, a[href]');
      (focusable || panelRef.current)?.focus();
    }, 30);
    return () => {
      window.clearTimeout(timer);
      previousFocus.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-5" role="presentation">
      <div className="absolute inset-0 animate-[fade-in_.2s_ease_both] bg-black/80 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Dialog'}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[94vh] w-full animate-[rise_.3s_cubic-bezier(.22,1,.36,1)_both] flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-[#131313] shadow-[0_30px_90px_-20px_rgba(0,0,0,0.9)] outline-none sm:rounded-2xl',
          sizes[size],
          className,
        )}
      >
        {(title || !hideClose) && (
          <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/8 px-5 py-4 sm:px-6">
            <div className="min-w-0">
              {eyebrow && <p className="eyebrow mb-1.5 text-brand-soft">{eyebrow}</p>}
              {title && <h2 className="font-display text-2xl tracking-wide text-white sm:text-[1.7rem]">{title}</h2>}
            </div>
            {!hideClose && (
              <button type="button" onClick={onClose} className="btn btn-ghost btn-icon btn-sm !h-9 !w-9 shrink-0 rounded-full" aria-label="Close dialog">
                <X size={18} />
              </button>
            )}
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  busy = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} size="sm">
      <div className="p-5 sm:p-6">
        <p className="text-sm leading-relaxed text-neutral-300">{message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className="btn btn-outline" onClick={onCancel} disabled={busy}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : confirmLabel}</button>
        </div>
      </div>
    </Modal>
  );
}
