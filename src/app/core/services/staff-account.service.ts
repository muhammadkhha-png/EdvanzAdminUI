import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CALLER_HANDLES_ERRORS, skipGlobalLoading } from '../interceptors/loading-context';
import { ApiResult } from '../models/api-result.model';
import { PaginatedResponse } from '../models/paginated-response.model';

/**
 * One console STAFF account (role SupportAdmin, 2026-12-01): signs in to this console and works
 * with student accounts and parent accounts only. `userId` is the User.Id the password reset
 * (auth/admin/force-change-password) takes.
 */
export interface StaffAccount {
  userId: number;
  fullName: string;
  userName: string;
  role: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  lastActivityAt: string | null;
}

export interface CreateStaffAccountRequest {
  fullName: string;
  userName: string;
  password: string;
}

/** The changed row plus the server's sentence, which says exactly what happened. */
export interface StaffAccountActionResult {
  account: StaffAccount;
  message: string;
}

/** SuperAdmin → Staff accounts (AdminStaffAccountsController, api/admin/staff-accounts). */
@Injectable({ providedIn: 'root' })
export class StaffAccountService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/admin/staff-accounts`;

  /** GET admin/staff-accounts — newest first, active and deactivated. */
  list(page = 1, pageSize = 100): Observable<PaginatedResponse<StaffAccount[]>> {
    const params = new HttpParams().set('page', page).set('pageSize', pageSize);
    return this.http
      .get<ApiResult<PaginatedResponse<StaffAccount[]>>>(this.base, { params, context: skipGlobalLoading() })
      .pipe(map((r) => r.data));
  }

  /** POST admin/staff-accounts — the caller shows the server's refusal (taken username, bad name) in the form. */
  create(req: CreateStaffAccountRequest): Observable<StaffAccountActionResult> {
    return this.http
      .post<ApiResult<StaffAccount>>(this.base, req, {
        context: skipGlobalLoading().set(CALLER_HANDLES_ERRORS, true),
      })
      .pipe(map((r) => ({ account: r.data, message: r.message ?? '' })));
  }

  /** POST admin/staff-accounts/{id}/deactivate — signs them out and blocks sign-in. */
  deactivate(userId: number): Observable<StaffAccountActionResult> {
    return this.act(`${this.base}/${userId}/deactivate`);
  }

  /** POST admin/staff-accounts/{id}/reactivate — they can sign in again with their password. */
  reactivate(userId: number): Observable<StaffAccountActionResult> {
    return this.act(`${this.base}/${userId}/reactivate`);
  }

  private act(url: string): Observable<StaffAccountActionResult> {
    return this.http
      .post<ApiResult<StaffAccount>>(url, {}, { context: skipGlobalLoading().set(CALLER_HANDLES_ERRORS, true) })
      .pipe(map((r) => ({ account: r.data, message: r.message ?? '' })));
  }
}
