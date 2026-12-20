import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { AiAssistantAdminService } from '../../core/services/ai-assistant-admin.service';
import { ZakiQuestion } from '../../core/models/ai-assistant.model';
import { PaginatedResponse } from '../../core/models/paginated-response.model';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { AiUiLangService } from './ai-ui-lang';
import { aiT } from './ai-assistant.messages';
import { cairoToday, formatCount, formatDateTimeLang, formatDayLang, ltr } from './ai-format';

type Preset = 'today' | 'last7' | 'last30';
type Role = 'all' | 'teacher' | 'assistant' | 'centre' | 'centreAssistant';
const PAGE_SIZE = 50;

/**
 * «زكي» → All questions (2026-12-21, owner: «مش لاقي الأسئلة»): every question in a range, newest first, with the
 * date, the teacher, and who asked (teacher / assistant / centre / centre assistant). Filter by who asked, by one
 * teacher (click the teacher's name) or by words in the question. The server logs every read.
 */
@Component({
  selector: 'app-ai-all-questions',
  standalone: true,
  imports: [SkeletonRowsComponent],
  templateUrl: './ai-all-questions.component.html',
  styleUrl: './ai-questions.component.css',
})
export class AiAllQuestionsComponent implements OnInit {
  private readonly service = inject(AiAssistantAdminService);
  private readonly langStore = inject(AiUiLangService);
  protected readonly lang = this.langStore.lang;

  protected readonly roles: Role[] = ['all', 'teacher', 'assistant', 'centre', 'centreAssistant'];
  protected readonly preset = signal<Preset>('last7');
  protected readonly role = signal<Role>('all');
  protected readonly search = signal('');
  protected readonly teacher = signal<{ id: number; name: string } | null>(null);
  protected readonly range = computed(() => {
    const to = cairoToday();
    const p = this.preset();
    return { from: p === 'today' ? to : shiftDay(to, p === 'last7' ? -6 : -29), to };
  });

  protected readonly result = signal<PaginatedResponse<ZakiQuestion[]> | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly page = signal(1);
  protected readonly shownAnswers = signal<Set<number>>(new Set());

  protected readonly formatCount = formatCount;
  protected readonly ltr = ltr;
  private requestId = 0;

  ngOnInit(): void {
    this.load(1);
  }

  protected t(key: string, params: Record<string, string | number> = {}): string {
    return aiT(this.lang(), key, params);
  }

  protected rangeText(): string {
    const r = this.range();
    return r.from === r.to
      ? formatDayLang(r.to, this.lang(), true)
      : `${formatDayLang(r.from, this.lang(), true)} – ${formatDayLang(r.to, this.lang(), true)}`;
  }

  protected when(iso: string): string {
    return formatDateTimeLang(iso, this.lang());
  }

  protected roleName(r: string): string {
    return this.t('aqRole_' + (['teacher', 'assistant', 'centre', 'centreAssistant'].includes(r) ? r : 'other'));
  }

  protected setPreset(p: Preset): void {
    if (this.preset() === p) return;
    this.preset.set(p);
    this.load(1);
  }

  protected setRole(r: Role): void {
    if (this.role() === r) return;
    this.role.set(r);
    this.load(1);
  }

  protected onSearchInput(e: Event): void {
    this.search.set((e.target as HTMLInputElement).value);
  }

  protected runSearch(e?: Event): void {
    e?.preventDefault();
    this.load(1);
  }

  protected clearSearch(): void {
    if (!this.search()) return;
    this.search.set('');
    this.load(1);
  }

  protected onlyTeacher(q: ZakiQuestion): void {
    this.teacher.set({ id: q.teacherId, name: q.teacherName });
    this.load(1);
  }

  protected allTeachers(): void {
    this.teacher.set(null);
    this.load(1);
  }

  protected goPage(delta: number): void {
    const r = this.result();
    if (!r || this.loading()) return;
    const next = Math.min(Math.max(1, this.page() + delta), Math.max(1, r.totalPages));
    if (next !== this.page()) this.load(next);
  }

  protected toggleAnswer(id: number): void {
    const s = new Set(this.shownAnswers());
    if (s.has(id)) s.delete(id);
    else s.add(id);
    this.shownAnswers.set(s);
  }

  protected load(page: number): void {
    const id = ++this.requestId;
    this.page.set(page);
    this.loading.set(true);
    this.error.set(null);
    this.service
      .getAllQuestions(
        {
          ...this.range(),
          page,
          pageSize: PAGE_SIZE,
          role: this.role(),
          teacherId: this.teacher()?.id,
          search: this.search().trim() || undefined,
        },
        { lang: this.lang(), callerHandlesErrors: true, quiet: true },
      )
      .subscribe({
        next: (r) => {
          if (id !== this.requestId) return;
          this.result.set(r);
          this.shownAnswers.set(new Set());
          this.loading.set(false);
        },
        error: (e) => {
          if (id !== this.requestId) return;
          this.loading.set(false);
          this.error.set(e?.error?.message ?? this.t('aqFailed'));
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
