import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { AiAssistantAdminService } from '../../core/services/ai-assistant-admin.service';
import { ZakiConversation, ZakiQuestionTeacher } from '../../core/models/ai-assistant.model';
import { PaginatedResponse } from '../../core/models/paginated-response.model';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { AiUiLangService } from './ai-ui-lang';
import { aiT } from './ai-assistant.messages';
import { cairoToday, formatCount, formatDateTimeLang, formatDayLang, ltr, monthStartOf, timeAgoLang } from './ai-format';

type Preset = 'last7' | 'last30' | 'thisMonth';
const PAGE_SIZE = 10;

/**
 * «زكي» → Questions by teacher (2026-12-20): which teachers asked in a range, then one teacher's
 * full conversations (the question, who asked it, and the assistant's answer). The server logs every
 * conversation read; this page only shows what it sent.
 */
@Component({
  selector: 'app-ai-questions',
  standalone: true,
  imports: [SkeletonRowsComponent],
  templateUrl: './ai-questions.component.html',
  styleUrl: './ai-questions.component.css',
})
export class AiQuestionsComponent implements OnInit {
  private readonly service = inject(AiAssistantAdminService);
  private readonly langStore = inject(AiUiLangService);
  protected readonly lang = this.langStore.lang;

  protected readonly preset = signal<Preset>('last7');
  protected readonly range = computed(() => {
    const to = cairoToday();
    const p = this.preset();
    if (p === 'thisMonth') return { from: monthStartOf(to), to };
    return { from: shiftDay(to, p === 'last7' ? -6 : -29), to };
  });

  protected readonly teachers = signal<ZakiQuestionTeacher[] | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly openTeacher = signal<ZakiQuestionTeacher | null>(null);
  protected readonly conversations = signal<PaginatedResponse<ZakiConversation[]> | null>(null);
  protected readonly convLoading = signal(false);
  protected readonly convError = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly shownAnswers = signal<Set<number>>(new Set());

  protected readonly formatCount = formatCount;
  protected readonly ltr = ltr;
  private requestId = 0;

  ngOnInit(): void {
    this.loadTeachers();
  }

  protected t(key: string, params: Record<string, string | number> = {}): string {
    return aiT(this.lang(), key, params);
  }

  protected rangeText(): string {
    const r = this.range();
    return `${formatDayLang(r.from, this.lang(), true)} – ${formatDayLang(r.to, this.lang(), true)}`;
  }

  protected ago(iso: string): string {
    return timeAgoLang(iso, this.lang());
  }

  protected when(iso: string): string {
    return formatDateTimeLang(iso, this.lang());
  }

  protected role(r: string): string {
    return this.t('qRole_' + (['teacher', 'assistant', 'centre'].includes(r) ? r : 'other'));
  }

  protected setPreset(p: Preset): void {
    if (this.preset() === p) return;
    this.preset.set(p);
    if (this.openTeacher()) this.loadConversations(1);
    else this.loadTeachers();
  }

  protected loadTeachers(): void {
    const id = ++this.requestId;
    this.loading.set(true);
    this.error.set(null);
    this.service
      .getQuestionTeachers(this.range(), { lang: this.lang(), callerHandlesErrors: true, quiet: true })
      .subscribe({
        next: (rows) => {
          if (id !== this.requestId) return;
          this.teachers.set(rows);
          this.loading.set(false);
        },
        error: (e) => {
          if (id !== this.requestId) return;
          this.loading.set(false);
          this.error.set(e?.error?.message ?? this.t('qFailed'));
        },
      });
  }

  protected open(t: ZakiQuestionTeacher): void {
    this.openTeacher.set(t);
    this.conversations.set(null);
    this.shownAnswers.set(new Set());
    this.loadConversations(1);
  }

  protected back(): void {
    this.requestId++;
    this.openTeacher.set(null);
    this.conversations.set(null);
    this.convError.set(null);
    this.convLoading.set(false);
    this.loadTeachers();
  }

  protected goPage(delta: number): void {
    const c = this.conversations();
    if (!c || this.convLoading()) return;
    const next = Math.min(Math.max(1, this.page() + delta), Math.max(1, c.totalPages));
    if (next !== this.page()) this.loadConversations(next);
  }

  protected toggleAnswer(id: number): void {
    const s = new Set(this.shownAnswers());
    if (s.has(id)) s.delete(id);
    else s.add(id);
    this.shownAnswers.set(s);
  }

  protected loadConversations(page: number): void {
    const teacher = this.openTeacher();
    if (!teacher) return;
    const id = ++this.requestId;
    this.page.set(page);
    this.convLoading.set(true);
    this.convError.set(null);
    this.service
      .getTeacherConversations(
        teacher.teacherId,
        { ...this.range(), page, pageSize: PAGE_SIZE },
        { lang: this.lang(), callerHandlesErrors: true, quiet: true },
      )
      .subscribe({
        next: (r) => {
          if (id !== this.requestId) return;
          this.conversations.set(r);
          this.convLoading.set(false);
        },
        error: (e) => {
          if (id !== this.requestId) return;
          this.convLoading.set(false);
          this.convError.set(e?.error?.message ?? this.t('qConvFailed'));
        },
      });
  }
}

/** "YYYY-MM-DD" moved by whole days (calendar arithmetic, no time zone involved). */
function shiftDay(day: string, delta: number): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
