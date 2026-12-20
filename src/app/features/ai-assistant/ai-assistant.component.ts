import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AiAssistantAdminService } from '../../core/services/ai-assistant-admin.service';
import { TeacherService } from '../../core/services/teacher.service';
import { ToastService } from '../../core/services/toast.service';
import { AiAssistantSettings, AiAssistantTeacherOverride } from '../../core/models/ai-assistant.model';
import { TeacherLookupItem } from '../../core/models/teacher.model';
import { StatusPillComponent } from '../../shared/ui/status-pill.component';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { CREDENTIAL_MODE_LABELS } from './ai-labels';
import { AiUiLang, AiUiLangService } from './ai-ui-lang';
import { aiT, daysPhrase } from './ai-assistant.messages';
import { formatUsd, ltr, percentOf, timeAgoLang } from './ai-format';
import { AiOverridesComponent } from './ai-overrides.component';
import { AiUsageComponent } from './ai-usage.component';
import { AiConnectionCheckComponent } from './ai-connection-check.component';
import { AiQuestionsComponent } from './ai-questions.component';
import { AiAllQuestionsComponent } from './ai-all-questions.component';

/** Whole numbers only; empty is left to `required` (or allowed, for the optional field). */
function wholeNumber(c: AbstractControl): ValidationErrors | null {
  const v = c.value;
  if (v === null || v === undefined || v === '') return null;
  return Number.isInteger(Number(v)) ? null : { wholeNumber: true };
}

/** The editable limits and their ranges (contract v2 §5). */
const LIMIT_FIELDS = [
  { key: 'dailyMessages', label: 'limDaily', hint: 'limDailyHint', min: 1, max: 500, optional: false },
  { key: 'monthlyMessages', label: 'limMonthly', hint: 'limMonthlyHint', min: 1, max: 10000, optional: false },
  { key: 'assistantDailyMessages', label: 'limAssistant', hint: 'limAssistantHint', min: 0, max: 500, optional: true },
  { key: 'reportUnits', label: 'limReportUnits', hint: 'limReportUnitsHint', min: 1, max: 20, optional: false },
  { key: 'bugReportsPerDay', label: 'limBugReports', hint: 'limBugReportsHint', min: 1, max: 50, optional: false },
] as const;

type LimitKey = (typeof LIMIT_FIELDS)[number]['key'];

/**
 * SuperAdmin → «زكي» (the in-app assistant, 2026-12-16): the switches (read-only — they are App
 * Service settings), the money budget with its editable monthly ceiling, the limits for every
 * account, per-teacher overrides, usage and cost, and the connection test. Arabic-first with the
 * EN / ع switch the teacher forms use; the server's own sentences come back in the same language.
 */
@Component({
  selector: 'app-ai-assistant',
  standalone: true,
  imports: [
    ReactiveFormsModule, RouterLink, StatusPillComponent, SkeletonRowsComponent,
    AiOverridesComponent, AiUsageComponent, AiQuestionsComponent, AiAllQuestionsComponent, AiConnectionCheckComponent,
  ],
  templateUrl: './ai-assistant.component.html',
  styleUrl: './ai-assistant.component.css',
})
export class AiAssistantComponent implements OnInit {
  private readonly service = inject(AiAssistantAdminService);
  private readonly teacherService = inject(TeacherService);
  private readonly toast = inject(ToastService);
  private readonly langStore = inject(AiUiLangService);

  protected readonly lang = this.langStore.lang;
  protected readonly settings = signal<AiAssistantSettings | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly teachers = signal<TeacherLookupItem[] | null>(null);
  protected readonly teachersFailed = signal(false);

  protected readonly limitFields = LIMIT_FIELDS;
  protected readonly limitsForm = new FormGroup({
    dailyMessages: new FormControl<number | null>(null, [Validators.required, Validators.min(1), Validators.max(500), wholeNumber]),
    monthlyMessages: new FormControl<number | null>(null, [Validators.required, Validators.min(1), Validators.max(10000), wholeNumber]),
    assistantDailyMessages: new FormControl<number | null>(null, [Validators.min(0), Validators.max(500), wholeNumber]),
    reportUnits: new FormControl<number | null>(null, [Validators.required, Validators.min(1), Validators.max(20), wholeNumber]),
    bugReportsPerDay: new FormControl<number | null>(null, [Validators.required, Validators.min(1), Validators.max(50), wholeNumber]),
  });
  protected readonly limitsBusy = signal(false);
  protected readonly limitsError = signal<string | null>(null);

