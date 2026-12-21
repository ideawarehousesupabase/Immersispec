const DAY_MS = 86_400_000;

export function toDate(value: string | Date): Date {
  if (value instanceof Date) return value;
  return new Date(value.length === 10 ? `${value}T00:00:00.000Z` : value);
}

function utcMidnight(value: string | Date): number {
  const d = toDate(value);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function addDays(value: string | Date, days: number): string {
  return new Date(toDate(value).getTime() + days * DAY_MS).toISOString();
}

/** Whole calendar days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string | Date, to: string | Date): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / DAY_MS);
}

export function addWorkingDays(value: string | Date, days: number): string {
  let d = toDate(value);
  let remaining = days;
  while (remaining > 0) {
    d = new Date(d.getTime() + DAY_MS);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) remaining--;
  }
  return d.toISOString();
}

export function nowIso(): string {
  return new Date().toISOString();
}
