import type { ReactNode } from 'react';
import { cn } from '../../lib/format';
import type { DecisionStatus } from '../../domain/types';
import type { LrmStatus } from '../../domain/lrm';

export const STATUS_STYLE: Record<DecisionStatus | 'Not started', { badge: string; dot: string; fill: string }> = {
  Approved: { badge: 'bg-[#e6f5ed] text-[#0b5f37] ring-[#0f9d58]/20', dot: 'bg-st-approved', fill: '#0f9d58' },
  Pending: { badge: 'bg-[#fdf4dc] text-[#7a5000] ring-[#e5a50a]/30', dot: 'bg-st-pending', fill: '#e5a50a' },
  Escalated: { badge: 'bg-[#efebfd] text-[#4a2fb8] ring-[#7048e8]/20', dot: 'bg-st-escalated', fill: '#7048e8' },
  'Re-opened': { badge: 'bg-[#fff0e4] text-[#a84300] ring-[#f76707]/25', dot: 'bg-st-reopened', fill: '#f76707' },
  Rejected: { badge: 'bg-[#fbe8ef] text-[#951c44] ring-[#c92a5b]/20', dot: 'bg-st-rejected', fill: '#c92a5b' },
  Proposed: { badge: 'bg-ink-100 text-ink-700 ring-ink-300/40', dot: 'bg-st-proposed', fill: '#94a3b8' },
  'Not started': { badge: 'bg-white text-ink-500 ring-ink-300 ring-dashed', dot: 'bg-ink-300', fill: '#e2e8f0' },
};

export function StatusBadge({
  status,
  size = 'md',
  className,
}: {
  status: DecisionStatus | 'Not started';
  size?: 'sm' | 'md';
  className?: string;
}) {
  const style = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium ring-1 ring-inset',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-0.5 text-xs',
        style.badge,
        className,
      )}
    >
      <span className={cn('size-1.5 rounded-full', style.dot)} aria-hidden />
      {status}
    </span>
  );
}

type Tone = 'neutral' | 'brand' | 'warning' | 'danger' | 'success' | 'info' | 'violet' | 'orange' | 'dark';

const TONES: Record<Tone, string> = {
  neutral: 'bg-ink-100 text-ink-700 ring-ink-200',
  brand: 'bg-brand-50 text-brand-800 ring-brand-200',
  warning: 'bg-[#fdf4dc] text-[#7a5000] ring-[#f2c75c]/50',
  danger: 'bg-[#fbe8ec] text-[#9b1c3c] ring-[#e8a1b4]/50',
  success: 'bg-[#e6f5ed] text-[#0b5f37] ring-[#9fd8bb]/60',
  info: 'bg-[#e8f1fc] text-[#1b4f91] ring-[#a9c8ef]/60',
  violet: 'bg-[#efebfd] text-[#4a2fb8] ring-[#c5b8f5]/60',
  orange: 'bg-[#fff0e4] text-[#a84300] ring-[#f7c09a]/60',
  dark: 'bg-ink-900 text-white ring-ink-900',
};

export function Pill({ tone = 'neutral', children, className, icon }: { tone?: Tone; children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset', TONES[tone], className)}>
      {icon}
      {children}
    </span>
  );
}

export const LRM_STYLE: Record<LrmStatus, { tone: Tone; fill: string }> = {
  Missed: { tone: 'danger', fill: '#dc3c3d' },
  Critical: { tone: 'orange', fill: '#f18a59' },
  Approaching: { tone: 'warning', fill: '#fbb315' },
  'On track': { tone: 'success', fill: '#0aac23' },
};

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('whitespace-nowrap font-mono text-[0.92em] tracking-tight', className)}>{children}</span>;
}
