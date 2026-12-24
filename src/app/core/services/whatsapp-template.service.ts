import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CALLER_HANDLES_ERRORS, skipGlobalLoading } from '../interceptors/loading-context';
import { ApiResult } from '../models/api-result.model';

/** One placeholder a WhatsApp text may use, written in the text as {name}. */
export interface WhatsAppTemplatePlaceholder {
  name: string;
  required: boolean;
  /** What the preview fills it with. */
  sample: string;
}

/** One SuperAdmin-editable WhatsApp text (GET /api/admin/whatsapp-templates). */
export interface WhatsAppTemplate {
  key: string;
  group: 'absence' | 'class' | 'report' | 'replies' | 'invite' | string;
  language: string;
  placeholders: WhatsAppTemplatePlaceholder[];
  /** Words the text must keep (the stop / restart keywords). */
  requiredWords: string[];
  defaultBody: string;
  /** The text in force: the saved edit, else the default. */
  body: string;
  isCustom: boolean;
  updatedAt: string | null;
  updatedByUserId: number | null;
  /** Send back on save; null while the default is in force. */
  rowVersion: string | null;
}

export interface WhatsAppTemplateProblem {
  code: string;
  name: string | null;
  /** The server's sentence saying what to fix. */
  message: string;
}

export interface WhatsAppTemplatePreview {
  text: string;
  canSave: boolean;
  problems: WhatsAppTemplateProblem[];
}

/**
 * SuperAdmin WhatsApp message templates — api/admin/whatsapp-templates (API 2026-12-03).
 * A missing saved edit = the built-in text; a save is in force within a minute, no deploy.
 */
@Injectable({ providedIn: 'root' })
export class WhatsAppTemplateService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBaseUrl}/admin/whatsapp-templates`;

  list(): Observable<WhatsAppTemplate[]> {
    return this.http.get<ApiResult<WhatsAppTemplate[]>>(this.base).pipe(map((r) => r.data));
  }

  /** Save an edit. A refusal (400 names the placeholder / 409 someone saved meanwhile) is toasted globally. */
  save(key: string, body: string, rowVersion: string | null): Observable<ApiResult<WhatsAppTemplate>> {
    return this.http.put<ApiResult<WhatsAppTemplate>>(`${this.base}/${encodeURIComponent(key)}`, {
      body,
      language: 'ar',
      rowVersion,
    });
  }

  /** Live preview while typing — never toasts and never shows the full-screen overlay. */
  preview(key: string, body: string): Observable<WhatsAppTemplatePreview> {
    return this.http
      .post<ApiResult<WhatsAppTemplatePreview>>(
        `${this.base}/preview`,
        { key, body, language: 'ar' },
        { context: skipGlobalLoading().set(CALLER_HANDLES_ERRORS, true) },
      )
      .pipe(map((r) => r.data));
  }

  /** Back to the built-in text (idempotent). */
  reset(key: string): Observable<ApiResult<WhatsAppTemplate>> {
    return this.http.delete<ApiResult<WhatsAppTemplate>>(`${this.base}/${encodeURIComponent(key)}`, {
      params: { language: 'ar' },
    });
  }
}
