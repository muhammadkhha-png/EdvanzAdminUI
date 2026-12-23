import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiResult } from '../models/api-result.model';
import { PaginatedResponse } from '../models/paginated-response.model';
import {
  AiAssistantBudget,
  AiAssistantLimits,
  AiAssistantLimitsUpdate,
  AiAssistantSettings,
  AiAssistantTeacherOverride,
  AiAssistantTeacherOverrideUpdate,
  AiUsageQuery,
  AiUsageReport,
  ConnectionCheckResult,
  ConnectionPing,
  IssueReportDetail,
  IssueReportQuery,
  IssueReportRow,
  IssueReportSummary,
  IssueReportUpdate,
  ZakiConversation,
  ZakiQuestion,
  ZakiQuestionTeacher,
} from '../models/ai-assistant.model';
import { CALLER_HANDLES_ERRORS, SKIP_GLOBAL_LOADING } from '../interceptors/loading-context';

/** How a call is sent and how it fails. */
export interface AiCallOptions {
  /** Sent as Accept-Language, so the server's sentences come back in the page's language. */
  lang: 'en' | 'ar';
  /** The caller renders the failure itself (no global toast, no 403 redirect). */
  callerHandlesErrors?: boolean;
  /** No full-screen overlay (background or in-panel loads). */
  quiet?: boolean;
}

/**
 * SuperAdmin → the in-app assistant (2026-12-16): bug reports, settings, budget, usage and the
 * connection check. Every payload is read through the standard `data` envelope.
 */
