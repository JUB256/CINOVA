import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

type ToastKind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  title: string;
  description?: string;
}
interface ToastInput {
  title: string;
  description?: string;
  kind?: ToastKind;
}
interface ToastContextValue {
  toast: (input: ToastInput) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback((input: ToastInput) => {
    const id = ++counter.current;
    setItems((current) => [...current.slice(-3), { id, kind: input.kind || 'info', title: input.title, description: input.description }]);
    window.setTimeout(() => dismiss(id), 4600);
  }, [dismiss]);

  const value = useMemo<ToastContextValue>(() => ({
    toast,
    success: (title, description) => toast({ title, description, kind: 'success' }),
    error: (title, description) => toast({ title, description, kind: 'error' }),
    info: (title, description) => toast({ title, description, kind: 'info' }),
  }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 top-4 z-[120] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-5 sm:top-5 sm:items-end" aria-live="polite" aria-atomic="false">
          {items.map((item) => {
            const Icon = item.kind === 'success' ? CheckCircle2 : item.kind === 'error' ? AlertCircle : Info;
            const tone = item.kind === 'success'
              ? 'border-emerald-400/25 text-emerald-300'
              : item.kind === 'error'
                ? 'border-brand/40 text-brand-soft'
                : 'border-white/15 text-white';
            return (
              <div key={item.id} className={`pointer-events-auto flex w-full max-w-sm animate-[scale-in_.22s_ease_both] items-start gap-3 rounded-xl border bg-[#161616]/95 p-3.5 pr-2 shadow-2xl backdrop-blur-xl ${tone}`} role="status">
                <Icon size={19} className="mt-0.5 shrink-0" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-white">{item.title}</p>
                  {item.description && <p className="mt-0.5 text-xs leading-relaxed text-neutral-400">{item.description}</p>}
                </div>
                <button type="button" onClick={() => dismiss(item.id)} className="rounded-md p-1.5 text-neutral-500 transition-colors hover:bg-white/10 hover:text-white" aria-label="Dismiss notification">
                  <X size={15} />
                </button>
              </div>
            );
          })}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
}
