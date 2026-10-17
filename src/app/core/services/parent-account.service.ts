import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { skipGlobalLoading } from '../interceptors/loading-context';
import { ApiResult } from '../models/api-result.model';
import {
  ParentAccountDetail,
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

/** SuperAdmin → Parent accounts (AdminParentAccountsController). Read-only. */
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
}