  protected readonly ceilingForm = new FormGroup({ ceiling: new FormControl<number | null>(null) });
  private readonly ceilingControl = this.ceilingForm.controls.ceiling;
  protected readonly ceilingBusy = signal(false);
  protected readonly ceilingError = signal<string | null>(null);
  protected readonly ceilingNote = signal<string | null>(null);

  protected readonly formatUsd = formatUsd;

  /** The budget as words and bar widths. */
  protected readonly budgetView = computed(() => {
    const b = this.settings()?.budget;
    if (!b) return null;
    const lang = this.lang();
    const monthPct = percentOf(b.monthSpentUsd, b.ceilingUsd);
    const todayPct = percentOf(b.todaySpentUsd, b.todayAllowanceUsd);
    const monthUsed = b.ceilingUsd <= 0 || b.monthSpentUsd >= b.ceilingUsd;
    const todayUsed = !monthUsed && (b.todayAllowanceUsd <= 0 || b.todaySpentUsd >= b.todayAllowanceUsd);
    const daysLeft =
      b.daysLeftInMonth <= 1
        ? aiT(lang, 'budgetLastDay')
        : aiT(lang, 'budgetDaysLeft', { n: daysPhrase(lang, b.daysLeftInMonth) });
    return {
      monthText: aiT(lang, 'budgetOf', { spent: formatUsd(b.monthSpentUsd), limit: formatUsd(b.ceilingUsd) }),
      todayText: aiT(lang, 'budgetOf', { spent: formatUsd(b.todaySpentUsd), limit: formatUsd(b.todayAllowanceUsd) }),
      reservedText: b.monthReservedUsd > 0 ? aiT(lang, 'budgetReserved', { amount: formatUsd(b.monthReservedUsd) }) : null,
      monthPct,
      todayPct,
      monthUsed,
      todayUsed,
      daysLeft,
      max: b.ceilingMaxUsd,
    };
  });

  ngOnInit(): void {
    this.load();
    this.loadTeachers();
  }

  protected t(key: string, params: Record<string, string | number> = {}): string {
    return aiT(this.lang(), key, params);
  }

  protected setLang(lang: AiUiLang): void {
    if (lang === this.lang()) return;
    this.langStore.set(lang);
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getSettings({ lang: this.lang(), callerHandlesErrors: true }).subscribe({
      next: (s) => {
        this.settings.set(s);
        this.resetLimitsForm(s);
        this.ceilingControl.reset(s.budget.ceilingUsd);
        this.loading.set(false);
      },
      error: (e) => {
        this.loading.set(false);
        this.error.set(e?.error?.message ?? this.t('loadFailed'));
      },
    });
  }

  /** Names for the teacher boxes; a failure only loses the suggestions (an id still works). */
  private loadTeachers(): void {
    this.teacherService.getTeacherLookup().subscribe({
      next: (list) => this.teachers.set(list),
      error: () => this.teachersFailed.set(true),
    });
  }

  // ── Switches ───────────────────────────────────────────────────────────────

  protected credentialLabel(mode: string): string {
    return CREDENTIAL_MODE_LABELS[this.lang()][mode] ?? mode;
  }

  /** "Name (#42)" when the teacher list knows the id, otherwise "#42". */
  protected teacherLabel(id: number): string {
    const name = this.teachers()?.find((t) => t.id === id)?.fullName;
    return name ? `${name} (${ltr(`#${id}`)})` : ltr(`#${id}`);
  }

  protected retentionText(days: number): string {
    return daysPhrase(this.lang(), days);
  }

  // ── Limits ─────────────────────────────────────────────────────────────────

  protected limitInvalid(key: LimitKey): boolean {
    const c = this.limitsForm.controls[key];
    return c.invalid && (c.dirty || c.touched);
  }

  protected rangeText(f: (typeof LIMIT_FIELDS)[number]): string {
    return this.t('rangeError', { min: f.min, max: f.max.toLocaleString('en-US') });
  }

