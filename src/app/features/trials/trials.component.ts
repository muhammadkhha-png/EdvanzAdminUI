import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, map, tap } from 'rxjs';
import { TrialContact, TrialCounts, TrialFilter, TrialRow } from '../../core/models/trial.model';
import { AuthService } from '../../core/services/auth.service';
import { GovernorateService } from '../../core/services/governorate.service';
import { ToastService } from '../../core/services/toast.service';
import { TrialService } from '../../core/services/trial.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { InfiniteScrollDirective } from '../../shared/directives/infinite-scroll.directive';
import { FilterChipOption, FilterChipsComponent } from '../../shared/ui/filter-chips.component';
import { ListSummaryComponent } from '../../shared/ui/list-summary.component';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { PillTone, StatusPillComponent } from '../../shared/ui/status-pill.component';
import { InfiniteListStore } from '../../shared/utils/infinite-list-store';
import { formatDate, formatDateTime, timeAgo } from '../../shared/utils/time-format';
import { TrialFollowUpComponent } from './trial-follow-up.component';

const FILTERS: TrialFilter[] = ['all', 'active', 'endingSoon', 'endedNoPlan', 'neverContacted', 'converted'];

/**
 * «تجارب جديدة» (2026-12-23): teachers on the automatic free trial, how far each one got, and who called them.
 * For SuperAdmin and SupportAdmin. Search and filter live in the URL. Built from the shared kit (docs/ui-standard.md).
 */
