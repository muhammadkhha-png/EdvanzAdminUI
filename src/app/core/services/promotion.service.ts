import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CALLER_HANDLES_ERRORS, skipGlobalLoading } from '../interceptors/loading-context';
import { ApiResult } from '../models/api-result.model';
import { AdminPromotion, SavePromotionRequest, UploadedFile } from '../models/promotion.model';

/**
 * SuperAdmin → Ads (`api/admin/promotions`, 2026-12-02). Every write opts out of the global
 * error toast: the form shows the server's refusal where the work is, as a specific sentence.
 */
@Injectable({ providedIn: 'root' })
export class PromotionService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  /** GET admin/promotions — every ad with its state and its view / close / WhatsApp counts. */
  list(): Observable<AdminPromotion[]> {
    return this.http
      .get<ApiResult<AdminPromotion[]>>(`${this.base}/admin/promotions`, {
        context: skipGlobalLoading().set(CALLER_HANDLES_ERRORS, true),
      })
      .pipe(map((r) => r.data ?? []));
  }

  /** POST admin/promotions — a new ad is always OFF until switched on. */
  create(body: SavePromotionRequest): Observable<AdminPromotion> {
    return this.http
      .post<ApiResult<AdminPromotion>>(`${this.base}/admin/promotions`, body, { context: this.quiet() })
      .pipe(map((r) => r.data));
  }

  /** PUT admin/promotions/{id} — the whole form, with the loaded rowVersion. */
  update(id: number, body: SavePromotionRequest): Observable<AdminPromotion> {
    return this.http
      .put<ApiResult<AdminPromotion>>(`${this.base}/admin/promotions/${id}`, body, { context: this.quiet() })
      .pipe(map((r) => r.data));
  }

  /** PUT admin/promotions/{id}/enabled — switch on or off. */
  setEnabled(id: number, isEnabled: boolean): Observable<AdminPromotion> {
    return this.http
      .put<ApiResult<AdminPromotion>>(`${this.base}/admin/promotions/${id}/enabled`, { isEnabled }, { context: this.quiet() })
      .pipe(map((r) => r.data));
  }

  /** DELETE admin/promotions/{id} — kept as history on the server; its picture is released for cleanup. */
  delete(id: number): Observable<boolean> {
    return this.http
      .delete<ApiResult<boolean>>(`${this.base}/admin/promotions/${id}`, { context: this.quiet() })
      .pipe(map((r) => r.data));
  }

  /**
   * POST api/upload (multipart: `files` + `category=PromotionImage`). The file stays Pending until
   * the ad is saved with its fileId; an unsaved upload is reaped by the server's cleanup job.
   */
  uploadImage(file: File): Observable<UploadedFile> {
    const form = new FormData();
    form.append('files', file, file.name);
    form.append('category', 'PromotionImage');
    return this.http
      .post<ApiResult<UploadedFile[]>>(`${this.base}/upload`, form, { context: this.quiet() })
      .pipe(map((r) => r.data[0]));
  }

  /**
   * GET api/files/{fileId}/url — a short-lived signed URL an <img> can load without the bearer
   * (the gated `/api/files/{id}` itself needs the bearer, which an <img> cannot send).
   */
  signedUrl(fileId: string): Observable<string> {
    return this.http
      .get<ApiResult<string>>(`${this.base}/files/${encodeURIComponent(fileId)}/url`, { context: this.quiet() })
      .pipe(map((r) => r.data));
  }

  private quiet() {
    return skipGlobalLoading().set(CALLER_HANDLES_ERRORS, true);
  }
}
