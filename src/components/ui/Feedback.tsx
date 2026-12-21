import { useEffect, type ReactNode } from 'react';
import { create } from 'zustand';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/format';

// --- Toasts --------------------------------------------------------------------------------------

type ToastTone = 'success' | 'error' | 'info' | 'warning';
interface ToastItem {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
}

const useToastStore = create<{ items: ToastItem[]; push(t: Omit<ToastItem, 'id'>): void; dismiss(id: number): void }>((set) => ({
  items: [],
  push: (t) => set((s) => ({ items: [...s.items.slice(-3), { ...t, id: Date.now() + Math.random() }] })),
  dismiss: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
}));

export const toast = {
  success: (title: string, description?: string) => useToastStore.getState().push({ tone: 'success', title, description }),
  error: (title: string, description?: string) => useToastStore.getState().push({ tone: 'error', title, description }),
  info: (title: string, description?: string) => useToastStore.getState().push({ tone: 'info', title, description }),
  warning: (title: string, description?: string) => useToastStore.getState().push({ tone: 'warning', title, description }),
};

const TOAST_ICON: Record<ToastTone, ReactNode> = {
  success: <CheckCircle2 className="size-5 text-st-approved" />,
  error: <XCircle className="size-5 text-st-rejected" />,
  info: <Info className="size-5 text-brand-600" />,
  warning: <AlertTriangle className="size-5 text-st-reopened" />,
};

function ToastView({ item }: { item: ToastItem }) {
  const dismiss = useToastStore((s) => s.dismiss);
  useEffect(() => {
    const t = window.setTimeout(() => dismiss(item.id), item.tone === 'error' ? 7000 : 4500);
    return () => window.clearTimeout(t);
  }, [item, dismiss]);
  return (
    <div className="animate-fade-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-ink-200 bg-white p-4 shadow-pop" role="status">
      <div className="mt-0.5 shrink-0">{TOAST_ICON[item.tone]}</div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-ink-900">{item.title}</p>
        {item.description && <p className="mt-0.5 text-[13px] text-ink-600">{item.description}</p>}
      </div>
      <button onClick={() => dismiss(item.id)} className="rounded p-0.5 text-ink-400 hover:text-ink-700" aria-label="Dismiss notification">
        <X className="size-4" />
      </button>
    </div>
  );
}

export function Toaster() {
  const items = useToastStore((s) => s.items);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:items-end" aria-live="polite">
      {items.map((item) => (
        <ToastView key={item.id} item={item} />
      ))}
    </div>
  );
}

// --- States --------------------------------------------------------------------------------------

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {icon && <div className="mb-3 flex size-11 items-center justify-center rounded-xl bg-ink-100 text-ink-500">{icon}</div>}
      <p className="text-sm font-semibold text-ink-900">{title}</p>
      {description && <p className="mt-1 max-w-sm text-[13px] text-ink-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner({ label = 'Loading', className }: { label?: string; className?: string }) {
  return (
    <div className={cn('flex items-center justify-center gap-2 text-sm text-ink-500', className)} role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden />
      {label}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-ink-100', className)} aria-hidden />;
}

export function Callout({
  tone = 'info',
  title,
  children,
  icon,
  className,
}: {
  tone?: 'info' | 'warning' | 'danger' | 'success' | 'neutral';
  title?: ReactNode;
  children?: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  const tones = {
    info: 'border-[#bcd5f2] bg-[#f2f7fd] text-[#1b4f91]',
    warning: 'border-[#f3d48a] bg-[#fffaeb] text-[#6e4a00]',
    danger: 'border-[#efc0cd] bg-[#fdf3f6] text-[#8e1b3d]',
    success: 'border-[#b4e0c8] bg-[#f0faf4] text-[#0b5f37]',
    neutral: 'border-ink-200 bg-ink-50 text-ink-700',
  } as const;
  return (
    <div className={cn('flex gap-3 rounded-lg border px-4 py-3 text-[13px]', tones[tone], className)}>
      {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(!!title && 'mt-0.5', 'leading-relaxed opacity-90')}>{children}</div>}
      </div>
    </div>
  );
}
