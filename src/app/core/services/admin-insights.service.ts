import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResult } from '../models/api-result.model';
import { PaginatedResponse } from '../models/paginated-response.model';

// ════════════════════════════════════════════════════════════════════════════
// THE THREE AXES
// ════════════════════════════════════════════════════════════════════════════
//
// Usage is not one number. It is three independent questions, and the console
// always shows all three, because they demand different conversations:
//   • how OFTEN the account is worked
//   • WHICH parts of the product are used
//   • WHO on the account does the work
// ════════════════════════════════════════════════════════════════════════════

/** How often the account is worked, from active days in the last 30. */
export type UsageCadence =
  | 'Never'
  | 'Dormant'
  | 'Rarely'
  | 'Weekly'
  | 'MostDays'
  | 'Daily';

/** How much of the product is in use. Always shown beside the module list. */
export type UsageDepth = 'None' | 'Single' | 'Core' | 'Broad' | 'Full';

/**
 * Who works the account. `AssistantsOnly` is the highest-value signal here — the
 * owner has disengaged while staff keep the lights on, so the numbers look
 * healthy while the account is at risk.
 */
export type OperatorMix =
  | 'Nobody'
  | 'TeacherOnly'
  | 'AssistantsOnly'
  | 'TeacherAndAssistants';

/** Module names as returned in the `modules` arrays. */
export type UsageModule =
  | 'Students'
  | 'Sessions'
  | 'Attendance'
  | 'Payments'
  | 'Videos'
  | 'OnlineExams'
  | 'ExamsHomework'
  | 'Messaging'
  | 'ParentPortal'
  | 'EventPayments'
  | 'Announcements';

/** One teacher on the usage grid. */
export interface TeacherUsage {
  teacherId: number;
  /** The login User id — what the password-reset endpoint takes. */
  userId: number;
  fullName: string;
  username: string | null;
  teacherCode: string;
  phoneNumber: string | null;
  /** Second way to reach them when the phone is dead. */
  email: string | null;
  registeredAt: string;
  accountStatus: string;

  subscriptionStatus: string | null;
  /** What "newly subscribed" is measured from. */
  subscriptionStartDate: string | null;
  subscriptionEndDate: string | null;
  planType: string | null;
  salesRepId: number | null;
  // ── Location (2026-12-08) — null when not stated; absent on an older server ──
  /** Governorate wire code (e.g. "Dakahlia"). */
  governorate?: string | null;
  /** Governorate name in the request's Accept-Language. */
  governorateName?: string | null;
  /** City or town. */
  city?: string | null;
  salesRepName: string | null;
  acquisitionSource: string | null;

  cadence: UsageCadence;
  activeDays7: number;
  activeDays30: number;
  activeDays90: number;
  totalWrites30: number;

  depth: UsageDepth;
  modules: UsageModule[];
  modulesAllTime: UsageModule[];

  /** What they are entitled to: module grants plus the plan-derived parent portal. */
  featuresEntitled: UsageModule[];
  /** Entitled and never opened — the gap worth a call. */
  featuresNeverUsed: UsageModule[];
  /** Used once, then dropped. A different conversation from never adopting it. */
  featuresLapsed: UsageModule[];
  /** The "4" and the "7" in "using 4 of 7 features they pay for". */
  featuresAdoptedCount: number;
  featuresEntitledCount: number;

  operators: OperatorMix;
  lastTeacherActivityAt: string | null;
  lastAssistantActivityAt: string | null;
  activeAssistantCount: number;

  firstActivityAt: string | null;
  lastActivityAt: string | null;
  /** The TEACHER's own last sign-in — not the last thing anyone did on the account. */
  lastLoginAt: string | null;
  /** Days until the subscription ends; negative once it has. Render this, never the status band. */
  subscriptionEndsInDays: number | null;

  /** Each pair is (total, the part that actually works). The gap is the story. */
  studentCount: number;
  studentsAssignedToSession: number;
  sessionCount: number;
  sessionsWithOccurrences: number;
  linkedAccountCount: number;
  boundAccountCount: number;
  hasEverMarkedAttendance: boolean;
  hasEverCollectedPayment: boolean;
  /** True only when a roster is assigned to a session that has class days. */
  hasRealData: boolean;

  noteCount: number;
  lastNoteAt: string | null;

  /** 30 daily write totals, oldest first, zero-filled. Drives the day strip. */
  sparkline30: number[];
  /** Null until the nightly rollup has reached this teacher. */
  computedAt: string | null;
}

