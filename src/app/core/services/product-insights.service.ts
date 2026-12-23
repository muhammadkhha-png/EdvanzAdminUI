import { HttpClient, HttpContext, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, from as fromPromise, map, Observable, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CALLER_HANDLES_ERRORS, SKIP_GLOBAL_LOADING } from '../interceptors/loading-context';
import { ApiResult } from '../models/api-result.model';

// ════════════════════════════════════════════════════════════════════════════
// PRODUCT INSIGHTS («رؤى الاستخدام») — SuperAdmin reads over the usage aggregates.
//
// Wire contract: api/admin/product-insights/*. Every number here is an AGGREGATE:
// counts per screen / task / teacher account / week. No student, parent or
// assistant is ever named; the only person named anywhere is the teacher on the
// churn-risk list, which the console already shows everywhere else.
//
// Rates (backNoActionRate, errorRate, completionRate, share …) are FRACTIONS
// 0..1, and null when there is nothing to divide by — "not measured" is never 0.
// ════════════════════════════════════════════════════════════════════════════

/** The six recorded roles. Admin filters send the NAME; omitted = all roles. */
export type InsightRole =
  | 'Teacher'
  | 'Assistant'
  | 'Center'
  | 'CenterAssistant'
  | 'Student'
  | 'Parent';

/** What the team should do about a finding. */
export type FindingCategory = 'fix' | 'makeEasier' | 'add' | 'promote';

/** Sample-size confidence of a finding. Below the minimum sample no finding is made. */
export type FindingConfidence = 'low' | 'medium' | 'high';

/** Direction of the finding's metric against the previous week. */
export type FindingTrend = 'up' | 'down' | 'flat' | 'new';

/**
 * How `metric` / `metricPrevious` are expressed.
 * ASSUMPTION (contract does not say): `share` is a 0..1 fraction, `percent` is
 * already 0..100, `ms` is milliseconds, `count` is a whole number.
 */
export type FindingUnit = 'percent' | 'ms' | 'count' | 'share';

/** Which tab a finding's link opens. */
export type InsightView = 'screens' | 'funnels' | 'adoption' | 'churn' | 'releases';

/** Dwell buckets (screen time per visit). */
export type DwellBucket = 'lt5s' | '5to30s' | '30sTo2m' | '2to10m' | 'gt10m';

/** Time-to-first-content buckets. */
export type LoadBucket = 'lt300ms' | '300msTo1s' | '1to2s' | '2to5s' | '5to10s' | 'gt10s';

/** Task duration buckets (start → done). */
export type DurationBucket = 'lt10s' | '10to30s' | '30sTo2m' | '2to5m' | '5to15m' | 'gt15m';

export type InsightPlan = 'Full' | 'Managerial' | 'ManagerialPlus' | 'Centre' | 'None';

export type AdoptionFeatureKey =
  | 'attendance'
  | 'scan'
  | 'collect'
  | 'offlineCollect'
  | 'assistants'
  | 'videos'
  | 'onlineExams'
  | 'paperExams'
  | 'messages'
  | 'booksFees'
  | 'parents'
  | 'studentApp';

/** The four tables the analysis export offers. */
export type InsightExportTable = 'screens' | 'funnels' | 'teacher-weeks' | 'findings';

// ── overview ────────────────────────────────────────────────────────────────

export interface InsightKpis {
  activeTeachers: number;
  activeTeachersPrev: number;
  activeAssistants: number;
  activeAssistantsPrev: number;
  activeStudents: number;
  activeStudentsPrev: number;
  activeParents: number;
  activeParentsPrev: number;
  churnRisk: number;
}

export interface FindingsByCategory {
  fix: number;
  makeEasier: number;
  add: number;
  promote: number;
}

export interface InsightOverview {
  /** yyyy-MM-dd, a Saturday (Cairo week Saturday → Friday). */
  weekStart: string;
  weekEnd: string;
  previousWeekStart: string;
  /** Newest first, at most 26. */
  availableWeeks: string[];
  lastRunAtUtc: string | null;
  /** ProductInsights__Enabled — the apps are recording. */
  captureEnabled: boolean;
  /** ProductInsights__NightlyJob__Enabled — facts and findings are being computed. */
  nightlyEnabled: boolean;
  kpis: InsightKpis;
  findingsByCategory: FindingsByCategory;
}

// ── findings ────────────────────────────────────────────────────────────────

