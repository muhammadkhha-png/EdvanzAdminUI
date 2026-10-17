import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CALLER_HANDLES_ERRORS, skipGlobalLoading } from '../interceptors/loading-context';
import { ApiResult } from '../models/api-result.model';
import {
  ParentAccountDetail,
  ParentActionResult,
  ParentAccountList,
  ParentAccountState,
} from '../models/parent-account.model';

export interface ParentAccountQuery {
  page: number;
  pageSize: number;
  search?: string;
  teacherId?: number | null;
  state?: ParentAccountState;
}

/** SuperAdmin → Parent accounts (AdminParentAccountsController): reads, plus the 2026-10-17 actions. */
@Injectable({ providedIn: 'root' })
export class ParentAccountService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  /** GET admin/parent-accounts — one page plus per-state counts of the filtered population. */
  getParentAccounts(query: ParentAccountQuery): Observable<ParentAccountList> {
    let params = new HttpParams().set('page', query.page).set('pageSize', query.pageSize);
    if (query.search) params = params.set('search', query.search);
    if (query.teacherId != null) params = params.set('teacherId', query.teacherId);
    if (query.state && query.state !== 'all') params = params.set('state', query.state);
    return this.http
      .get<ApiResult<ParentAccountList>>(`${this.base}/admin/parent-accounts`, {
        params,
        context: skipGlobalLoading(),
      })
      .pipe(map((r) => r.data));
  }

  /** GET admin/parent-accounts/{parentUserId} — children, every teacher link, page follows by phone. */
  getParentAccount(parentUserId: number): Observable<ParentAccountDetail> {
    return this.http
      .get<ApiResult<ParentAccountDetail>>(`${this.base}/admin/parent-accounts/${parentUserId}`, {
        context: skipGlobalLoading(),
      })
      .pipe(map((r) => r.data));
  }

  /** POST admin/parent-accounts/{id}/deactivate — signs the parent out everywhere; links are kept. */
  deactivate(parentUserId: number, reason: string): Observable<ParentActionResult> {
    return this.act(`${this.base}/admin/parent-accounts/${parentUserId}/deactivate`, reason);
  }

  /** POST admin/parent-accounts/{id}/reactivate — every kept link reads again. */
  reactivate(parentUserId: number, reason: string): Observable<ParentActionResult> {
    return this.act(`${this.base}/admin/parent-accounts/${parentUserId}/reactivate`, reason);
  }

  /** POST admin/parent-links/{linkId}/end — Active or Pending → ended; returns the parent's detail. */
  endLink(linkId: number, parentUserId: number, reason: string): Observable<ParentActionResult> {
    // parentUserId is required by the server: it refuses a link that is not this parent's.
    return this.act(`${this.base}/admin/parent-links/${linkId}/end`, reason, parentUserId);
  }

  private act(url: string, reason: string, parentUserId?: number): Observable<ParentActionResult> {
    return this.http
      .post<ApiResult<ParentAccountDetail>>(url, { reason: reason.trim() || null, ...(parentUserId != null ? { parentUserId } : {}) }, {
        context: skipGlobalLoading().set(CALLER_HANDLES_ERRORS, true),
      })
      .pipe(map((r) => ({ detail: r.data, message: r.message ?? '' })));
  }
}
