// Small data-display primitives: stat tiles, meters, segmented status bars, tabs and a hover tooltip.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '../../lib/format';
import { STATUS_STYLE } from './Badge';
import type { DecisionStatus } from '../../domain/types';

export function StatTile({
  label,
  value,
  hint,
  icon,
  tone,
  to,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'default' | 'warning' | 'danger' | 'violet' | 'orange' | 'success';
  to?: string;
  className?: string;
}) {
  const accent = {
    default: 'text-ink-500 bg-ink-100',
    warning: 'text-[#8a5a00] bg-[#fdf4dc]',
    danger: 'text-[#951c44] bg-[#fbe8ef]',
    violet: 'text-[#4a2fb8] bg-[#efebfd]',
    orange: 'text-[#a84300] bg-[#fff0e4]',
    success: 'text-[#0b5f37] bg-[#e6f5ed]',
  }[tone ?? 'default'];
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-ink-600">{label}</p>
        {icon && <div className={cn('flex size-7 items-center justify-center rounded-lg', accent)}>{icon}</div>}
      </div>
      <p className="mt-2 text-[26px] font-semibold leading-none tracking-tight text-ink-950">{value}</p>
      {hint && <p className="mt-2 text-xs text-ink-500">{hint}</p>}
    </>
  );
  const cls = cn('block rounded-xl border border-ink-200/80 bg-white p-4 shadow-card', to && 'transition-colors hover:border-ink-300 hover:bg-ink-50/40', className);
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Single ratio against a whole. Track is a lighter step of the fill hue. */
export function Meter({ value, tone = 'brand', size = 'md', label }: { value: number; tone?: 'brand' | 'auto'; size?: 'sm' | 'md'; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  const fill = tone === 'auto' ? (pct >= 80 ? '#1d7a6b' : pct >= 50 ? '#2a9683' : pct >= 25 ? '#e5a50a' : '#f76707') : '#1d7a6b';
  const track = tone === 'auto' ? (pct >= 50 ? '#d5f2ea' : pct >= 25 ? '#fbeec9' : '#fde3d0') : '#d5f2ea';
  return (
    <div
      className={cn('w-full overflow-hidden rounded-full', size === 'sm' ? 'h-1.5' : 'h-2')}
      style={{ background: track }}
      role="meter"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${pct}%`, background: fill }} />
    </div>
  );
}

export function Tip({ content, children, className, style }: { content: ReactNode; children: ReactNode; className?: string; style?: CSSProperties }) {
  const [open, setOpen] = useState(false);
  return (
    <span
      className={cn('relative inline-flex', className)}
      style={style}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      {open && (
        <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 w-max max-w-64 -translate-x-1/2 rounded-lg bg-ink-950 px-2.5 py-1.5 text-xs leading-snug text-white shadow-pop">
          {content}
        </span>
      )}
    </span>
  );
}

export type StatusCounts = Partial<Record<DecisionStatus | 'Not started', number>>;
const ORDER: (DecisionStatus | 'Not started')[] = ['Approved', 'Pending', 'Escalated', 'Re-opened', 'Rejected', 'Proposed', 'Not started'];

/**
 * Segmented bar for one whole split by decision status. Thin variant (no text) for rows;
 * tall variant prints shares inside blocks that fit. Every part has a hover/focus tooltip and a legend.
 */
export function StatusBar({
  counts,
  variant = 'thin',
  legend = false,
  className,
}: {
  counts: StatusCounts;
  variant?: 'thin' | 'tall';
  legend?: boolean;
  className?: string;
}) {
  const total = ORDER.reduce((sum, s) => sum + (counts[s] ?? 0), 0);
  const parts = ORDER.filter((s) => (counts[s] ?? 0) > 0);
  const summary = parts.map((s) => `${s} ${counts[s]}`).join(', ');
  return (
    <div className={className}>
      <div className={cn('flex w-full gap-[2px]', variant === 'tall' ? 'h-7' : 'h-2')} role="img" aria-label={`Decision status: ${summary || 'no decisions'}`}>
        {total === 0 && <div className="h-full w-full rounded-full bg-st-none" />}
        {parts.map((s) => {
          const n = counts[s] ?? 0;
          const share = Math.round((n / total) * 100);
          const light = s === 'Pending' || s === 'Not started' || s === 'Proposed';
          return (
            <Tip key={s} className="h-full" style={{ flexGrow: n, flexBasis: 0, minWidth: variant === 'tall' ? 6 : 4 }} content={`${s}: ${n} (${share}%)`}>
              <span
                tabIndex={0}
                className={cn('flex h-full w-full items-center overflow-hidden', variant === 'tall' ? 'rounded px-2' : 'rounded-full')}
                style={{ background: STATUS_STYLE[s].fill }}
              >
                {variant === 'tall' && share >= 9 && (
                  <span className={cn('text-[11px] font-semibold', light ? 'text-ink-950' : 'text-white')}>{share}%</span>
                )}
              </span>
            </Tip>
          );
        })}
      </div>
      {legend && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
          {parts.map((s) => (
            <li key={s} className="flex items-center gap-1.5 text-xs text-ink-600">
              <span className="size-2.5 rounded-sm" style={{ background: STATUS_STYLE[s].fill }} aria-hidden />
              {s} <span className="tabular font-medium text-ink-900">{counts[s]}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  size = 'md',
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; count?: number }[];
  className?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div className={cn('inline-flex max-w-full overflow-x-auto rounded-lg bg-ink-100 p-0.5 scrollbar-thin', className)} role="tablist">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors',
            size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]',
            value === o.value ? 'bg-white text-ink-900 shadow-card' : 'text-ink-600 hover:text-ink-900',
          )}
        >
          {o.label}
          {o.count !== undefined && (
            <span className={cn('tabular rounded px-1 text-[11px]', value === o.value ? 'bg-ink-100 text-ink-700' : 'text-ink-500')}>{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}