export interface FindingLink {
  view: InsightView;
  role: InsightRole | null;
  /** Screen id, funnel id, plan or feature key — whatever the view filters on. */
  subject: string | null;
}

export interface InsightFinding {
  id: number;
  rule: string;
  category: FindingCategory;
  role: InsightRole | null;
  subject: string | null;
  titleAr: string;
  titleEn: string;
  metric: number | null;
  metricPrevious: number | null;
  unit: FindingUnit;
  trend: FindingTrend;
  affectedAccounts: number;
  sampleSize: number;
  confidence: FindingConfidence;
  score: number;
  link: FindingLink | null;
  /** Numbers only. Rendered as a small key/value list. */
  evidence: Record<string, number | string | null> | null;
}

export interface InsightFindings {
  weekStart: string;
  weekEnd: string;
  runDate: string | null;
  items: InsightFinding[];
}

// ── screens ─────────────────────────────────────────────────────────────────

export interface InsightScreenRow {
  screen: string;
  nameAr: string;
  nameEn: string;
  role: InsightRole;
  opens: number;
  /** Distinct teacher accounts whose people opened the screen. */
  accounts: number;
  medianDwell: DwellBucket | null;
  backNoActionRate: number | null;
  errorRate: number | null;
  emptyRate: number | null;
  quickReopenRate: number | null;
  loadSamples: number;
  p75Load: LoadBucket | null;
  /** Upper bound of the p75 bucket in ms (10000 for gt10s). */
  p75LoadMs: number | null;
  loadBuckets: number[];
  timeBuckets: number[];
}

export interface InsightScreens {
  from: string;
  to: string;
  items: InsightScreenRow[];
}

// ── funnels ─────────────────────────────────────────────────────────────────

export interface InsightFunnelRow {
  funnel: string;
  nameAr: string;
  nameEn: string;
  role: InsightRole;
  /** Three slots; null where the task has fewer intermediate steps. */
  stepNamesAr: (string | null)[];
  stepNamesEn: (string | null)[];
  started: number;
  steps: number[];
  done: number;
  doneOffline: number;
  abandoned: number;
  killed: number;
  completionRate: number | null;
  offlineShare: number | null;
  accounts: number;
  medianDuration: DurationBucket | null;
  p75Duration: DurationBucket | null;
  durationBuckets: number[];
  /** 0 = start→step 1, 1 = step 1→2, 2 = step 2→3, 3 = last step→done. */
  largestDropStep: number | null;
}

export interface InsightFunnels {
  from: string;
  to: string;
  items: InsightFunnelRow[];
}

// ── adoption ────────────────────────────────────────────────────────────────

export interface AdoptionFeature {
  key: AdoptionFeatureKey | string;
  entitledTeachers: number;
  usingTeachers: number;
  share: number | null;
}

export interface AdoptionPlanRow {
  plan: InsightPlan | string;
  teachers: number;
  activeTeachers: number;
  features: AdoptionFeature[];
}

export interface AdoptionRoleRow {
  role: InsightRole;
  accounts: number;
  accountsPrev: number;
}

export interface InsightAdoption {
  weekStart: string;
  byPlan: AdoptionPlanRow[];
  byRole: AdoptionRoleRow[];
}

// ── churn ───────────────────────────────────────────────────────────────────

export interface ChurnRow {
  teacherId: number;
  teacherName: string;
  plan: InsightPlan | string;
  weekWrites: number;
  baselineWrites: number;
  /** −1..0 (−0.62 = 62% below the teacher's own baseline). */
  changePct: number;
  weekActiveDays: number;
  baselineActiveDays: number;
  lastActiveDay: string | null;
}

export interface InsightChurn {
  weekStart: string;
  items: ChurnRow[];
}

// ── releases ────────────────────────────────────────────────────────────────

export interface ReleaseFunnelCompletion {
  funnel: string;
  completionRate: number | null;
}

export interface ReleaseSide {
  errorRate: number | null;
  backNoActionRate: number | null;
  p75LoadMs: number | null;
  opens: number;
  funnels: ReleaseFunnelCompletion[];
}

export interface ReleaseRow {
  build: number | string;
  firstSeenDay: string;
  accounts: number;
  before: ReleaseSide;
  after: ReleaseSide;
}

export interface InsightReleases {
  items: ReleaseRow[];
}

// ── queries ─────────────────────────────────────────────────────────────────

