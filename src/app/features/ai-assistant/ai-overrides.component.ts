import { Component, computed, inject, input, output, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AiAssistantAdminService } from '../../core/services/ai-assistant-admin.service';
import { ToastService } from '../../core/services/toast.service';
import {
  AiAssistantLimits,
  AiAssistantTeacherOverride,
  AiAssistantTeacherOverrideUpdate,
} from '../../core/models/ai-assistant.model';
import { TeacherLookupItem } from '../../core/models/teacher.model';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { StatusPillComponent } from '../../shared/ui/status-pill.component';
import { AiUiLangService } from './ai-ui-lang';
import { aiT } from './ai-assistant.messages';
import { timeAgoLang, formatDateTimeLang } from './ai-format';
import { AiTeacherInputComponent } from './ai-teacher-input.component';

function wholeNumber(c: AbstractControl): ValidationErrors | null {
  const v = c.value;
  if (v === null || v === undefined || v === '') return null;
  return Number.isInteger(Number(v)) ? null : { wholeNumber: true };
}

/** The three numbers an override may set; empty = follow the global value. Ranges: contract v2 §5. */
const OVERRIDE_FIELDS = [
  { key: 'dailyMessages', label: 'ovColDaily', min: 0, max: 500 },
  { key: 'monthlyMessages', label: 'ovColMonthly', min: 0, max: 10000 },
  { key: 'assistantDailyMessages', label: 'ovColAssistant', min: 0, max: 500 },
] as const;

type OverrideKey = (typeof OVERRIDE_FIELDS)[number]['key'];

/**
 * Teachers with their own limits (or the assistant switched off for them). Add by teacher ID (names
 * offered as suggestions), edit, remove. A null number means "same as global" and reads «زي العام».
 * Every save is one PUT; a failure keeps the dialog open with the server's sentence in it.
 */
@Component({
  selector: 'app-ai-overrides',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, ModalComponent, StatusPillComponent, AiTeacherInputComponent],
  templateUrl: './ai-overrides.component.html',
  styleUrl: './ai-overrides.component.css',
})
export class AiOverridesComponent {
  private readonly service = inject(AiAssistantAdminService);
  private readonly toast = inject(ToastService);
  private readonly langStore = inject(AiUiLangService);

  readonly overrides = input.required<AiAssistantTeacherOverride[]>();
  readonly limits = input.required<AiAssistantLimits>();
  readonly teachers = input<TeacherLookupItem[] | null>(null);
  readonly teachersFailed = input(false);
  readonly overridesChange = output<AiAssistantTeacherOverride[]>();

  protected readonly lang = this.langStore.lang;
  protected readonly fields = OVERRIDE_FIELDS;

  /** The open add / edit dialog. */
  protected readonly editing = signal<{ mode: 'add' | 'edit'; teacherId: number | null; teacherName: string | null } | null>(null);
  protected readonly formTeacherId = signal<number | null>(null);
  protected readonly submitted = signal(false);
  protected readonly busy = signal(false);
  protected readonly formError = signal<string | null>(null);
  protected readonly form = new FormGroup({
    dailyMessages: new FormControl<number | null>(null, [Validators.min(0), Validators.max(500), wholeNumber]),
    monthlyMessages: new FormControl<number | null>(null, [Validators.min(0), Validators.max(10000), wholeNumber]),
    assistantDailyMessages: new FormControl<number | null>(null, [Validators.min(0), Validators.max(500), wholeNumber]),
    disabled: new FormControl<boolean>(false, { nonNullable: true }),
  });

  /** The open remove confirmation. */
  protected readonly removing = signal<AiAssistantTeacherOverride | null>(null);
  protected readonly removeBusy = signal(false);
  protected readonly removeError = signal<string | null>(null);

  protected readonly sorted = computed(() =>
    [...this.overrides()].sort((a, b) => (a.teacherName ?? '').localeCompare(b.teacherName ?? '') || a.teacherId - b.teacherId),
  );

  /** In "Add", the picked teacher already has an override: saving replaces it (said, not hidden). */
  protected readonly alreadyHas = computed(() => {
    const e = this.editing();
    const id = this.formTeacherId();
    return e?.mode === 'add' && id != null && this.overrides().some((o) => o.teacherId === id);
  });

  protected t(key: string, params: Record<string, string | number> = {}): string {
    return aiT(this.lang(), key, params);
  }

  protected ago(iso: string | null): string {
    return timeAgoLang(iso, this.lang());
  }

  protected when(iso: string | null): string {
    return formatDateTimeLang(iso, this.lang());
  }

  /** A number, or «زي العام» / "Same as global" for null. */
  protected cell(v: number | null): string {
    return v == null ? this.t('ovInherit') : v.toLocaleString('en-US');
  }

  protected nameOf(o: { teacherId: number; teacherName: string | null }): string {
    return o.teacherName || this.t('ovTeacherFallback', { id: o.teacherId });
  }

