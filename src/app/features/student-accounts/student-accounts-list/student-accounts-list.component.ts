import { AuthService } from '../../../core/services/auth.service';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import {
  SearchableSelectComponent,
  SearchableSelectOption,
} from '../../../shared/components/searchable-select/searchable-select.component';
import { InfiniteScrollDirective } from '../../../shared/directives/infinite-scroll.directive';
import { InfiniteListStore } from '../../../shared/utils/infinite-list-store';
import { formatDateTime, timeAgo } from '../../../shared/utils/time-format';
import { StudentAccountService } from '../../../core/services/student-account.service';
import { TeacherService } from '../../../core/services/teacher.service';
import { ToastService } from '../../../core/services/toast.service';
import { StudentAccountListItem } from '../../../core/models/student-account.model';
import { TeacherLookupItem } from '../../../core/models/teacher.model';
import { ResetPasswordDialogComponent } from '../../../shared/components/reset-password-dialog/reset-password-dialog.component';
import { FilterChipOption, FilterChipsComponent } from '../../../shared/ui/filter-chips.component';
import { ListSummaryComponent } from '../../../shared/ui/list-summary.component';
import { SkeletonRowsComponent } from '../../../shared/ui/skeleton-rows.component';
import { StudentAccountPanelComponent } from '../student-account-panel.component';

type LinkedFilter = 'all' | 'linked' | 'notLinked';

const DEFAULT_PAGE_SIZE = 10;

/**
 * Platform-wide Student Accounts directory (Admin Portal, SuperAdmin only).
 * Distinct from the Students module (student-list.component.ts): this reads
 * StudentUserController — the mobile-app login identity — not the
 * per-teacher TeacherStudent roster. Search + teacher filter + pagination,
 * mirroring AssistantListComponent's mechanics throughout.
 *
 * Reset Password: the list only returns StudentUser.Id (studentAccountId),
 * but the shared force-change-password endpoint targets User.Id. We resolve
 * userId via GET studentuser/by-code/{accountCode} when the modal opens,
 * then submit exactly like Assistant/Teacher reset does.
 *
 * Link Teacher: there is no single endpoint that creates a link directly
 * from a raw (TeacherCode, StudentCode) pair — linking is request/approval
 * only (student requests, teacher accepts), and it only becomes bindable
 * once Active. So this resolves three existing calls in sequence:
 *   1. TeacherService.getTeachers({ search: teacherCode }) — the admin
 *      teacher list already supports searching by TeacherCode; take the
 *      exact match to get teacherId (GET teacher/list has no by-code
 *      lookup that returns an id — the public GET teacher/by-code/{code}
 *      deliberately omits it).
 *   2. StudentAccountService.getUnboundLinksForTeacher(teacherId) — find
 *      the Active-but-unbound connection whose studentAccountCode matches
 *      this row's accountCode, giving us its linkId. If none exists, this
 *      student hasn't connected to that teacher yet (nothing to bind).
 *   3. StudentAccountService.bindLinkByStudentCode(linkId, studentCode) —
 *      binds it to the roster record the teacher-assigned code resolves to.
 */
@Component({
  selector: 'app-student-accounts-list',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    EmptyStateComponent,
    SearchableSelectComponent,
    InfiniteScrollDirective,
    FilterChipsComponent,
    ListSummaryComponent,
    SkeletonRowsComponent,
    StudentAccountPanelComponent,
    ResetPasswordDialogComponent,
  ],
  templateUrl: 'student-accounts-list.component.html',
  styleUrl: 'student-accounts-list.component.css',
})
export class StudentAccountsListComponent implements OnInit {
  private readonly studentAccountService = inject(StudentAccountService);
  private readonly teacherService = inject(TeacherService);
  /**
   * A console staff account (SupportAdmin, 2026-12-01) may not list teachers: no teacher picker,
   * and the teacher lookup is never asked for (the API refuses it with a 403, which the error
   * interceptor would turn into a jump to /forbidden).
   */
  protected readonly supportOnly = inject(AuthService).isSupportOnly;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(FormBuilder);