export interface OnboardingStep {
  step: string;
  reached: number;
  reachedPercent: number;
  /** Accounts whose first missing step is this one. */
  stoppedBefore: number;
  /** Hours from sign-up; null when nobody reached the step. */
  medianHours: number | null;
  p90Hours: number | null;
}

export interface OnboardingAccount {
  accountType: string;
  signedUp: number;
  completed: number;
  steps: OnboardingStep[];
}

export interface OnboardingFunnel {
  from: string;
  to: string;
  newOnboardingOn: boolean;
  accounts: OnboardingAccount[];
}

export interface InsightRangeQuery {
  from?: string | null;
  to?: string | null;
  role?: InsightRole | null;
}

export interface InsightFindingsQuery {
  weekStart?: string | null;
  role?: InsightRole | null;
  category?: FindingCategory | null;
}

/** A download, or the server's own words for why it was refused. */
export interface InsightExportFile {
  blob: Blob;
  filename: string;
}

/**
 * Raised by `export()` when the server refused the download. `message` is the
 * server's localized sentence (e.g. "too many rows — narrow the dates"), read
 * out of the error BLOB — with responseType 'blob' the global interceptor only
 * ever sees an opaque Blob and would toast a generic error instead.
 */
export class InsightExportError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
  ) {
    super(message);
  }
}

/** GET api/admin/usage/suggestions: what happened after each suggestion, counted in teachers (2026-12-23). */
export interface SuggestionOutcomes {
  /** Suggestions from real use are switched on (AdvisorFromUse__Enabled and FeatureAdvisor__Enabled). */
  fromUseOn: boolean;
  /** Days after adoption that "kept" asks about. */
  successDays: number;
  rows: SuggestionOutcome[];
}

/** One feature × plan. Every figure is a number of teachers; rates are 0..1 of `suggested`. */
export interface SuggestionOutcome {
  feature: string;
  /** all | full | managerial | managerialPlus | trial | none | centre */
  plan: string;
  suggested: number;
  opened: number;
  snoozed: number;
  dismissed: number;
  adopted: number;
  kept: number;
  openRate: number;
  adoptionRate: number;
  keptRate: number;
  /** Row `all` only: teachers per state last night. */
  states?: Record<string, number> | null;
}

