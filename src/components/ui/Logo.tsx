import { cn } from '../../lib/format';

export function LogoMark({ className, dark = false }: { className?: string; dark?: boolean }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-8', className)} aria-hidden>
      <rect width="64" height="64" rx="14" fill={dark ? '#ffffff' : '#10151b'} />
      <path d="M32 12 50 22.5v19L32 52 14 41.5v-19Z" fill="none" stroke="#4cb29e" strokeWidth="4" strokeLinejoin="round" />
      <path d="M14 22.5 32 33l18-10.5M32 33v19" fill="none" stroke="#4cb29e" strokeWidth="4" strokeLinejoin="round" opacity=".55" />
      <circle cx="32" cy="33" r="5" fill={dark ? '#10151b' : '#f3f1ec'} />
    </svg>
  );
}

export function Logo({ inverted = false, className }: { inverted?: boolean; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <LogoMark />
      <span className={cn('text-[15px] font-semibold tracking-tight', inverted ? 'text-white' : 'text-ink-950')}>
        ImmersiSpec<span className={inverted ? 'text-brand-300' : 'text-brand-600'}> Twin</span>
      </span>
    </span>
  );
}