  protected readonly searchControl = new FormControl<string>('', { nonNullable: true });

  /** Timestamp formatters exposed to the template (last-login column). */
  protected readonly timeAgo = timeAgo;
  protected readonly formatDateTime = formatDateTime;
  protected readonly teacherOptions = signal<SearchableSelectOption[]>([]);
  protected selectedTeacherId: number | null = null;

  /** Infinite-scroll list state: accumulates pages, appends on scroll. */
  protected readonly store = new InfiniteListStore<StudentAccountListItem>(
    DEFAULT_PAGE_SIZE,
    (page, pageSize) =>
      this.studentAccountService.getStudentAccounts({
        page,
        pageSize,
        search: this.appliedSearch,
        teacherId: this.selectedTeacherId,
        linked: this.linkedQuery(),
      }),
  );

  // ── Linked chips + side panel (both kept in the URL: ?linked= & ?account=) ──
  protected readonly linked = signal<LinkedFilter>('all');
  protected readonly openAccountId = signal<number | null>(null);
  protected readonly linkedChips: FilterChipOption<LinkedFilter>[] = [
    { value: 'all', label: 'All' },
    { value: 'linked', label: 'Linked to a student' },
    { value: 'notLinked', label: 'Not linked' },
  ];

  // ── Teachers column — compact by default, expandable per row ─────────────
  protected readonly expandedRows = signal<Set<number>>(new Set());

  // ── Reset password (the shared dialog; User.Id from the row, or looked up on an older API) ──
  protected readonly resetTarget = signal<{ userId: number; name: string } | null>(null);
  protected readonly resetResolving = signal<number | null>(null);

  // ── Link Teacher modal ─────────────────────────────────────────────────
  protected readonly linkTeacherTarget = signal<StudentAccountListItem | null>(null);
  protected readonly linkTeacherSubmitting = signal(false);
  protected readonly linkTeacherForm = this.fb.nonNullable.group({
    teacherCode: ['', [Validators.required]],
    studentCode: ['', [Validators.required]],
  });

  /** The search the list was last loaded with (the URL's q), never the box's live text. */
  private appliedSearch = '';

  ngOnInit(): void {
    if (!this.supportOnly()) this.loadTeacherLookup();

    // URL → state. Global search lands here with ?q=<code>&account=<id>; the list honours both.
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((q) => {
      const search = q.get('q') ?? '';
      const linked = (q.get('linked') as LinkedFilter) ?? 'all';
      const account = q.get('account');
      const nextLinked: LinkedFilter = linked === 'linked' || linked === 'notLinked' ? linked : 'all';
      const listChanged =
        search !== this.appliedSearch || nextLinked !== this.linked() || !this.store.initialized();
      this.appliedSearch = search;
      if (this.searchControl.value.trim() !== search) {
        this.searchControl.setValue(search, { emitEvent: false });
      }
      this.linked.set(nextLinked);
      this.openAccountId.set(account ? Number(account) : null);
      if (listChanged) this.store.reset();
    });

    this.searchControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((v) => this.setQuery({ q: v.trim() || null }));
  }

  private linkedQuery(): 'linked' | 'notLinked' | null {
    const v = this.linked();
    return v === 'all' ? null : v;
  }

  protected onLinked(value: LinkedFilter): void {
    this.setQuery({ linked: value === 'all' ? null : value });
  }

  protected openAccount(a: StudentAccountListItem): void {
    this.setQuery({ account: a.studentAccountId });
  }

  protected closeAccount(): void {
    this.setQuery({ account: null });
  }

  private setQuery(params: Record<string, string | number | null>): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected onTeacherFilterChange(value: number | string | null): void {
    this.selectedTeacherId = value == null ? null : Number(value);
    this.store.reset();
  }

  protected get isFiltered(): boolean {
    return !!this.searchControl.value || this.selectedTeacherId != null || this.linked() !== 'all';
  }

  // ── Teachers column ───────────────────────────────────────────────────────

