import { HttpClient, HttpContext, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { TurnOnSettingKey } from '../../shared/utils/api-feature-keys';
import { CALLER_HANDLES_ERRORS, SKIP_GLOBAL_LOADING } from '../interceptors/loading-context';
import { ApiResult } from '../models/api-result.model';
import { readErrorMessage } from './product-insights.service';

/** The API takes at most this many named accounts in one call. */
export const MAX_NAMED_ACCOUNTS = 500;

export interface TurnOnRequest {
  /** Either named accounts or everyone with a running subscription, never both. */
  teacherIds?: number[];
  allSubscribed?: boolean;
  settings: TurnOnSettingKey[];
  /** One message in the bell of each teacher who changes, never on the phone. The API reads an omitted field as yes. */
  tellTeachers: boolean;
}

/** The answer of a preview, a run and a take-back: the same shape. */
export interface TurnOnResult {
  dryRun: boolean;
  /** The number of the run. Null on a preview, and when nothing changed. */
  batchId: string | null;
  teachersLooked: number;
  teachersChanged: number;
  /** Teachers who get the bell message (would get it, on a preview). Absent on the way back and from an older API. */
  teachersTold?: number | null;
  /** The way back only: unread bell messages of the run that were (or would be) removed. */
  messagesRemoved?: number | null;
  changed: Record<string, number>;
  teachers: { teacherId: number; name: string; code: string; settings: string[] }[];
  skipped: { teacherId: number; name: string; setting: string; reason: string }[];
  skippedByReason: Record<string, number>;
  /** Asked for, and not an active teacher. */
  notFound: number[];
}

/** One past run. Every number counts teachers. */
export interface TurnOnRun {
  batchId: string;
  turnedOnAt: string;
  byUserId: number;
  byName?: string | null;
  teachers: number;
  /** A teacher with two settings can be in both of the next two. */
  teachersStillOn: number;
  teachersTakenBack: number;
  lastTakenBackAt?: string | null;
  settings: { setting: string; turnedOn: number; stillOn: number; takenBack: number }[];
}

export interface TurnOnRunsPage {
  totalCount: number;
  page: number;
  totalPages: number;
  data: TurnOnRun[];
}

/** Why a call failed, in the terms the page needs. */
export interface TurnOnFailure {
  /** `off` = the tool is switched off on the server; `unknown` = no answer came back, so a real run may have gone through. */
  kind: 'off' | 'notFound' | 'unknown' | 'refused';
  message: string | null;
}

/** «Turn on settings» (AdminSettingsTurnOnController). SuperAdmin. `dryRun` is always sent, never left to a default. */
@Injectable({ providedIn: 'root' })
export class SettingsTurnOnService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/admin/settings-turn-on`;

  turnOn(body: TurnOnRequest, dryRun: boolean): Observable<TurnOnResult> {
    return this.http
      .post<ApiResult<TurnOnResult>>(this.base, body, { params: { dryRun }, context: this.quiet() })
      .pipe(map((r) => r.data));
  }

  /** Past runs, newest first. Works while the tool is switched off. */
  getRuns(page: number, pageSize = 20): Observable<TurnOnRunsPage> {
    return this.http
      .get<ApiResult<TurnOnRunsPage>>(this.base, { params: { page, pageSize }, context: this.quiet() })
      .pipe(map((r) => r.data));
  }

  /** The way back for one run. `keepUsed` leaves a setting on when the teacher used it, or saved their settings, since. */
  revert(batchId: string, dryRun: boolean, keepUsed: boolean): Observable<TurnOnResult> {
    return this.http
      .post<ApiResult<TurnOnResult>>(`${this.base}/${encodeURIComponent(batchId)}/revert`, {}, {
        params: { dryRun, keepUsed }, context: this.quiet(),
      })
      .pipe(map((r) => r.data));
  }

  /** The page shows its own failures, where the work is. */
  private quiet(): HttpContext {
    return new HttpContext().set(SKIP_GLOBAL_LOADING, true).set(CALLER_HANDLES_ERRORS, true);
  }
}

export function readTurnOnFailure(err: unknown): TurnOnFailure {
  const message = readErrorMessage(err);
  if (!(err instanceof HttpErrorResponse)) return { kind: 'unknown', message };
  if (err.error?.code === 'SettingsTurnOnDisabled') return { kind: 'off', message };
  if (err.error?.code === 'SettingsTurnOnBatchNotFound') return { kind: 'notFound', message };
  // 0 = no answer; 502 / 504 = a gateway gave up waiting. The change may have been saved behind them.
  if (err.status === 0 || err.status === 502 || err.status === 504) return { kind: 'unknown', message: null };
  return { kind: 'refused', message };
}
