import { FilterChipOption } from '../../shared/ui/filter-chips.component';
import { AdoptionFeatureKey, FunnelKey } from '../../shared/utils/api-feature-keys';
import { PillTone } from '../../shared/ui/status-pill.component';
import {
  DurationBucket,
  DwellBucket,
  FindingCategory,
  FindingConfidence,
  FindingUnit,
  InsightRole,
  LoadBucket,
} from '../../core/services/product-insights.service';

// Labels and number formatting for the Usage insights page. Kept in the feature
// folder (not shared/utils/feature-labels.ts) because nothing else reads them.

/** '' = all roles (the filter is omitted on the wire). */
export type RoleFilter = InsightRole | '';
export type CategoryFilter = FindingCategory | '';

export const ROLE_LABELS: Record<InsightRole, string> = {
  Teacher: 'Teachers',
  Assistant: 'Assistants',
  Center: 'Centres',
  CenterAssistant: 'Centre staff',
  Student: 'Students',
  Parent: 'Parents',
};

/** Singular form for a row label ("Teacher", "Centre staff"). */
export const ROLE_LABEL_ONE: Record<InsightRole, string> = {
  Teacher: 'Teacher',
  Assistant: 'Assistant',
  Center: 'Centre',
  CenterAssistant: 'Centre staff',
  Student: 'Student',
  Parent: 'Parent',
};

export const ROLE_OPTIONS: FilterChipOption<RoleFilter>[] = [
  { value: '', label: 'All roles' },
  ...(Object.keys(ROLE_LABELS) as InsightRole[]).map((r) => ({ value: r as RoleFilter, label: ROLE_LABELS[r] })),
];

export function roleLabel(role: string | null | undefined): string {
  if (!role) return 'All roles';
  return ROLE_LABEL_ONE[role as InsightRole] ?? role;
}

export const CATEGORY_LABELS: Record<FindingCategory, string> = {
  fix: 'Fix',
  makeEasier: 'Make easier',
  add: 'Add',
  promote: 'Promote',
};

/**
 * Category → pill tone. The pill always carries its WORD; the tone repeats it.
 * These are the console's state tones, used for a state-like label only — never
 * as chart series colours.
 */
export const CATEGORY_TONES: Record<FindingCategory, PillTone> = {
  fix: 'gone',
  makeEasier: 'risk',
  add: 'accent',
  promote: 'live',
};

export const CATEGORY_HINTS: Record<FindingCategory, string> = {
  fix: 'Something is broken or slow',
  makeEasier: 'People start but give up',
  add: 'A need the product does not meet yet',
  promote: 'Built, but few use it',
};

export const CONFIDENCE_LABELS: Record<FindingConfidence, string> = {
  low: 'Low confidence',
  medium: 'Medium confidence',
  high: 'High confidence',
};

export const DWELL_LABELS: Record<DwellBucket, string> = {
  lt5s: '< 5 s',
  '5to30s': '5–30 s',
  '30sTo2m': '30 s–2 min',
  '2to10m': '2–10 min',
  gt10m: '> 10 min',
};

export const LOAD_LABELS: Record<LoadBucket, string> = {
  lt300ms: '< 0.3 s',
  '300msTo1s': '0.3–1 s',
  '1to2s': '1–2 s',
  '2to5s': '2–5 s',
  '5to10s': '5–10 s',
  gt10s: '≥ 10 s',
};

export const DURATION_LABELS: Record<DurationBucket, string> = {
  lt10s: '< 10 s',
  '10to30s': '10–30 s',
  '30sTo2m': '30 s–2 min',
  '2to5m': '2–5 min',
  '5to15m': '5–15 min',
  gt15m: '≥ 15 min',
};

export const PLAN_LABELS: Record<string, string> = {
  Full: 'Full',
  Managerial: 'Managerial',
  ManagerialPlus: 'Managerial Plus',
  Centre: 'Centre-managed',
  None: 'No plan',
};

export const ADOPTION_FEATURE_LABELS: Record<string, string> = {
  attendance: 'Attendance',
  scan: 'Scan to mark',
  collect: 'Collect money',
  offlineCollect: 'Collect offline',
  assistants: 'Assistants',
  videos: 'Videos',
  onlineExams: 'Online exams',
  paperExams: 'Paper exams',
  messages: 'Messages',
  booksFees: 'Books & fees',
  parents: 'Parents following',
  studentApp: 'Student app',
} satisfies Record<AdoptionFeatureKey, string>;