@Injectable({ providedIn: 'root' })
export class AiAssistantAdminService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;
  private readonly root = `${this.base}/admin/ai-assistant`;

  // ── Questions per teacher (2026-12-20) ─────────────────────────────────────

  /** GET api/admin/ai-assistant/questions/teachers — teachers who asked, most questions first (Cairo days). */
  getQuestionTeachers(q: { from: string; to: string }, o: AiCallOptions): Observable<ZakiQuestionTeacher[]> {
    const params = new HttpParams().set('from', q.from).set('to', q.to);
    return this.http
      .get<ApiResult<ZakiQuestionTeacher[]>>(`${this.root}/questions/teachers`, {
        params,
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data ?? []));
  }

  /** GET api/admin/ai-assistant/questions/teachers/{id} — full conversations, newest first. Each read is logged. */
  /** Every question asked to Zaki in a range, newest first (2026-12-21). Each read is logged by the server. */
  getAllQuestions(
    q: { from: string; to: string; page: number; pageSize: number; role?: string; teacherId?: number; search?: string },
    o: AiCallOptions,
  ): Observable<PaginatedResponse<ZakiQuestion[]>> {
    let params = new HttpParams().set('from', q.from).set('to', q.to).set('page', q.page).set('pageSize', q.pageSize);
    if (q.role && q.role !== 'all') params = params.set('role', q.role);
    if (q.teacherId) params = params.set('teacherId', q.teacherId);
    if (q.search) params = params.set('search', q.search);
    return this.http
      .get<ApiResult<PaginatedResponse<ZakiQuestion[]>>>(`${this.root}/questions`, {
        params,
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  getTeacherConversations(
    teacherId: number,
    q: { from: string; to: string; page: number; pageSize: number },
    o: AiCallOptions,
  ): Observable<PaginatedResponse<ZakiConversation[]>> {
    const params = new HttpParams().set('from', q.from).set('to', q.to).set('page', q.page).set('pageSize', q.pageSize);
    return this.http
      .get<ApiResult<PaginatedResponse<ZakiConversation[]>>>(`${this.root}/questions/teachers/${teacherId}`, {
        params,
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  // ── Bug reports ─────────────────────────────────────────────────────────────

  /** GET api/admin/ai-assistant/reports — newest first. */
  getReports(q: IssueReportQuery, o: AiCallOptions): Observable<PaginatedResponse<IssueReportRow[]>> {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize);
    if (q.status) params = params.set('status', q.status);
    if (q.type) params = params.set('type', q.type);
    if (q.search) params = params.set('search', q.search);
    return this.http
      .get<ApiResult<PaginatedResponse<IssueReportRow[]>>>(`${this.root}/reports`, {
        params,
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  /** GET api/admin/ai-assistant/reports/summary — counts per status. */
  getReportSummary(o: AiCallOptions): Observable<IssueReportSummary> {
    return this.http
      .get<ApiResult<IssueReportSummary>>(`${this.root}/reports/summary`, {
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  /** GET api/admin/ai-assistant/reports/{id} — the report with its consented chat. */
  getReport(id: number, o: AiCallOptions): Observable<IssueReportDetail> {
    return this.http
      .get<ApiResult<IssueReportDetail>>(`${this.root}/reports/${id}`, {
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  /**
   * PUT api/admin/ai-assistant/reports/{id}. Only the keys present are changed. A new reply, or
   * moving the report to done, notifies the reporter. Returns the server's message with the row.
   */
  updateReport(id: number, body: IssueReportUpdate, o: AiCallOptions): Observable<{ row: IssueReportDetail; message: string | null }> {
    return this.http
      .put<ApiResult<IssueReportDetail>>(`${this.root}/reports/${id}`, body, {
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => ({ row: r.data, message: r.message ?? null })));
  }

  /**
   * GET api/files/{fileId}/url — a short-lived link to the screenshot (owner + SuperAdmin only).
   * The API answers `data` = the link itself (a string, as every other caller of this route reads it).
   */
  getFileUrl(fileId: string, o: AiCallOptions): Observable<string> {
    return this.http
      .get<ApiResult<string | { url?: string } | null>>(`${this.base}/files/${encodeURIComponent(fileId)}/url`, {
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => (typeof r.data === 'string' ? r.data : (r.data?.url ?? ''))));
  }

  // ── Settings, budget and overrides ──────────────────────────────────────────

  /** GET api/admin/ai-assistant/settings. */
  getSettings(o: AiCallOptions): Observable<AiAssistantSettings> {
    return this.http
      .get<ApiResult<AiAssistantSettings>>(`${this.root}/settings`, {
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  /** PUT api/admin/ai-assistant/settings/limits. */
  updateLimits(body: AiAssistantLimitsUpdate, o: AiCallOptions): Observable<AiAssistantLimits> {
    return this.http
      .put<ApiResult<AiAssistantLimits>>(`${this.root}/settings/limits`, body, {
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  /** PUT api/admin/ai-assistant/settings/budget — the server clamps the ceiling to its maximum. */
  updateBudget(ceilingUsd: number, o: AiCallOptions): Observable<AiAssistantBudget> {
    return this.http
      .put<ApiResult<AiAssistantBudget>>(`${this.root}/settings/budget`, { ceilingUsd }, {
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  /** PUT api/admin/ai-assistant/settings/teachers/{teacherId} — creates or replaces the override. */
  saveTeacherOverride(
    teacherId: number,
    body: AiAssistantTeacherOverrideUpdate,
    o: AiCallOptions,
  ): Observable<AiAssistantTeacherOverride> {
    return this.http
      .put<ApiResult<AiAssistantTeacherOverride>>(`${this.root}/settings/teachers/${teacherId}`, body, {
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  /** DELETE api/admin/ai-assistant/settings/teachers/{teacherId} — back to the global limits. */
  deleteTeacherOverride(teacherId: number, o: AiCallOptions): Observable<boolean> {
    return this.http
      .delete<ApiResult<{ deleted: boolean }>>(`${this.root}/settings/teachers/${teacherId}`, {
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => !!r.data?.deleted));
  }

  // ── Usage and cost ──────────────────────────────────────────────────────────

  /** GET api/admin/ai-assistant/usage — totals, days, top users and a page of (teacher, day) rows. */
  getUsage(q: AiUsageQuery, o: AiCallOptions): Observable<AiUsageReport> {
    let params = new HttpParams()
      .set('from', q.from)
      .set('to', q.to)
      .set('page', q.page)
      .set('pageSize', q.pageSize);
    if (q.teacherId != null) params = params.set('teacherId', q.teacherId);
    return this.http
      .get<ApiResult<AiUsageReport>>(`${this.root}/usage`, {
        params,
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  // ── Connection check ────────────────────────────────────────────────────────

  /** GET api/admin/ai/connection-check — works while the assistant is switched off; once a minute. */
  checkConnection(ping: ConnectionPing, o: AiCallOptions): Observable<ConnectionCheckResult> {
    return this.http
      .get<ApiResult<ConnectionCheckResult>>(`${this.base}/admin/ai/connection-check`, {
        params: { ping },
        headers: this.headers(o),
        context: this.context(o),
      })
      .pipe(map((r) => r.data));
  }

  private headers(o: AiCallOptions): Record<string, string> {
    return { 'Accept-Language': o.lang };
  }

  private context(o: AiCallOptions): HttpContext {
    let ctx = new HttpContext();
    if (o.callerHandlesErrors) ctx = ctx.set(CALLER_HANDLES_ERRORS, true);
    if (o.quiet) ctx = ctx.set(SKIP_GLOBAL_LOADING, true);
    return ctx;
  }
}