/** One day on the activity chart. */
export interface UsageDayPoint {
  date: string;
  totalWrites: number;
  teacherWrites: number;
  assistantWrites: number;
  modules: UsageModule[];
}

/** A person who works the account. */
export interface TeacherOperator {
  userId: number;
  fullName: string;
  username: string | null;
  role: 'Teacher' | 'Assistant';
  /** False for a removed assistant, whose past work still counts. */
  isActive: boolean;
  lastLoginAt: string | null;
  lastActivityAt: string | null;
  /** App build this person last used (X-App-Build); null until they use a build that sends it (2026-10 on). */
  lastAppBuild?: number | null;
  /** 'android' | 'ios', beside lastAppBuild. */
  lastAppPlatform?: string | null;
  lastAppSeenAt?: string | null;
  /** Last time they used an app too old to send its build. */
  lastSeenWithoutBuildAt?: string | null;
  /** True when the newest sighting is on such an old app — they will have to update. */
  stillOnOldApp?: boolean;
}

/** Everything the Teacher 360 usage tab draws. */
/** One module, and the evidence for whether this teacher actually uses it. */
export interface TeacherModuleUsage {
  module: string;
  /** Do they pay for it? A module they do not have is not a gap. */
  hasIt: boolean;
  /** Last day anything was written in it. Null = never, ever. */
  lastUsedOn: string | null;
  writes30: number;
  writesAllTime: number;
  /** On how many separate days — one busy afternoon and a daily habit can share a
   *  write count but never share this. */
  daysUsedAllTime: number;
  /** Live | Lapsed | NeverOpened | NotOnTheirPlan — decided on the server. */
  state: 'Live' | 'Lapsed' | 'NeverOpened' | 'NotOnTheirPlan';
}

export interface TeacherUsageDetail {
  summary: TeacherUsage;
  dailySeries: UsageDayPoint[];
  moduleBreakdown30: BandCount[];
  operators: TeacherOperator[];
  /** EVERY module, one row each, worst-first. */
  moduleUsage: TeacherModuleUsage[];
}

/** One bar/slice: a band or module name and how many teachers fall in it. */
export interface BandCount {
  key: string;
  count: number;
}

/** A teacher as named on an insight card. */
export interface InsightTeacher {
  teacherId: number;
  fullName: string;
  teacherCode: string;
  phoneNumber: string | null;
  salesRepName: string | null;
  lastActivityAt: string | null;
  registeredAt: string;
  studentCount: number;
  /** The one number explaining why this teacher is on this card. */
  detail: string | null;
}

/** One named problem, how many teachers have it, and the first few by name. */
export interface InsightCard {
  key: string;
  description: string;
  severity: 'attention' | 'warning' | 'info';
  totalCount: number;
  teachers: InsightTeacher[];
}

/** One row of the feature-adoption table on the Numbers page. */
export interface FeatureAdoption {
  feature: UsageModule;
  /** Teachers entitled to it — adoption is only ever counted over these. */
  entitled: number;
  usingNow: number;
  everUsed: number;
  /** Entitled and never opened. The upsell and onboarding surface. */
  neverUsed: number;
}

/** Subscribers on one plan. */
export interface PlanBreakdown {
  plan: string;
  teachers: number;
  active: number;
  /** Mean share of entitled features actually adopted, 0-100. */
  adoptionPercent: number;
}

/** The landing page: how the subscribed base is doing. */
export interface AdminNumbers {
  generatedAt: string;
  subscribedOnly: boolean;
  teachers: number;
  active: number;
  activePrevious: number;
  setUp: number;
  needAttention: number;
  featureAdoption: FeatureAdoption[];
  byPlan: PlanBreakdown[];
}

/** ONE teacher to call: the reason, the evidence, and what to do about it. */
export interface CallListItem {
  teacherId: number;
  fullName: string;
  teacherCode: string;
  /** The number to ring. The list is useless without it. */
  phoneNumber: string | null;
  salesRepName: string | null;
  /** 1 = call first. */
  priority: number;
  reasonKey: string;
  reasonLabel: string;
  /** The evidence with the real numbers in it. */
  why: string;
  /** The instruction — what the old insight cards never said. */
  action: string;
  severity: 'attention' | 'warning' | 'info';
  lastActivityAt: string | null;
  studentCount: number;
  noteCount: number;
}

/** The ranked, deduplicated call list plus its one line of context. */
export interface CallList {
  generatedAt: string;
  /** Across every reason — what the "Everything" chip shows, and the way out of a filter. */
  totalNeedingContact: number;
  /** Matching the selected reason. Paging counts against THIS, not the total. */
  totalInView: number;
  totalTeachers: number;
  live: number;
  items: CallListItem[];
  reasonCounts: BandCount[];
}

