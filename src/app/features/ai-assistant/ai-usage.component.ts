import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AiAssistantAdminService } from '../../core/services/ai-assistant-admin.service';
import { AiUsageReport } from '../../core/models/ai-assistant.model';
import { TeacherLookupItem } from '../../core/models/teacher.model';
import { FilterChipOption, FilterChipsComponent } from '../../shared/ui/filter-chips.component';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { AiUiLangService } from './ai-ui-lang';
import { aiT, daysPhrase } from './ai-assistant.messages';
import { ACCOUNT_ROLE_LABELS } from './ai-labels';
import { cairoToday, daysInclusive, formatCount, formatDayLang, formatUsd, ltr, monthStartOf } from './ai-format';
import { AiDayBarsComponent, DayMetric } from './ai-day-bars.component';
import { AiTeacherInputComponent } from './ai-teacher-input.component';

const PAGE_SIZE = 50;
const MAX_RANGE_DAYS = 93;

/**
 * Usage and cost over a date range (default: this month, Cairo days). Totals, one measure per day
 * (questions or cost, as columns or as a table), the heaviest accounts, and a page of
 * (teacher, day) rows. The cost is the server's estimate from real token counts; nothing is summed
 * or derived here — every figure on screen is one the server sent.
 */
@Component({
  selector: 'app-ai-usage',
  standalone: true,
  imports: [RouterLink, FilterChipsComponent, SkeletonRowsComponent, AiDayBarsComponent, AiTeacherInputComponent],
  templateUrl: './ai-usage.component.html',
  styleUrl: './ai-usage.component.css',
})
export class AiUsageComponent implements OnInit {
  private readonly service = inject(AiAssistantAdminService);
  private readonly langStore = inject(AiUiLangService);

  readonly teachers = input<TeacherLookupItem[] | null>(null);
  readonly teachersFailed = input(false);

  protected readonly lang = this.langStore.lang;

  // The boxes (what the admin is typing) …
  protected readonly fromInput = signal(monthStartOf(cairoToday()));
  protected readonly toInput = signal(cairoToday());
  protected readonly teacherInput = signal<number | null>(null);
  protected readonly teacherUnreadable = signal(false);
  protected readonly rangeError = signal<string | null>(null);

  // … and what the shown report was asked with.
  private readonly applied = signal<{ from: string; to: string; teacherId: number | null; page: number } | null>(null);

  protected readonly report = signal<AiUsageReport | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly metric = signal<DayMetric>('questions');
  protected readonly view = signal<'chart' | 'table'>('chart');

  protected readonly formatUsd = formatUsd;
  protected readonly formatCount = formatCount;

  protected readonly metricChips = computed<FilterChipOption<DayMetric>[]>(() => [
    { value: 'questions', label: this.t('metricQuestions') },
    { value: 'cost', label: this.t('metricCost') },
  ]);

  protected readonly showingText = computed(() => {
    const a = this.applied();
    const r = this.report();
    if (!a || !r) return '';
    const lang = this.lang();
    const from = formatDayLang(r.from, lang, true);
    const to = formatDayLang(r.to, lang, true);
    if (a.teacherId == null) return this.t('usageShowing', { from, to });
    const name = this.teachers()?.find((x) => x.id === a.teacherId)?.fullName;
    const teacher = name ? `${name} (${ltr(`#${a.teacherId}`)})` : ltr(`#${a.teacherId}`);
    return this.t('usageShowingTeacher', { from, to, teacher });
  });

  protected readonly pager = computed(() => {
    const rows = this.report()?.rows;
    if (!rows || rows.totalCount === 0) return null;
    const from = (rows.page - 1) * rows.pageSize + 1;
    const to = Math.min(rows.page * rows.pageSize, rows.totalCount);
    return {
      text: this.t('pagerText', { from, to, total: rows.totalCount.toLocaleString('en-US') }),
      hasPrev: rows.page > 1,
      hasNext: rows.page < rows.totalPages,
    };
  });

  ngOnInit(): void {
    this.show();
  }

  protected t(key: string, params: Record<string, string | number> = {}): string {
    return aiT(this.lang(), key, params);
  }

  protected roleLabel(role: string): string {
    return ACCOUNT_ROLE_LABELS[this.lang()][role] ?? role;
  }

  protected day(day: string): string {
    return formatDayLang(day, this.lang(), true);
  }

  protected setPreset(preset: 'thisMonth' | 'lastMonth' | 'last7'): void {
    const today = cairoToday();
    if (preset === 'thisMonth') {
      this.fromInput.set(monthStartOf(today));
      this.toInput.set(today);
    } else if (preset === 'last7') {
      this.fromInput.set(shiftDay(today, -6));
      this.toInput.set(today);
    } else {
      const lastOfPrev = shiftDay(monthStartOf(today), -1);
      this.fromInput.set(monthStartOf(lastOfPrev));
      this.toInput.set(lastOfPrev);
    }
    this.show();
  }

  protected onSubmit(e: Event): void {
    e.preventDefault();
    this.show();
  }

  /** Validate the range, then load page 1. */
  protected show(): void {
    if (this.teacherUnreadable()) {
      this.rangeError.set(this.t('ovTeacherIdInvalid'));
      return;
    }
    const from = this.fromInput();
    const to = this.toInput();
    if (!from || !to) {
      this.rangeError.set(this.t('usageRangeMissing'));
      return;
    }
    const n = daysInclusive(from, to);
    if (Number.isNaN(n) || n < 1) {
      this.rangeError.set(this.t('usageRangeOrder'));
      return;
    }
    if (n > MAX_RANGE_DAYS) {
      this.rangeError.set(this.t('usageRangeTooLong', { n: daysPhrase(this.lang(), n) }));
      return;
    }
    this.rangeError.set(null);
    this.load({ from, to, teacherId: this.teacherInput(), page: 1 });
  }

  protected goPage(delta: number): void {
    const a = this.applied();
    if (!a || this.loading()) return;
    this.load({ ...a, page: Math.max(1, a.page + delta) });
  }

  protected retry(): void {
    const a = this.applied();
    if (a) this.load(a);
    else this.show();
  }

  private load(q: { from: string; to: string; teacherId: number | null; page: number }): void {
    this.applied.set(q);
    this.loading.set(true);
    this.error.set(null);
    this.service
      .getUsage(
        { from: q.from, to: q.to, teacherId: q.teacherId, page: q.page, pageSize: PAGE_SIZE },
        { lang: this.lang(), callerHandlesErrors: true, quiet: true },
      )
      .subscribe({
        next: (r) => {
          // A slower, older answer never replaces a newer question's.
          if (this.applied() !== q) return;
          this.report.set(r);
          this.loading.set(false);
        },
        error: (e) => {
          if (this.applied() !== q) return;
          this.loading.set(false);
          this.error.set(e?.error?.message ?? this.t('usageFailed'));
        },
      });
  }
}

/** "YYYY-MM-DD" moved by whole days (calendar arithmetic, no time zone involved). */
function shiftDay(day: string, delta: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
