import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CALLER_HANDLES_ERRORS, skipGlobalLoading } from '../interceptors/loading-context';
import { ApiResult } from '../models/api-result.model';
import { TrialContact, TrialFilter, TrialList } from '../models/trial.model';

/** New trials (AdminTrialsController): the list and the team's follow-up. SuperAdmin and SupportAdmin. */
@Injectable({ providedIn: 'root' })
export class TrialService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/admin/trials`;

  /** GET admin/trials — one page plus the count of every filter for the same search. */
  getTrials(q: { page: number; pageSize: number; search: string; filter: TrialFilter; beforeTrialId?: number }): Observable<TrialList> {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize).set('filter', q.filter);
    if (q.search) params = params.set('search', q.search);
    if (q.beforeTrialId) params = params.set('beforeTrialId', q.beforeTrialId);
    return this.http
      .get<ApiResult<TrialList>>(this.base, { params, context: skipGlobalLoading() })
      .pipe(map((r) => r.data));
  }

  /** PUT admin/trials/{teacherId}/contact — a field left out is unchanged; an empty note clears it. */
  saveContact(teacherId: number, change: { contacted?: boolean; note?: string }): Observable<TrialContact> {
    return this.http
      .put<ApiResult<TrialContact>>(`${this.base}/${teacherId}/contact`, change, {
        context: skipGlobalLoading().set(CALLER_HANDLES_ERRORS, true),
      })
      .pipe(map((r) => r.data));
  }
}