  protected isExpanded(id: number): boolean {
    return this.expandedRows().has(id);
  }

  protected toggleExpanded(id: number): void {
    const next = new Set(this.expandedRows());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.expandedRows.set(next);
  }

  // ── Reset password ────────────────────────────────────────────────────────

  protected openPasswordReset(a: StudentAccountListItem): void {
    if (a.userId != null) {
      this.resetTarget.set({ userId: a.userId, name: a.fullName });
      return;
    }
    // An API older than 2026-10-15 sends no userId: resolve it by the account code as before.
    this.resetResolving.set(a.studentAccountId);
    this.studentAccountService.getUserIdByAccountCode(a.accountCode).subscribe({
      next: (userId) => {
        this.resetResolving.set(null);
        this.resetTarget.set({ userId, name: a.fullName });
      },
      // errorInterceptor already surfaces a toast for the failed lookup.
      error: () => this.resetResolving.set(null),
    });
  }

  // ── Link Teacher ──────────────────────────────────────────────────────────

  protected openLinkTeacher(a: StudentAccountListItem): void {
    this.linkTeacherForm.reset();
    this.linkTeacherTarget.set(a);
  }

  protected closeLinkTeacher(): void {
    if (this.linkTeacherSubmitting()) return;
    this.linkTeacherTarget.set(null);
  }

  protected isLinkTeacherInvalid(control: 'teacherCode' | 'studentCode'): boolean {
    const c = this.linkTeacherForm.controls[control];
    return c.invalid && (c.touched || c.dirty);
  }

  /**
   * Resolves teacherCode -> teacherId (via the admin teacher list search),
   * then studentAccountCode -> linkId (via that teacher's unbound links),
   * then binds the link with the entered studentCode. See class doc.
   */
  protected submitLinkTeacher(): void {
    const target = this.linkTeacherTarget();
    if (!target) return;

    if (this.linkTeacherForm.invalid) {
      this.linkTeacherForm.markAllAsTouched();
      return;
    }

    const { teacherCode, studentCode } = this.linkTeacherForm.getRawValue();
    const trimmedTeacherCode = teacherCode.trim();
    const trimmedStudentCode = studentCode.trim();

    this.linkTeacherSubmitting.set(true);

    this.teacherService.getTeachers({ page: 1, pageSize: 5, search: trimmedTeacherCode }).subscribe({
      next: (page) => {
        const teacher = page.data.find(
          (t) => t.teacherCode.toLowerCase() === trimmedTeacherCode.toLowerCase(),
        );
        if (!teacher) {
          this.toast.error(`No teacher found with code "${trimmedTeacherCode}".`);
          this.linkTeacherSubmitting.set(false);
          return;
        }

        this.studentAccountService.getUnboundLinksForTeacher(teacher.id).subscribe({
          next: (links) => {
            const link = links.find((l) => l.studentAccountCode === target.accountCode);
            if (!link) {
              this.toast.error(
                `${target.fullName} isn't connected to ${teacher.fullName} yet — the student ` +
                  `needs to send a link request from the app and have the teacher accept it first.`,
              );
              this.linkTeacherSubmitting.set(false);
              return;
            }

            this.studentAccountService.bindLinkByStudentCode(link.linkId, trimmedStudentCode).subscribe({
              next: () => {
                this.linkTeacherSubmitting.set(false);
                this.toast.success(`Linked ${target.fullName} to ${teacher.fullName}.`);
                this.linkTeacherTarget.set(null);
                this.store.reset();
              },
              error: () => this.linkTeacherSubmitting.set(false),
            });
          },
          error: () => this.linkTeacherSubmitting.set(false),
        });
      },
      error: () => this.linkTeacherSubmitting.set(false),
    });
  }

  // ── Data loading ─────────────────────────────────────────────────────────

  private loadTeacherLookup(): void {
    this.teacherService.getTeacherLookup().subscribe((teachers: TeacherLookupItem[]) => {
      this.teacherOptions.set(teachers.map((t) => ({ value: t.id, label: t.fullName })));
    });
  }

}
