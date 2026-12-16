import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResult } from '../models/api-result.model';

/** Who was on the phone. Null on the wire = every role. */
export type ScreenUsageRole = 'Teacher' | 'Assistant' | 'Center' | 'CenterAssistant';

/** The bucket holding the median visit length. */
export type MedianTimeBucket = 'lt5s' | '5to30s' | '30sTo2m' | '2to10m' | 'gt10m';

/** One screen's figures over the range (already ranked weakest first by the API). */
export interface ScreenUsageRow {
  screen: string;
  opens: number;
  teachers: number;
  medianTime: MedianTimeBucket | null;
  /** Visit counts per bucket, same order as MedianTimeBucket. */
  timeBuckets: number[];
  /** 0–1. */
  backWithoutActionRate: number;
  errorRate: number;
  emptyRate: number;
  weakScore: number;
}

/**
 * One Feature Advisor suggestion over the range (counted on the server; one count per
 * teacher per day for "shown"). Most pushed-back first.
 */
export interface SuggestionStatsRow {
  feature: string;
  teachers: number;
  shown: number;
  taps: number;
  snoozed: number;
  autoSnoozed: number;
  dismissed: number;
  adopted: number;
  triggered: number;
  /** 0–1, each over shown. */
  tapRate: number;
  dismissRate: number;
  /** Snoozed by the teacher plus snoozed after three ignored days. */
  snoozeRate: number;
  adoptionRate: number;
}

/** GET /api/admin/usage/screens. */
export interface ScreenUsageReport {
  from: string;
  to: string;
  role: ScreenUsageRole | null;
  /** False while ScreenUsage__Enabled is off — stored rows only. */
  collectionEnabled: boolean;
  teachers: number;
  totalOpens: number;
  screens: ScreenUsageRow[];
  /** Absent from an older API; treat as none. */
  suggestions?: SuggestionStatsRow[];
}

export interface ScreenUsageQuery {
  from: string;
  to: string;
  role: ScreenUsageRole | '';
  minOpens: number;
}

/**
 * Screen usage (2026-12-16): per-screen opens, time, back-without-action, error and
 * empty rates from the app, ranked as weak points. SuperAdmin only; the token is
 * attached by the auth interceptor.
 */
@Injectable({ providedIn: 'root' })
export class ScreenUsageService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  getReport(q: ScreenUsageQuery): Observable<ScreenUsageReport> {
    let params = new HttpParams().set('from', q.from).set('to', q.to).set('minOpens', q.minOpens);
    if (q.role) params = params.set('role', q.role);
    return this.http
      .get<ApiResult<ScreenUsageReport>>(`${this.base}/admin/usage/screens`, { params })
      .pipe(map((r) => r.data));
  }
}