  protected undoLimits(): void {
    const s = this.settings();
    if (s) this.resetLimitsForm(s);
    this.limitsError.set(null);
  }

  protected saveLimits(): void {
    if (this.limitsBusy()) return;
    if (this.limitsForm.invalid) {
      this.limitsForm.markAllAsTouched();
      this.limitsError.set(this.t('limitsFixFirst'));
      return;
    }
    const v = this.limitsForm.getRawValue();
    const body = {
      dailyMessages: Number(v.dailyMessages),
      monthlyMessages: Number(v.monthlyMessages),
      assistantDailyMessages: v.assistantDailyMessages == null ? null : Number(v.assistantDailyMessages),
      reportUnits: Number(v.reportUnits),
      bugReportsPerDay: Number(v.bugReportsPerDay),
    };
    this.limitsBusy.set(true);
    this.limitsError.set(null);
    this.service.updateLimits(body, { lang: this.lang(), callerHandlesErrors: true }).subscribe({
      next: (limits) => {
        this.limitsBusy.set(false);
        this.settings.update((s) => (s ? { ...s, limits } : s));
        const s = this.settings();
        if (s) this.resetLimitsForm(s);
        this.toast.success(
          this.t('limitsSaved', {
            daily: limits.dailyMessages.toLocaleString('en-US'),
            monthly: limits.monthlyMessages.toLocaleString('en-US'),
          }),
        );
      },
      // The typed numbers stay; the server's own sentence is shown under the form.
      error: (e) => {
        this.limitsBusy.set(false);
        this.limitsError.set(e?.error?.message ?? this.t('saveFailed'));
      },
    });
  }

  private resetLimitsForm(s: AiAssistantSettings): void {
    this.limitsForm.reset({
      dailyMessages: s.limits.dailyMessages,
      monthlyMessages: s.limits.monthlyMessages,
      assistantDailyMessages: s.limits.assistantDailyMessages,
      reportUnits: s.limits.reportUnits,
      bugReportsPerDay: s.limits.bugReportsPerDay,
    });
  }

  protected limitsSavedAgo(): string | null {
    const at = this.settings()?.limits.updatedAt;
    return at ? this.t('lastSaved', { ago: timeAgoLang(at, this.lang()) }) : null;
  }

  // ── Budget ceiling ─────────────────────────────────────────────────────────

  protected ceilingDirty(): boolean {
    const b = this.settings()?.budget;
    const v = this.ceilingControl.value;
    return !!b && v !== null && v !== undefined && `${v}` !== '' && Number(v) !== b.ceilingUsd;
  }

  protected saveCeiling(): void {
    const b = this.settings()?.budget;
    if (!b || this.ceilingBusy()) return;
    const max = b.ceilingMaxUsd;
    const raw = this.ceilingControl.value;
    let v = raw === null || raw === undefined || `${raw}` === '' ? NaN : Number(raw);
    this.ceilingNote.set(null);
    if (Number.isNaN(v) || v < 0) {
      this.ceilingError.set(this.t('ceilingInvalid', { max: formatUsd(max) }));
      return;
    }
    if (v > max) {
      v = max;
      this.ceilingControl.setValue(max);
      this.ceilingNote.set(this.t('ceilingClamped', { max: formatUsd(max) }));
    }
    v = Math.round(v * 100) / 100;
    this.ceilingBusy.set(true);
    this.ceilingError.set(null);
    this.service.updateBudget(v, { lang: this.lang(), callerHandlesErrors: true }).subscribe({
      next: (budget) => {
        this.ceilingBusy.set(false);
        this.settings.update((s) => (s ? { ...s, budget } : s));
        this.ceilingControl.reset(budget.ceilingUsd);
        this.toast.success(
          this.t('ceilingSaved', { ceiling: formatUsd(budget.ceilingUsd), today: formatUsd(budget.todayAllowanceUsd) }),
        );
      },
      error: (e) => {
        this.ceilingBusy.set(false);
        this.ceilingError.set(e?.error?.message ?? this.t('saveFailed'));
      },
    });
  }

  // ── Overrides ──────────────────────────────────────────────────────────────

  protected onOverridesChange(list: AiAssistantTeacherOverride[]): void {
    this.settings.update((s) => (s ? { ...s, teacherOverrides: list } : s));
  }
}
