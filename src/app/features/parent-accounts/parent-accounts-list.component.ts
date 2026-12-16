import { AuthService } from '../../core/services/auth.service';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { debounceTime, distinctUntilChanged, map, tap } from 'rxjs';
import { ParentAccountService } from '../../core/services/parent-account.service';
import { TeacherService } from '../../core/services/teacher.service';
import {
  ParentAccountCounts,
  ParentAccountRow,
  ParentAccountState,
} from '../../core/models/parent-account.model';
import { InfiniteListStore } from '../../shared/utils/infinite-list-store';
import { InfiniteScrollDirective } from '../../shared/directives/infinite-scroll.directive';
import {
  SearchableSelectComponent,
  SearchableSelectOption,
} from '../../shared/components/searchable-select/searchable-select.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ResetPasswordDialogComponent } from '../../shared/components/reset-password-dialog/reset-password-dialog.component';
import { FilterChipOption, FilterChipsComponent } from '../../shared/ui/filter-chips.component';
import { ListSummaryComponent } from '../../shared/ui/list-summary.component';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { PillTone, StatusPillComponent } from '../../shared/ui/status-pill.component';
import { formatDateTime, timeAgo } from '../../shared/utils/time-format';
import { ParentAccountPanelComponent } from './parent-account-panel.component';

const PAGE_SIZE = 20;
const STATES: ParentAccountState[] = ['all', 'following', 'pendingOnly', 'noLinks', 'deactivated'];

/**
 * SuperAdmin → Parent accounts (2026-10-15) — the parent twin of Student accounts. Search,
 * teacher and state live in the URL (with ?parent= for the open panel), so a refresh or a shared
 * link shows the same view. Built only from the shared UI kit (docs/ui-standard.md).
 */
@Component({
  selector: 'app-parent-accounts-list',
  standalone: true,
  imports: [
    ReactiveFormsModule, InfiniteScrollDirective, SearchableSelectComponent, EmptyStateComponent,
    FilterChipsComponent, ListSummaryComponent, SkeletonRowsComponent, StatusPillComponent,
    ParentAccountPanelComponent, ResetPasswordDialogComponent,
  ],
  templateUrl: './parent-accounts-list.component.html',
  styleUrl: './parent-accounts-list.component.css',
})
export class ParentAccountsListComponent implements OnInit {
  private readonly service = inject(ParentAccountService);
  private readonly teacherService = inject(TeacherService);
  /**
   * A console staff account (SupportAdmin, 2026-12-01) works with parent accounts only and may not
   * list teachers: the teacher picker is not offered and the teacher lookup is never asked for
   * (the API refuses it, and a 403 would throw the page to /forbidden).
   */
  protected readonly supportOnly = inject(AuthService).isSupportOnly;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly searchControl = new FormControl<string>('', { nonNullable: true });
  protected readonly teacherId = signal<number | null>(null);
  protected readonly state = signal<ParentAccountState>('all');
  protected readonly openParentId = signal<number | null>(null);
  protected readonly resetTarget = signal<{ userId: number; name: string } | null>(null);
  protected readonly teacherOptions = signal<SearchableSelectOption[]>([]);
  private readonly counts = signal<ParentAccountCounts | null>(null);
  /** The search the list was last loaded with (the URL's q), never the box's live text. */
  private appliedSearch = '';
  /**
   * Set when the list is the teacher record's "Parents" tab: the teacher comes from the
   * route (/teacher/:id/parents), the teacher picker and page header are hidden, and
   * "Clear filters" never drops the teacher.
   */
  protected readonly lockedTeacherId: number | null = this.route.snapshot.data['teacherScoped']
    ? Number(this.route.parent?.snapshot.paramMap.get('id') ?? 0) || null
    : null;

  protected readonly timeAgo = timeAgo;
  protected readonly formatDateTime = formatDateTime;

  protected readonly store = new InfiniteListStore<ParentAccountRow>(PAGE_SIZE, (page, pageSize) =>
    this.service
      .getParentAccounts({
        page,
        pageSize,
        search: this.appliedSearch,
        teacherId: this.teacherId(),
        state: this.state(),
      })
      .pipe(
        tap((res) => this.counts.set(res.counts)),
        map((res) => ({
          totalCount: res.totalCount,
          page: res.page,
          pageSize: res.pageSize,
          totalPages: Math.ceil(res.totalCount / Math.max(1, res.pageSize)),
          data: res.data,
        })),
      ),
  );

  protected readonly chips = computed<FilterChipOption<ParentAccountState>[]>(() => {
    const c = this.counts();
    return [
      { value: 'all', label: 'All', count: c?.all },
      { value: 'following', label: 'Following', count: c?.following },
      { value: 'pendingOnly', label: 'Waiting only', count: c?.pendingOnly },
      { value: 'noLinks', label: 'No teacher yet', count: c?.noLinks },
      { value: 'deactivated', label: 'Deactivated', count: c?.deactivated },
    ];
  });

  protected readonly isFiltered = computed(
    () =>
      (this.lockedTeacherId == null && this.teacherId() != null) ||
      this.state() !== 'all' ||
      !!this.searchControl.value.trim(),
  );

  ngOnInit(): void {
    if (this.lockedTeacherId == null && !this.supportOnly()) this.teacherService.getTeacherLookup().subscribe((teachers) =>
      this.teacherOptions.set(teachers.map((t) => ({ value: t.id, label: t.fullName }))),
    );

    // URL → state (first load and back/forward).
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((q) => {
      const search = q.get('q') ?? '';
      const teacher = q.get('teacherId');
      const state = (q.get('state') as ParentAccountState) ?? 'all';
      const parent = q.get('parent');
      const listChanged =
        search !== this.appliedSearch ||
        (this.lockedTeacherId ?? (teacher ? Number(teacher) : null)) !== this.teacherId() ||
        (STATES.includes(state) ? state : 'all') !== this.state() ||
        !this.store.initialized();
      this.appliedSearch = search;
      // Only overwrite the box when the URL says something else (back/forward, a
      // shared link) — never while the admin is typing.
      if (this.searchControl.value.trim() !== search) {
        this.searchControl.setValue(search, { emitEvent: false });
      }
      this.teacherId.set(this.lockedTeacherId ?? (teacher ? Number(teacher) : null));
      this.state.set(STATES.includes(state) ? state : 'all');
      this.openParentId.set(parent ? Number(parent) : null);
      if (listChanged) this.store.reset();
    });

    this.searchControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((v) => this.setQuery({ q: v.trim() || null }));
  }

  protected onTeacher(value: number | string | null): void {
    this.setQuery({ teacherId: value == null ? null : Number(value) });
  }

  protected onState(value: ParentAccountState): void {
    this.setQuery({ state: value === 'all' ? null : value });
  }

  protected clearFilters(): void {
    this.setQuery({ q: null, teacherId: null, state: null });
  }

  protected open(row: ParentAccountRow): void {
    this.setQuery({ parent: row.parentUserId });
  }

  protected closePanel(): void {
    this.setQuery({ parent: null });
  }

  protected stateLabel(row: ParentAccountRow): { label: string; tone: PillTone } {
    switch (row.state) {
      case 'following': return { label: 'Following', tone: 'live' };
      case 'pendingOnly': return { label: 'Waiting for a teacher', tone: 'risk' };
      case 'deactivated': return { label: 'Deactivated', tone: 'gone' };
      default: return { label: 'No teacher yet', tone: 'quiet' };
    }
  }

  private setQuery(params: Record<string, string | number | null>): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
