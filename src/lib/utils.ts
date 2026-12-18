import clsx, { type ClassValue } from 'clsx';

export const cn = (...v: ClassValue[]) => clsx(v);

export const money = (cents: number | null | undefined, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: currency.toUpperCase(), maximumFractionDigits: cents && cents % 100 ? 2 : 0 }).format((cents ?? 0) / 100);

export function userTz(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function fmtDateTime(iso: string | null | undefined, tz?: string) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: tz || userTz() }).format(new Date(iso));
}
export function fmtDate(iso: string | null | undefined, tz?: string) {
  if (!iso) return '—';
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: tz || userTz() }).format(new Date(iso));
}
export function relTime(iso: string | null | undefined) {
  if (!iso) return '—';
  const s = (new Date(iso).getTime() - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const abs = Math.abs(s);
  if (abs < 60) return rtf.format(Math.round(s), 'second');
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(s / 86400), 'day');
  return rtf.format(Math.round(s / (86400 * 30)), 'month');
}

/** Convert a datetime-local string (user's wall clock) to an ISO UTC string. */
export const localToIso = (v: string) => (v ? new Date(v).toISOString() : null);
/** Convert an ISO string to the value format needed by <input type="datetime-local"> in the user's tz. */
export function isoToLocalInput(iso: string | null | undefined) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export const initials = (name?: string | null) =>
  (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('') || '?';

export function friendlyError(e: unknown): string {
  const m = typeof e === 'string' ? e : (e as { message?: string })?.message || 'Something went wrong';
  if (/Lead limit reached|seat limit|Only the owner|Not authorised|re-enter your password|already|Please |must|cannot|required|verify/i.test(m)) return m;
  if (/JWT|expired/i.test(m)) return 'Your session expired. Please sign in again.';
  if (/row-level security|permission denied/i.test(m)) return 'You do not have permission to do that.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Network problem. Please check your connection and try again.';
  return m.length > 160 ? 'Something went wrong. Please try again.' : m;
}

export const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