/** The admin landing page in one call. */
export interface AdminOverview {
  generatedAt: string;
  /** Oldest rollup timestamp — how you find out the nightly job stalled. */
  oldestSnapshotAt: string | null;
  totals: {
    teachers: number;
    live: number;
    dormant: number;
    neverStarted: number;
    withRealData: number;
    assistantOnly: number;
    livePrevious: number;
  };
  cadenceBreakdown: BandCount[];
  depthBreakdown: BandCount[];
  operatorBreakdown: BandCount[];
  moduleAdoption: BandCount[];
  insights: InsightCard[];
}

/** Filters for the usage grid. Every one optional; they compose. */
export interface UsageQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  cadence?: UsageCadence;
  depth?: UsageDepth;
  operators?: OperatorMix;
  usingModule?: UsageModule;
  hasRealData?: boolean;
  salesRepId?: number;
  unassignedSalesRep?: boolean;
  subscriptionStatus?: string;
  /** Full / Managerial / ManagerialPlus on the current subscription. */
  planType?: string;
  registeredFrom?: string;
  registeredTo?: string;
  /** Only teachers whose current subscription started within this many days. */
  subscribedWithinDays?: number;
  /** true = active in the last 30 days; false = nothing at all. */
  isActive?: boolean;
  /** Only teachers with a live subscription. */
  subscribedOnly?: boolean;
  /** Entitled to this feature and never opened it. */
  neverUsedFeature?: UsageModule;
  /**
   * Floats accounts with something missing to the top — no students, students in no
   * class, attendance never marked, or a subscription about to run out. An ORDERING,
   * not a filter: nobody disappears when it is switched on.
   */
  incompleteFirst?: boolean;
  /** Only teachers in these governorates (codes; repeatable on the wire). */
  governorate?: string[];
  /** true = missing a governorate or a city («ناقص المحافظة»); false = has both. */
  missingLocation?: boolean;
  sortBy?:
    | 'LastActivity'
    | 'ActiveDays30'
    | 'TotalWrites30'
    | 'StudentCount'
    | 'RegisteredAt'
    | 'SubscribedAt'
    | 'Name';
  sortDirection?: 'Asc' | 'Desc';
}

/** A sales rep plus how their accounts are actually doing. */
export interface SalesRep {
  id: number;
  name: string;
  phoneNumber: string | null;
  isActive: boolean;
  createdAt: string;
  /** Accounts sold is the vanity number; the rest is the truth. */
  teachersAssigned: number;
  teachersLive: number;
  teachersDormant: number;
  teachersNeverStarted: number;
  teachersWithRealData: number;
}

/** An internal note about a teacher. Never shown to the teacher. */
export interface AdminNote {
  id: number;
  teacherId: number;
  authorUserId: number;
  authorName: string;
  body: string;
  isPinned: boolean;
  followUpDate: string | null;
  createdAt: string;
}

/**
 * The SuperAdmin insights API.
 *
 * Everything here reads a pre-computed nightly snapshot, so responses are fast
 * but can be up to a day old — which is why every payload carries a `computedAt`
 * and `recomputeTeacher` exists for when someone needs a number refreshed now.
 */
// ════════════════════════════════════════════════════════════════════════════
// WATCH CHECKS — video watch records whose own numbers disagree
// ════════════════════════════════════════════════════════════════════════════
//
// WHAT THIS IS FOR, and it is not what it sounds like. A student's watch row
// records how much of the LESSON was covered and how long they SPENT on it, and
// the player reports the speed it was playing at. When the covered share is more
// than that speed could have produced in that time, the three numbers cannot all
// be true. The teacher already sees such a row on their own analytics screen and
// can talk to the student — one row under one teacher is a classroom matter and
// needs nothing from this console.
//
// What no single account can see is the SAME impossible arithmetic under MANY
// teachers at once, which is what a modified app build in circulation looks like.
// That is the only question this screen exists to answer, which is why
// `teachersAffected` is read against `teachersMeasured` and not on its own.
//
// It reports arithmetic. It does not establish that anybody cheated — a broken
// player, a weak network or a phone with jumpy position reporting produces the
// same disagreement — and nothing rendered from these types may say otherwise.
// ════════════════════════════════════════════════════════════════════════════