@Component({
  selector: 'app-trials',
  standalone: true,
  imports: [
    ReactiveFormsModule, RouterLink, InfiniteScrollDirective, EmptyStateComponent, FilterChipsComponent,
    ListSummaryComponent, SkeletonRowsComponent, StatusPillComponent, TrialFollowUpComponent,
  ],
  templateUrl: './trials.component.html',
  styleUrl: './trials.component.css',
})
export class TrialsComponent implements OnInit {
  private readonly service = inject(TrialService);
  private readonly toast = inject(ToastService);
  private readonly governorates = inject(GovernorateService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  /** Support staff may not open the teacher's record, so the name is plain text for them. */
  protected readonly supportOnly = inject(AuthService).isSupportOnly;

  protected readonly searchControl = new FormControl<string>('', { nonNullable: true });
  protected readonly filter = signal<TrialFilter>('all');
  protected readonly enabled = signal<boolean | null>(null);
  private readonly counts = signal<TrialCounts | null>(null);
  private readonly places = signal<Record<string, string>>({});
  /** Follow-ups saved on this page since the list was read. */
  private readonly edited = signal<Record<number, TrialContact>>({});
  private appliedSearch = '';

  protected readonly timeAgo = timeAgo;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;

  /**
   * Reads on below the last row shown, not by page number: a teacher marked as contacted leaves the "Not contacted"
   * list, the pages move up, and page 2 would skip as many teachers as were marked.
   */
  protected readonly store: InfiniteListStore<TrialRow> = new InfiniteListStore<TrialRow>(25, (page, pageSize) => {
    const shown = page === 1 ? [] : this.store.items();
    return this.service.getTrials({
      page, pageSize, search: this.appliedSearch, filter: this.filter(), beforeTrialId: shown[shown.length - 1]?.trialId,
    }).pipe(
      tap((r) => {
        this.counts.set(r.counts);
        this.enabled.set(r.enabled);
        if (page === 1) this.edited.set({});
      }),
      map((r) => {
        const loaded = shown.length + r.items.length;
        // Rows marked on this page stay on screen but are no longer in the server's count.
        const left = this.filter() === 'neverContacted' ? shown.filter((t) => this.contactOf(t).contacted).length : 0;
        const totalCount = r.hasMore ? Math.max(r.totalCount + left, loaded + 1) : loaded;
        return { totalCount, page, pageSize: r.pageSize, totalPages: r.totalPages, data: r.items };
      }),
    );
  });

  protected readonly chips = computed<FilterChipOption<TrialFilter>[]>(() => {
    const c = this.counts();
    return [
      { value: 'all', label: 'All', count: c?.all },
      { value: 'active', label: 'Running', count: c?.active },
      { value: 'endingSoon', label: 'Ends in 3 days or less', count: c?.endingSoon },
      { value: 'endedNoPlan', label: 'Ended, no plan', count: c?.endedNoPlan },
      { value: 'neverContacted', label: 'Not contacted', count: c?.neverContacted },
      { value: 'converted', label: 'Has a plan', count: c?.converted },
    ];
  });

  protected readonly isFiltered = computed(() => this.filter() !== 'all' || !!this.searchText());
  private readonly searchText = signal('');

  ngOnInit(): void {
    // Labels only: without them the page shows the code the server sent.
    this.governorates.getGovernorates().subscribe({
      next: (g) => this.places.set(Object.fromEntries(g.map((x) => [x.code, x.nameEn]))),
      error: () => undefined,
    });

    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((q) => {
      const search = q.get('q') ?? '';
      const raw = q.get('filter') as TrialFilter;
      const filter = FILTERS.includes(raw) ? raw : 'all';
      const changed = search !== this.appliedSearch || filter !== this.filter() || !this.store.initialized();
      this.appliedSearch = search;
      this.searchText.set(search);
      if (this.searchControl.value.trim() !== search) this.searchControl.setValue(search, { emitEvent: false });
      this.filter.set(filter);
      if (changed) this.store.reset();
    });

    this.searchControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((v) => this.setQuery({ q: v.trim() || null }));
  }

  protected onFilter(value: TrialFilter): void {
    this.setQuery({ filter: value === 'all' ? null : value });
  }

  protected clearFilters(): void {
    this.setQuery({ q: null, filter: null });
  }

  protected contactOf(t: TrialRow): TrialContact {
    return this.edited()[t.teacherId] ?? t.contact;
  }

  /** Keeps the row where it is (it may no longer match the filter) and moves only the count. */
  protected onSaved(t: TrialRow, contact: TrialContact): void {
    const before = this.contactOf(t).contacted;
    this.edited.update((m) => ({ ...m, [t.teacherId]: contact }));
    if (before !== contact.contacted) {
      this.counts.update((c) => c && { ...c, neverContacted: Math.max(0, c.neverContacted + (contact.contacted ? -1 : 1)) });
    }
  }

  protected place(t: TrialRow): string {
    const gov = t.governorate ? (this.places()[t.governorate] ?? t.governorate) : null;
    return [t.city, gov].filter(Boolean).join(', ') || 'Place not given';
  }

  protected state(t: TrialRow): { label: string; tone: PillTone } {
    if (t.state === 'converted') return { label: 'Has a plan', tone: 'live' };
    if (t.state === 'ended') return { label: 'Ended, no plan', tone: 'gone' };
    if (t.daysLeft === 0) return { label: 'Ends today', tone: 'risk' };
    return { label: t.daysLeft === 1 ? '1 day left' : `${t.daysLeft} days left`, tone: t.daysLeft <= 3 ? 'risk' : 'accent' };
  }

  protected repeatText(t: TrialRow): string {
    const r = t.possibleRepeat;
    if (!r) return '';
    const why = r.sameDevice && r.sameName ? 'Same phone and same name as' : r.sameDevice ? 'Same phone as' : 'Same name as';
    return `${why} ${r.teachers.map((x) => x.fullName).join(', ')}`;
  }

  protected whatsApp(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    return `https://wa.me/${digits.startsWith('20') ? digits : '20' + digits.replace(/^0+/, '')}`;
  }

  protected async copyPhone(phone: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(phone);
      this.toast.success(`Copied ${phone}`);
    } catch {
      this.toast.error('The browser did not allow copying. Select the number and copy it.');
    }
  }

  private setQuery(params: Record<string, string | null>): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