@Injectable({ providedIn: 'root' })
export class ProductInsightsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/admin/product-insights`;

  /**
   * Reads draw their OWN failure ("could not load — try again") with a skeleton
   * while loading, so they opt out of the global spinner and the global toast;
   * a toast on top of the in-page error would say the same thing twice.
   */
  private readonly quiet = (): HttpContext =>
    new HttpContext().set(SKIP_GLOBAL_LOADING, true).set(CALLER_HANDLES_ERRORS, true);

  getOverview(weekStart?: string | null): Observable<InsightOverview> {
    return this.http
      .get<ApiResult<InsightOverview>>(`${this.base}/overview`, {
        params: toParams({ weekStart }),
        context: this.quiet(),
      })
      .pipe(map((r) => r.data));
  }

  getFindings(query: InsightFindingsQuery): Observable<InsightFindings> {
    return this.http
      .get<ApiResult<InsightFindings>>(`${this.base}/findings`, {
        params: toParams({ ...query }),
        context: this.quiet(),
      })
      .pipe(map((r) => r.data));
  }

  getScreens(query: InsightRangeQuery): Observable<InsightScreens> {
    return this.http
      .get<ApiResult<InsightScreens>>(`${this.base}/screens`, {
        params: toParams({ ...query }),
        context: this.quiet(),
      })
      .pipe(map((r) => r.data));
  }

  getFunnels(query: InsightRangeQuery): Observable<InsightFunnels> {
    return this.http
      .get<ApiResult<InsightFunnels>>(`${this.base}/funnels`, {
        params: toParams({ ...query }),
        context: this.quiet(),
      })
      .pipe(map((r) => r.data));
  }

  /** Accounts that signed up in the range and how far they got (from their real data, 2026-12-23). */
  getOnboarding(query: { from: string; to: string }): Observable<OnboardingFunnel> {
    return this.http
      .get<ApiResult<OnboardingFunnel>>(`${this.base}/onboarding`, { params: toParams({ ...query }), context: this.quiet() })
      .pipe(map((r) => r.data));
  }

  /** What happened after each suggestion, per feature and plan (not tied to the week or the dates). */
  getSuggestions(): Observable<SuggestionOutcomes> {
    return this.http
      .get<ApiResult<SuggestionOutcomes>>(`${environment.apiBaseUrl}/admin/usage/suggestions`, { context: this.quiet() })
      .pipe(map((r) => r.data));
  }

  getAdoption(weekStart?: string | null): Observable<InsightAdoption> {
    return this.http
      .get<ApiResult<InsightAdoption>>(`${this.base}/adoption`, {
        params: toParams({ weekStart }),
        context: this.quiet(),
      })
      .pipe(map((r) => r.data));
  }

  getChurn(weekStart: string | null | undefined, limit: number): Observable<InsightChurn> {
    return this.http
      .get<ApiResult<InsightChurn>>(`${this.base}/churn`, {
        params: toParams({ weekStart, limit }),
        context: this.quiet(),
      })
      .pipe(map((r) => r.data));
  }

  getReleases(windowDays: number): Observable<InsightReleases> {
    return this.http
      .get<ApiResult<InsightReleases>>(`${this.base}/releases`, {
        params: toParams({ windowDays }),
        context: this.quiet(),
      })
      .pipe(map((r) => r.data));
  }

  /**
   * Queues the nightly analysis now. The job still honours its own switch
   * (ProductInsights__NightlyJob__Enabled), so with the switch off this queues a
   * run that writes nothing — the page says so before asking.
   */
  runNow(): Observable<{ jobId: string }> {
    return this.http
      .post<ApiResult<{ jobId: string }>>(`${this.base}/run`, {}, { context: this.quiet() })
      .pipe(map((r) => r.data));
  }

  /**
   * Downloads one analysis table as CSV for the given dates. The filename comes
   * from Content-Disposition so the saved file keeps the server's timestamped name.
   */
  export(table: InsightExportTable, from: string, to: string): Observable<InsightExportFile> {
    return this.http
      .get(`${this.base}/export/${table}`, {
        params: toParams({ from, to }),
        responseType: 'blob',
        observe: 'response',
        context: this.quiet(),
      })
      .pipe(
        map((res) => ({
          blob: res.body as Blob,
          filename: filenameFrom(res.headers.get('content-disposition')) ?? `edvanz-insights-${table}.csv`,
        })),
        catchError((err: unknown) => fromPromise(toExportError(err)).pipe(switchMap((e) => throwError(() => e)))),
      );
  }
}

/** Reads the error message of a JSON read failure for the in-page error panel. */
export function readErrorMessage(err: unknown): string | null {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'The server could not be reached. Check the connection and try again.';
    const body = err.error;
    if (body && typeof body === 'object' && typeof body.message === 'string' && body.message) {
      return body.message;
    }
    if (err.status === 403) return 'This page is for SuperAdmin accounts only.';
  }
  return null;
}

/** Prefers the RFC 5987 `filename*=` form (UTF-8), then the plain `filename=`. */
function filenameFrom(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(header)?.[1];
  if (star) {
    try {
      return decodeURIComponent(star.trim().replace(/^"|"$/g, ''));
    } catch {
      // fall through to the plain form
    }
  }
  return /filename="?([^";]+)"?/i.exec(header)?.[1] ?? null;
}

/** Turns a failed blob download into an InsightExportError carrying the server's sentence. */
async function toExportError(err: unknown): Promise<InsightExportError> {
  if (!(err instanceof HttpErrorResponse)) {
    return new InsightExportError(0, null, 'The download did not start. Try again.');
  }
  if (err.status === 0) {
    return new InsightExportError(0, null, 'The server could not be reached. Check the connection and try again.');
  }
  let code: string | null = null;
  let message: string | null = null;
  const body = err.error;
  try {
    const text = body instanceof Blob ? await body.text() : typeof body === 'string' ? body : null;
    if (text) {
      const parsed = JSON.parse(text) as { code?: string; message?: string };
      code = parsed.code ?? null;
      message = parsed.message ?? null;
    } else if (body && typeof body === 'object') {
      code = (body as { code?: string }).code ?? null;
      message = (body as { message?: string }).message ?? null;
    }
  } catch {
    // Not JSON — keep the fallback below.
  }
  return new InsightExportError(
    err.status,
    code,
    message ??
      (err.status === 422
        ? 'Too many rows for one file. Pick a shorter date range and download again.'
        : `The download failed (HTTP ${err.status}). Try again in a moment.`),
  );
}

/** Drops null / undefined / empty values so an omitted filter is never sent as "". */
function toParams(query: Record<string, string | number | null | undefined>): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === '') continue;
    params = params.set(key, String(value));
  }
  return params;
}
