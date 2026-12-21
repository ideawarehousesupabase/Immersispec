export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

const gbpFormatter = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });

export function gbp(value: number): string {
  return gbpFormatter.format(Math.round(value));
}

/** Signed difference against allowance, e.g. "+£1,700" or "−£360". */
export function signedGbp(value: number): string {
  if (value === 0) return '£0';
  return `${value > 0 ? '+' : '−'}${gbpFormatter.format(Math.abs(Math.round(value)))}`;
}

export function compactGbp(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `£${(value / 1_000_000).toFixed(1)}m`;
  if (Math.abs(value) >= 10_000) return `£${Math.round(value / 1_000)}k`;
  return gbp(value);
}

const dateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const shortDateFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const asDate = (value: string) => new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value);

export function formatDate(value?: string): string {
  return value ? dateFormatter.format(asDate(value)) : '—';
}

export function formatShortDate(value?: string): string {
  return value ? shortDateFormatter.format(asDate(value)) : '—';
}

export function formatDateTime(value?: string): string {
  return value ? dateTimeFormatter.format(asDate(value)) : '—';
}

export function relativeTime(value: string, now: Date = new Date()): string {
  const diff = asDate(value).getTime() - now.getTime();
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' });
  if (abs < 60_000) return 'just now';
  if (abs < 3_600_000) return rtf.format(Math.round(diff / 60_000), 'minute');
  if (abs < 86_400_000) return rtf.format(Math.round(diff / 3_600_000), 'hour');
  if (abs < 30 * 86_400_000) return rtf.format(Math.round(diff / 86_400_000), 'day');
  return formatDate(value);
}

export function plural(n: number, word: string, pluralWord = `${word}s`): string {
  return `${n} ${n === 1 ? word : pluralWord}`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}
