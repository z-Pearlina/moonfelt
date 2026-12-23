import { getCalendars } from 'expo-localization';

export type Tod = 'morning' | 'day' | 'evening' | 'night';

/** Time of day from the phone's clock: drives the window, lights and greeting. */
export function todFromDate(d: Date): Tod {
  const h = d.getHours();
  if (h >= 5 && h < 10) return 'morning';
  if (h >= 10 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'evening';
  return 'night';
}

export function deviceTimeZone(): string {
  try {
    return getCalendars()[0]?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC';
  } catch {
    return 'UTC';
  }
}

const pad = (n: number) => String(n).padStart(2, '0');
const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** YYYY-MM-DD in the home's time zone (falls back to the phone's own day). */
export function dayIn(tz: string, d = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
    const get = (t: string) => parts.find((p) => p.type === t)?.value;
    const y = get('year');
    const m = get('month');
    const day = get('day');
    if (y && m && day) return `${y}-${m}-${day}`;
  } catch {
    // Intl without time zone support: use the phone's day
  }
  return localDay(d);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function timeAgo(iso: string, now: number): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'yesterday' : `${d} days ago`;
}

/** `name` is null when there is nobody to name (the demo). */
export function greeting(tod: Tod, name: string | null) {
  const to = name ? `, ${name}` : '';
  switch (tod) {
    case 'morning':
      return `Good morning${to}!`;
    case 'day':
      return name ? `Hi ${name}, I missed you!` : 'Hi! I missed you!';
    case 'evening':
      return `Good evening${to}!`;
    default:
      return `Still up${to}?`;
  }
}