/** The set-level answer: one student, or a pattern? Read before any row. */
export interface WatchCheckSummary {
  /** Is the coverage measure switched on at all? False = nothing is being measured. */
  measureActive: boolean;
  /** Is the signal allowed to be shown? False = deliberately silenced, not absent. */
  signalVisible: boolean;
  /** Records in the window whose numbers disagree with themselves. */
  signalCount: number;
  /** Distinct teachers those records sit under — THE number. */
  teachersAffected: number;
  studentsAffected: number;
  videosAffected: number;
  /** Distinct teachers with any measured watching in the window — the denominator. */
  teachersMeasured: number;
  firstSignalAt: string | null;
  lastSignalAt: string | null;
  /** Days the window reaches back; 0 = all time. */
  windowDays: number;
}

/** One record, with both sides of the arithmetic so a reader can check it. */
export interface WatchCheckRow {
  teacherId: number;
  teacherName: string;
  teacherCode: string;
  teacherStudentId: number;
  studentName: string;
  studentCode: string;
  videoAssetId: number;
  videoTitle: string;
  /** 0 when the lesson length is still unknown. */
  videoDurationSeconds: number;
  coveredSeconds: number;
  /** Null, never 0, when the lesson length is unknown — a share of nothing is nothing. */
  coveredPercent: number | null;
  timeSpentSeconds: number;
  /** Covered seconds per second spent — what the record implies the speed was. */
  impliedRate: number | null;
  /** What the player itself reported. Null = it never said, and 1.0 was assumed. */
  reportedRate: number | null;
  lastUpdatedAt: string;
}

/** Summary first, then the page of records behind it. */
export interface WatchCheckReport {
  summary: WatchCheckSummary;
  rows: WatchCheckRow[];
}