/** Task names for the releases table, which sends funnel ids only. */
export const FUNNEL_LABELS: Record<string, string> = {
  attendance: 'Take attendance',
  fastScan: 'Fast scan',
  collect: 'Collect money',
  addStudent: 'Add a student',
  createSession: 'Create a Session',
  createExam: 'Create an exam',
  createVideo: 'Add a video',
  createExtra: 'Add a books & fees item',
  sendMessage: 'Send a message',
  linkParent: 'Link a parent',
  linkTeacher: 'Link to a teacher',
  onboardingTeacher: 'Teacher first steps',
  onboardingAssistant: 'Assistant first steps',
  onboardingStudent: 'Student first steps',
  onboardingParent: 'Parent first steps',
  onboardingCenter: 'Centre first steps',
  practiceClass: 'Practice class',
} satisfies Record<FunnelKey, string>;

// ── numbers ─────────────────────────────────────────────────────────────────

const INT = new Intl.NumberFormat('en-US');

export function int(n: number | null | undefined): string {
  return n == null ? '—' : INT.format(n);
}

/** A 0..1 fraction as a percentage with one decimal; null → "—" (not measured, never 0). */
export function pct(fraction: number | null | undefined): string {
  if (fraction == null || Number.isNaN(fraction)) return '—';
  return `${(fraction * 100).toFixed(1)}%`;
}

/** Milliseconds as seconds ("1.8 s") or ms under one second ("420 ms"). */
export function ms(value: number | null | undefined): string {
  if (value == null) return '—';
  if (value >= 10000) return '≥ 10 s';
  if (value >= 1000) return `${(value / 1000).toFixed(1)} s`;
  return `${Math.round(value)} ms`;
}

/** A finding's metric in its own unit (see FindingUnit for the stated assumption). */
export function metric(value: number | null | undefined, unit: FindingUnit): string {
  if (value == null) return '—';
  switch (unit) {
    case 'share':
      return pct(value);
    case 'percent':
      return `${value.toFixed(1)}%`;
    case 'ms':
      return ms(value);
    default:
      return int(value);
  }
}

/** "+12 vs last week", "−3 vs last week", "same as last week". */
export function delta(now: number | null | undefined, prev: number | null | undefined): string {
  if (now == null || prev == null) return 'No previous week';
  const d = now - prev;
  if (d === 0) return 'Same as last week';
  return `${d > 0 ? '+' : '−'}${INT.format(Math.abs(d))} vs last week`;
}

// ── dates (Cairo calendar days, yyyy-MM-dd) ─────────────────────────────────

const CAIRO_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Today's calendar day in Cairo, yyyy-MM-dd. */
export function cairoToday(): string {
  return CAIRO_DAY.format(new Date());
}

/** Adds whole days to a yyyy-MM-dd day (calendar arithmetic, no time zone involved). */
export function addDays(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** "6 Dec 2026" from yyyy-MM-dd, without letting a time zone move the day. */
export function dayLabel(day: string | null | undefined): string {
  if (!day) return '—';
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return day;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** "Sat 6 Dec – Fri 12 Dec 2026" for a week starting on the given Saturday. */
export function weekLabel(weekStart: string | null | undefined): string {
  if (!weekStart) return '—';
  const [y, m, d] = weekStart.split('-').map(Number);
  if (!y || !m || !d) return weekStart;
  const start = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(Date.UTC(y, m - 1, d + 6));
  const short: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' };
  return `${start.toLocaleDateString('en-GB', short)} – ${end.toLocaleDateString('en-GB', {
    ...short,
    year: 'numeric',
  })}`;
}

/** The date windows the range-based tabs offer; every one ends yesterday (today is unfinished). */
export const WINDOWS: { days: number; label: string }[] = [
  { days: 7, label: '7 days' },
  { days: 28, label: '28 days' },
  { days: 90, label: '90 days' },
];

export interface DayRange {
  from: string;
  to: string;
}

export function rangeEndingYesterday(days: number): DayRange {
  const to = addDays(cairoToday(), -1);
  return { from: addDays(to, -(days - 1)), to };
}