  /** What an empty box falls back to, shown under the box. */
  protected inheritHint(key: OverrideKey): string {
    const l = this.limits();
    const value =
      key === 'dailyMessages'
        ? l.dailyMessages.toLocaleString('en-US')
        : key === 'monthlyMessages'
          ? l.monthlyMessages.toLocaleString('en-US')
          : l.assistantDailyMessages == null
            ? this.t('ovAssistantSameAsTeacher')
            : l.assistantDailyMessages.toLocaleString('en-US');
    return this.t('ovEmptyMeans', { value });
  }

  protected fieldInvalid(key: OverrideKey): boolean {
    const c = this.form.controls[key];
    return c.invalid && (c.dirty || c.touched || this.submitted());
  }

  protected rangeText(f: (typeof OVERRIDE_FIELDS)[number]): string {
    return this.t('rangeError', { min: f.min, max: f.max.toLocaleString('en-US') });
  }

  protected openAdd(): void {
    this.form.reset({ dailyMessages: null, monthlyMessages: null, assistantDailyMessages: null, disabled: false });
    this.formTeacherId.set(null);
    this.submitted.set(false);
    this.formError.set(null);
    this.editing.set({ mode: 'add', teacherId: null, teacherName: null });
  }

  protected openEdit(o: AiAssistantTeacherOverride): void {
    this.form.reset({
      dailyMessages: o.dailyMessages,
      monthlyMessages: o.monthlyMessages,
      assistantDailyMessages: o.assistantDailyMessages,
      disabled: o.disabled,
    });
    this.formTeacherId.set(o.teacherId);
    this.submitted.set(false);
    this.formError.set(null);
    this.editing.set({ mode: 'edit', teacherId: o.teacherId, teacherName: o.teacherName });
  }

  protected closeEdit(): void {
    if (this.busy()) return;
    this.editing.set(null);
  }

  protected dialogTitle(): string {
    const e = this.editing();
    if (!e) return '';
    return e.mode === 'add'
      ? this.t('ovAddTitle')
      : this.t('ovEditTitle', { teacher: this.nameOf({ teacherId: e.teacherId ?? 0, teacherName: e.teacherName }) });
  }

  protected save(): void {
    const e = this.editing();
    if (!e || this.busy()) return;
    this.submitted.set(true);
    const teacherId = e.mode === 'edit' ? e.teacherId : this.formTeacherId();
    if (teacherId == null || this.form.invalid) {
      this.form.markAllAsTouched();
      this.formError.set(teacherId == null ? this.t('ovTeacherIdInvalid') : this.t('limitsFixFirst'));
      return;
    }
    const v = this.form.getRawValue();
    const num = (x: number | null) => (x === null || x === undefined || `${x}` === '' ? null : Number(x));
    const body: AiAssistantTeacherOverrideUpdate = {
      dailyMessages: num(v.dailyMessages),
      monthlyMessages: num(v.monthlyMessages),
      assistantDailyMessages: num(v.assistantDailyMessages),
      disabled: !!v.disabled,
    };
    this.busy.set(true);
    this.formError.set(null);
    this.service.saveTeacherOverride(teacherId, body, { lang: this.lang(), callerHandlesErrors: true }).subscribe({
      next: (row) => {
        this.busy.set(false);
        // The server's row wins; keep a name we already know if it sent none.
        const known = this.teachers()?.find((t) => t.id === row.teacherId)?.fullName ?? e.teacherName;
        const saved: AiAssistantTeacherOverride = { ...row, teacherName: row.teacherName ?? known ?? null };
        const others = this.overrides().filter((o) => o.teacherId !== saved.teacherId);
        this.overridesChange.emit([...others, saved]);
        this.editing.set(null);
        const teacher = this.nameOf(saved);
        this.toast.success(saved.disabled ? this.t('ovSavedOff', { teacher }) : this.t('ovSaved', { teacher }));
      },
      // 404 TeacherNotFound and every other refusal: the server's sentence, in the dialog.
      error: (err) => {
        this.busy.set(false);
        this.formError.set(err?.error?.message ?? this.t('saveFailed'));
      },
    });
  }

  protected askRemove(o: AiAssistantTeacherOverride): void {
    this.removeError.set(null);
    this.removing.set(o);
  }

  protected cancelRemove(): void {
    if (this.removeBusy()) return;
    this.removing.set(null);
  }

  protected confirmRemove(): void {
    const o = this.removing();
    if (!o || this.removeBusy()) return;
    this.removeBusy.set(true);
    this.removeError.set(null);
    this.service.deleteTeacherOverride(o.teacherId, { lang: this.lang(), callerHandlesErrors: true }).subscribe({
      next: (deleted) => {
        this.removeBusy.set(false);
        this.removing.set(null);
        this.overridesChange.emit(this.overrides().filter((x) => x.teacherId !== o.teacherId));
        const teacher = this.nameOf(o);
        this.toast.success(deleted ? this.t('ovRemoved', { teacher }) : this.t('ovRemovedNothing', { teacher }));
      },
      error: (err) => {
        this.removeBusy.set(false);
        this.removeError.set(err?.error?.message ?? this.t('saveFailed'));
      },
    });
  }
}
