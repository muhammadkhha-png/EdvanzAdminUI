// Number and money display for the assistant pages. Plain functions (no pipes), Latin digits in
// both languages like the rest of the console; wrap the output in dir="ltr" inside Arabic text.

/**
 * Wraps a left-to-right value ("$12.34", "#42") in Unicode isolates (invisible), so the Arabic text
 * around it cannot reorder it into "12.34$" or "42#".
 */
export function ltr(s: string): string {
  return `\u2066${s}\u2069`;
}

/** "$12.34"; under one dollar four decimals ("$0.0123"); null = "—" (not known, never $0). */
export function formatUsd(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  const abs = Math.abs(value);
  const digits = abs > 0 && abs < 1 ? 4 : 2;
  return ltr(`$${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`);
}

/** "1,234,567"; null = "—". */
export function formatCount(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  return value.toLocaleString('en-US');
}

/** A calendar day "2026-12-16" as "16 Dec" (or "16 Dec 2026" with the year). '' when invalid. */
export function formatDay(day: string | null | undefined, withYear = false): string {
  if (!day) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return day;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

/** Today's calendar day in Cairo as "YYYY-MM-DD" (the server's "day" is the Cairo day). */
export function cairoToday(): string {
  // en-CA formats as YYYY-MM-DD.
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
}

/** The first day of the Cairo month of `day` ("YYYY-MM-01"). */
export function monthStartOf(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

/** Whole days from `from` to `to` inclusive (both "YYYY-MM-DD"); NaN when either is invalid. */
export function daysInclusive(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return NaN;
  return Math.round((b - a) / 86_400_000) + 1;
}

/** 0..100 share of `part` in `whole`, clamped; 0 when the whole is 0 or unknown. */
export function percentOf(part: number | null | undefined, whole: number | null | undefined): number {
  if (!part || !whole || whole <= 0) return 0;
  return Math.max(0, Math.min(100, (part / whole) * 100));
}

// ── Language-aware dates (the assistant pages carry an EN / ع switch) ───────────

/** Egyptian Arabic count phrase: 1 → one, 2 → two, 3–10 → "n few", otherwise "n many". */
export function arCount(n: number, forms: { one: string; two: string; few: string; many: string }): string {
  if (n === 1) return forms.one;
  if (n === 2) return forms.two;
  if (n >= 3 && n <= 10) return `${n} ${forms.few}`;
  return `${n} ${forms.many}`;
}

function parseInstantMs(iso?: string | null): number {
  if (!iso) return NaN;
  const hasZone = /(?:z|[+-]\d{2}:?\d{2})$/i.test(iso);
  return new Date(hasZone ? iso : `${iso}Z`).getTime();
}

/** "16 Dec 2026, 19:41" / «16 ديسمبر 2026، 19:41» in the viewer's time; '' when invalid. */
export function formatDateTimeLang(iso: string | null | undefined, lang: 'en' | 'ar'): string {
  const ms = parseInstantMs(iso);
  if (Number.isNaN(ms)) return '';
  return new Date(ms).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/** A calendar day "2026-12-16" as "16 Dec" / «16 ديسمبر» (optionally with the year); '' when invalid. */
export function formatDayLang(day: string | null | undefined, lang: 'en' | 'ar', withYear = false): string {
  if (!day) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
  if (!m) return day;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

/** "5m ago" / «من 5 دقايق». Future instants (clock skew) show the date and time instead. */
export function timeAgoLang(iso: string | null | undefined, lang: 'en' | 'ar'): string {
  const t = parseInstantMs(iso);
  if (Number.isNaN(t)) return '';
  const secs = Math.floor((Date.now() - t) / 1000);
  if (secs < 0) return formatDateTimeLang(iso, lang);
  const mins = Math.floor(secs / 60);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  const months = Math.floor(days / 30);
  const years = Math.floor(days / 365);
  if (lang === 'en') {
    if (secs < 60) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 30) return `${days}d ago`;
    if (months < 12) return `${months}mo ago`;
    return `${years}y ago`;
  }
  if (secs < 60) return 'دلوقتي';
  if (mins < 60) return `من ${arCount(mins, { one: 'دقيقة', two: 'دقيقتين', few: 'دقايق', many: 'دقيقة' })}`;
  if (hours < 24) return `من ${arCount(hours, { one: 'ساعة', two: 'ساعتين', few: 'ساعات', many: 'ساعة' })}`;
  if (days < 30) return `من ${arCount(days, { one: 'يوم', two: 'يومين', few: 'أيام', many: 'يوم' })}`;
  if (months < 12) return `من ${arCount(months, { one: 'شهر', two: 'شهرين', few: 'شهور', many: 'شهر' })}`;
  return `من ${arCount(years, { one: 'سنة', two: 'سنتين', few: 'سنين', many: 'سنة' })}`;
}