@Injectable({ providedIn: 'root' })
export class AdminInsightsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/admin/insights`;

  /** THE NUMBERS — the landing page. Subscribed teachers unless told otherwise. */
  getNumbers(subscribedOnly = true): Observable<AdminNumbers> {
    return this.http
      .get<ApiResult<AdminNumbers>>(`${this.base}/numbers`, {
        params: new HttpParams().set('subscribedOnly', subscribedOnly),
      })
      .pipe(map((r) => r.data));
  }

  /**
   * THE CALL LIST.
   *
   * One ranked list, each teacher exactly once under their most urgent reason.
   * `reason` narrows it to a single reason; `take` caps how many come back.
   */
  getCallList(reason: string | null, take: number): Observable<CallList> {
    let params = new HttpParams().set('take', take);
    if (reason) params = params.set('reason', reason);
    return this.http
      .get<ApiResult<CallList>>(`${this.base}/call-list`, { params })
      .pipe(map((r) => r.data));
  }

  /** Platform distributions — secondary, fetched only when asked for. */
  getOverview(): Observable<AdminOverview> {
    return this.http
      .get<ApiResult<AdminOverview>>(`${this.base}/overview`)
      .pipe(map((r) => r.data));
  }

  /** One page of the usage grid. */
  getTeachers(query: UsageQuery): Observable<PaginatedResponse<TeacherUsage[]>> {
    return this.http
      .get<ApiResult<PaginatedResponse<TeacherUsage[]>>>(`${this.base}/teachers`, {
        params: toParams(query),
      })
      .pipe(map((r) => r.data));
  }

  /** Everything the Teacher 360 usage tab draws. */
  getTeacher(teacherId: number): Observable<TeacherUsageDetail> {
    return this.http
      .get<ApiResult<TeacherUsageDetail>>(`${this.base}/teachers/${teacherId}`)
      .pipe(map((r) => r.data));
  }

  /** The full named list behind one insight card — what "see all" opens. */
  getInsightTeachers(
    insightKey: string,
    page = 1,
    pageSize = 20,
  ): Observable<PaginatedResponse<TeacherUsage[]>> {
    return this.http
      .get<ApiResult<PaginatedResponse<TeacherUsage[]>>>(`${this.base}/cards/${insightKey}`, {
        params: new HttpParams().set('page', page).set('pageSize', pageSize),
      })
      .pipe(map((r) => r.data));
  }

  /** Rebuilds one teacher's usage now instead of waiting for tonight's run. */
  recomputeTeacher(teacherId: number, days = 0): Observable<TeacherUsageDetail> {
    return this.http
      .post<ApiResult<TeacherUsageDetail>>(
        `${this.base}/teachers/${teacherId}/recompute`,
        {},
        { params: new HttpParams().set('days', days) },
      )
      .pipe(map((r) => r.data));
  }

  /**
   * Downloads the CURRENTLY FILTERED teachers as a CSV.
   *
   * Asks for a blob because the payload is a file, not JSON — and reads the
   * filename from Content-Disposition so the saved file keeps the server's
   * timestamped name rather than a generic one.
   */
  exportTeachers(query: UsageQuery): Observable<{ blob: Blob; filename: string }> {
    return this.http
      .get(`${this.base}/teachers/export`, {
        params: toParams(query),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(
        map((res) => ({
          blob: res.body as Blob,
          filename:
            /filename="?([^";]+)"?/.exec(res.headers.get('content-disposition') ?? '')?.[1] ??
            'edvanz-teachers.csv',
        })),
      );
  }

  // ── Sales attribution ─────────────────────────────────────────────────────

  getSalesReps(includeInactive = false): Observable<SalesRep[]> {
    return this.http
      .get<ApiResult<SalesRep[]>>(`${this.base}/sales-reps`, {
        params: new HttpParams().set('includeInactive', includeInactive),
      })
      .pipe(map((r) => r.data));
  }

  createSalesRep(body: { name: string; phoneNumber?: string | null; isActive: boolean }): Observable<SalesRep> {
    return this.http
      .post<ApiResult<SalesRep>>(`${this.base}/sales-reps`, body)
      .pipe(map((r) => r.data));
  }

  updateSalesRep(
    id: number,
    body: { name: string; phoneNumber?: string | null; isActive: boolean },
  ): Observable<SalesRep> {
    return this.http
      .put<ApiResult<SalesRep>>(`${this.base}/sales-reps/${id}`, body)
      .pipe(map((r) => r.data));
  }

  /** A null `salesRepId` clears the attribution — an explicit, supported action. */
  assignSalesRep(
    teacherId: number,
    body: { salesRepId: number | null; acquisitionSource?: string | null },
  ): Observable<TeacherUsage> {
    return this.http
      .put<ApiResult<TeacherUsage>>(`${this.base}/teachers/${teacherId}/sales`, body)
      .pipe(map((r) => r.data));
  }

  // ── Internal notes ────────────────────────────────────────────────────────

  getNotes(teacherId: number): Observable<AdminNote[]> {
    return this.http
      .get<ApiResult<AdminNote[]>>(`${this.base}/teachers/${teacherId}/notes`)
      .pipe(map((r) => r.data));
  }

  createNote(
    teacherId: number,
    body: { body: string; isPinned: boolean; followUpDate?: string | null },
  ): Observable<AdminNote> {
    return this.http
      .post<ApiResult<AdminNote>>(`${this.base}/teachers/${teacherId}/notes`, body)
      .pipe(map((r) => r.data));
  }

  /**
   * WATCH CHECKS — records whose numbers disagree, across every teacher.
   *
   * Comes back EMPTY AND SUCCESSFUL when the coverage measure is off or the signal
   * is silenced; `summary.measureActive` / `summary.signalVisible` say which, and the
   * screen must say so rather than rendering it as "nothing found". Those are
   * opposite findings.
   *
   * `windowDays` 0 = all time. Clamped server-side, never rejected.
   */
  getWatchChecks(
    windowDays: number,
    page: number,
    pageSize: number,
  ): Observable<PaginatedResponse<WatchCheckReport>> {
    const params = new HttpParams()
      .set('windowDays', windowDays)
      .set('page', page)
      .set('pageSize', pageSize);

    return this.http
      .get<ApiResult<PaginatedResponse<WatchCheckReport>>>(`${this.base}/video-integrity`, {
        params,
      })
      .pipe(map((r) => r.data));
  }

  deleteNote(teacherId: number, noteId: number): Observable<boolean> {
    return this.http
      .delete<ApiResult<boolean>>(`${this.base}/teachers/${teacherId}/notes/${noteId}`)
      .pipe(map((r) => r.data));
  }
}

/**
 * Builds query params, dropping anything unset.
 *
 * An omitted filter and a filter set to `false` mean different things here —
 * `hasRealData=false` is a real filter ("show me the accounts with nothing that
 * works"), so only null/undefined/empty may be dropped.
 */
function toParams(query: UsageQuery): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === '') continue;
    // Arrays go out as a REPEATED param (?governorate=Cairo&governorate=Giza) — what
    // ASP.NET binds to a List<string>. A comma-joined value would be one bad code.
    if (Array.isArray(value)) {
      for (const item of value) params = params.append(key, String(item));
      continue;
    }
    params = params.set(key, String(value));
  }
  return params;
}
