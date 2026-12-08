import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, shareReplay, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CALLER_HANDLES_ERRORS, SKIP_GLOBAL_LOADING } from '../interceptors/loading-context';
import { ApiResult } from '../models/api-result.model';
import { GovernorateDto } from '../models/governorate.model';

/**
 * The governorate catalogue, fetched once per page load from the API (the one
 * source — the console keeps no copy of its own). A failed fetch is NOT cached,
 * so the next picker that opens tries again.
 */
@Injectable({ providedIn: 'root' })
export class GovernorateService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;
  private cache$: Observable<GovernorateDto[]> | null = null;

  /** GET /api/teacher/governorates — 27 rows, already in picker order. */
  getGovernorates(): Observable<GovernorateDto[]> {
    if (!this.cache$) {
      this.cache$ = this.http
        .get<ApiResult<GovernorateDto[]>>(`${this.base}/teacher/governorates`, {
          // The picker shows its own inline "could not load" line; no global toast.
          context: new HttpContext().set(CALLER_HANDLES_ERRORS, true).set(SKIP_GLOBAL_LOADING, true),
        })
        .pipe(
          map((r) => [...(r.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder)),
          catchError((e) => {
            this.cache$ = null;
            return throwError(() => e);
          }),
          shareReplay({ bufferSize: 1, refCount: false }),
        );
    }
    return this.cache$;
  }
}
