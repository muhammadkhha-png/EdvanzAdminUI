import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { debounceTime, distinctUntilChanged } from 'rxjs';
import { AiAssistantAdminService } from '../../core/services/ai-assistant-admin.service';
import {
  IssueReportRow,
  IssueReportStatus,
  IssueReportSummary,
  IssueReportType,
} from '../../core/models/ai-assistant.model';
import { InfiniteListStore } from '../../shared/utils/infinite-list-store';
import { InfiniteScrollDirective } from '../../shared/directives/infinite-scroll.directive';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { FilterChipOption, FilterChipsComponent } from '../../shared/ui/filter-chips.component';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { PillTone, StatusPillComponent } from '../../shared/ui/status-pill.component';
import { formatDateTimeLang, timeAgoLang } from '../ai-assistant/ai-format';
import { ASSISTANT_NAME, plainWords } from '../../shared/utils/feature-labels';
import { ACCOUNT_ROLE_LABELS, ISSUE_REPORT_STATUS_LABELS, REPORT_TYPE_LABELS } from '../ai-assistant/ai-labels';
import { REPORT_TYPE_KEYS } from '../../shared/utils/api-feature-keys';
import { AiUiLang, AiUiLangService } from '../ai-assistant/ai-ui-lang';
import { AiReportPanelComponent } from './ai-report-panel.component';

const PAGE_SIZE = 20;
type StatusFilter = 'all' | IssueReportStatus;
const FILTERS: StatusFilter[] = ['all', 'new', 'working', 'done'];
type TypeFilter = 'all' | IssueReportType;

const MSG: Record<AiUiLang, Record<string, string>> = {
  en: {
    title: 'Reports',
    lead: 'Problems, suggestions and questions that teachers, assistants and centers send from the app or with «{name}» — with the screen, the app build, an optional screenshot and, if they agreed, the chat. Reply here; they get a notification and see it in «My reports».',
    searchLabel: 'Search reports',
    searchPh: 'Report text, the reporter\'s name or phone, or the teacher',
    clear: 'Clear filters',
    chipsLabel: 'Report status',
    typesLabel: 'Report type',
    allTypes: 'All types',
    typeNew: '{type} · {n} new',
    typesOff: 'The server does not send report types now (AppReports__Enabled is off), so every report is shown.',
    fromScreen: 'Sent from',
    all: 'All',
    colStatus: 'Status',
    colReport: 'Report',
    colFrom: 'From',
    colTeacher: 'Teacher',
    colApp: 'App',
    colSent: 'Sent',
    replied: 'Replied',
    screenshot: 'Screenshot',
    chat: 'Chat attached',
    noPhone: 'No phone',
    loadFailed: 'We couldn\'t load the reports. Check your connection, then try again.',
    tryAgain: 'Try again',
    emptyTitle: 'No reports yet',
    emptyMsg: 'Reports appear here when someone reports a problem or suggests something in the app.',
    noMatchTitle: 'No report matches',
    noMatchMsg: 'Try other words, another status or another type — or clear the filters.',
    moreFailed: 'Couldn\'t load more.',
    loadingMore: 'Loading more…',
    loading: 'Loading…',
    searching: 'Searching…',
    shownOf: 'Showing {shown} of {total} reports',
    countOne: '1 report',
    countMany: '{total} reports',
    open: 'Open the report from {name}',
    someone: 'someone',
  },
  ar: {
    title: 'البلاغات',
    lead: 'المشاكل والاقتراحات والأسئلة اللي المدرّسين والمساعدين والسناتر بيبعتوها من التطبيق أو مع «{name}» — ومعاها الشاشة ونسخة التطبيق وصورة لو حبّوا، والشات لو وافقوا. رد من هنا؛ هيوصلهم إشعار ويشوفوا الرد في «بلاغاتي».',
    searchLabel: 'دوّر في البلاغات',
    searchPh: 'كلام البلاغ، أو اسم صاحبه أو رقمه، أو المدرّس',
    clear: 'امسح الفلاتر',
    chipsLabel: 'حالة البلاغ',
    typesLabel: 'نوع البلاغ',
    allTypes: 'كل الأنواع',
    typeNew: '{type} · {n} جديد',
    typesOff: 'السيرفر مش بيبعت نوع البلاغ دلوقتي (AppReports__Enabled مقفول)، فكل البلاغات ظاهرة.',
    fromScreen: 'اتبعت من',
    all: 'الكل',
    colStatus: 'الحالة',
    colReport: 'البلاغ',
    colFrom: 'من',
    colTeacher: 'المدرّس',
    colApp: 'التطبيق',
    colSent: 'اتبعت',
    replied: 'اتردّ عليه',
    screenshot: 'فيه صورة',
    chat: 'فيه الشات',
    noPhone: 'مفيش رقم',
    loadFailed: 'معرفناش نحمّل البلاغات. اتأكد من النت وجرّب تاني.',
    tryAgain: 'جرّب تاني',
    emptyTitle: 'مفيش بلاغات لسه',
    emptyMsg: 'البلاغات بتظهر هنا لما حد يبلّغ عن مشكلة أو يقترح حاجة من التطبيق.',
    noMatchTitle: 'مفيش بلاغ مطابق',
    noMatchMsg: 'جرّب كلام تاني أو حالة أو نوع تاني — أو امسح الفلاتر.',
    moreFailed: 'معرفناش نحمّل الباقي.',
    loadingMore: 'بنحمّل الباقي…',
    loading: 'بنحمّل…',
    searching: 'بندوّر…',
    shownOf: 'ظاهر {shown} من {total} بلاغ',
    countOne: 'بلاغ واحد',
    countMany: '{total} بلاغ',
    open: 'افتح بلاغ {name}',
    someone: 'حد',
  },
};

/**
 * SuperAdmin → Reports («البلاغات», 2026-12-16; types 2026-12-23). What people report from the app with the
 * in-app assistant. Search, status, type and the open report live in the URL (?q, ?status, ?type, ?report),
 * so a refresh or a shared link shows the same view. Built from the shared UI kit
 * (docs/ui-standard.md) with the EN / ع switch the teacher forms use (Arabic by default).
 */
@Component({
  selector: 'app-ai-reports',
  standalone: true,
  imports: [
    ReactiveFormsModule, InfiniteScrollDirective, EmptyStateComponent, FilterChipsComponent,
    SkeletonRowsComponent, StatusPillComponent, AiReportPanelComponent,
  ],
  templateUrl: './ai-reports.component.html',
  styleUrl: './ai-reports.component.css',
})
export class AiReportsComponent implements OnInit {
  private readonly service = inject(AiAssistantAdminService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly langStore = inject(AiUiLangService);

  protected readonly lang = this.langStore.lang;
  protected readonly searchControl = new FormControl<string>('', { nonNullable: true });
  protected readonly status = signal<StatusFilter>('all');
  protected readonly type = signal<TypeFilter>('all');
  protected readonly openReportId = signal<number | null>(null);
  private readonly summary = signal<IssueReportSummary | null>(null);
  /** The search the list was last loaded with (the URL's q), never the box's live text. */
  private appliedSearch = '';
  /** The applied search as a signal, so isFiltered re-computes when the URL changes. */
  private readonly appliedSearchSignal = signal('');

  /** "5m ago" / «من 5 دقايق», in the page's language. */
  protected ago(iso: string | null | undefined): string {
    return timeAgoLang(iso, this.lang());
  }

  /** Date and time in the page's language. */
  protected when(iso: string | null | undefined): string {
    return formatDateTimeLang(iso, this.lang());
  }

  protected readonly store = new InfiniteListStore<IssueReportRow>(PAGE_SIZE, (page, pageSize) =>
    this.service.getReports(
      {
        page,
        pageSize,
        search: this.appliedSearch || null,
        status: this.status() === 'all' ? null : (this.status() as IssueReportStatus),
        type: this.type() === 'all' ? null : (this.type() as IssueReportType),
      },
      { lang: this.lang(), quiet: page > 1 },
    ),
  );

  protected readonly chips = computed<FilterChipOption<StatusFilter>[]>(() => {
    const s = this.summary();
    const labels = ISSUE_REPORT_STATUS_LABELS[this.lang()];
    // The server counts the statuses over every type, so with a type picked only "New" is known.
    const type = this.type();
    const one = type !== 'all' && this.typesOn();
    return [
      { value: 'all', label: this.t('all'), count: s && !one ? s.new + s.working + s.done : null },
      { value: 'new', label: labels.new, count: (one ? s?.newByType?.[type as IssueReportType] : s?.new) ?? null },
      { value: 'working', label: labels.working, count: one ? null : (s?.working ?? null) },
      { value: 'done', label: labels.done, count: one ? null : (s?.done ?? null) },
    ];
  });

  /** The server sends types (AppReports__Enabled). Null = the counts have not arrived. */
  private readonly typesKnown = computed<boolean | null>(() => {
    const s = this.summary();
    return s ? s.newByType != null : null;
  });
  protected readonly typesOn = computed(() => this.typesKnown() === true);
  /** A shared link asks for a type and the server ignores it: said out loud, not shown as if filtered. */
  protected readonly typeIgnored = computed(() => this.typesKnown() === false && this.type() !== 'all');

  protected readonly typeChips = computed<FilterChipOption<TypeFilter>[]>(() => [
    { value: 'all', label: this.t('allTypes') },
    ...REPORT_TYPE_KEYS.map((k) => {
      const n = this.summary()?.newByType?.[k] ?? 0;
      const label = this.typeLabel(k);
      return { value: k, label: n > 0 ? this.t('typeNew').replace('{type}', label).replace('{n}', String(n)) : label };
    }),
  ]);

  protected readonly isFiltered = computed(
    () => this.status() !== 'all' || this.type() !== 'all' || !!this.appliedSearchSignal(),
  );

  /** "Showing 20 of 134 reports" — the SERVER's total for the current filter. */
  protected readonly summaryText = computed(() => {
    const total = this.store.totalCount();
    const shown = this.store.items().length;
    if (shown >= total) {
      return total === 1 ? this.t('countOne') : this.t('countMany').replace('{total}', String(total));
    }
    return this.t('shownOf').replace('{shown}', String(shown)).replace('{total}', String(total));
  });

  ngOnInit(): void {
    this.loadSummary();

    // URL → state (first load and back/forward).
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((q) => {
      const search = q.get('q') ?? '';
      const rawStatus = (q.get('status') as StatusFilter) ?? 'all';
      const status: StatusFilter = FILTERS.includes(rawStatus) ? rawStatus : 'all';
      const rawType = q.get('type') as IssueReportType;
      const type: TypeFilter = REPORT_TYPE_KEYS.includes(rawType) ? rawType : 'all';
      const report = q.get('report');
      const listChanged =
        search !== this.appliedSearch || status !== this.status() || type !== this.type() || !this.store.initialized();
      this.appliedSearch = search;
      this.appliedSearchSignal.set(search);
      // Only overwrite the box when the URL says something else (back/forward, a shared link) —
      // never while the admin is typing.
      if (this.searchControl.value.trim() !== search) {
        this.searchControl.setValue(search, { emitEvent: false });
      }
      this.status.set(status);
      this.type.set(type);
      this.openReportId.set(report ? Number(report) || null : null);
      if (listChanged) this.store.reset();
    });

    this.searchControl.valueChanges
      .pipe(debounceTime(350), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((v) => this.setQuery({ q: v.trim() || null }));
  }

  protected t(key: string): string {
    return (MSG[this.lang()][key] ?? key).replace('{name}', ASSISTANT_NAME[this.lang()]);
  }

  protected setLang(lang: AiUiLang): void {
    if (lang === this.lang()) return;
    this.langStore.set(lang);
    // Server sentences (none on the rows today) follow the language on the next load.
  }

  protected onStatus(value: StatusFilter): void {
    this.setQuery({ status: value === 'all' ? null : value });
  }

  protected onType(value: TypeFilter): void {
    this.setQuery({ type: value === 'all' ? null : value });
  }

  protected typeLabel(type: IssueReportType): string {
    return REPORT_TYPE_LABELS[this.lang()][type] ?? plainWords(type);
  }

  protected clearFilters(): void {
    this.setQuery({ q: null, status: null, type: null });
  }

  protected open(row: IssueReportRow): void {
    this.setQuery({ report: row.id });
  }

  protected closePanel(): void {
    this.setQuery({ report: null });
  }

  /** A report changed in the panel: re-read the rows (kept on screen) and the chip counts. */
  protected onChanged(): void {
    this.store.reset();
    this.loadSummary();
  }

  protected statusPill(status: IssueReportStatus): { label: string; tone: PillTone } {
    const label = ISSUE_REPORT_STATUS_LABELS[this.lang()][status] ?? status;
    switch (status) {
      case 'new': return { label, tone: 'risk' };
      case 'working': return { label, tone: 'accent' };
      default: return { label, tone: 'live' };
    }
  }

  protected roleLabel(role: string): string {
    return ACCOUNT_ROLE_LABELS[this.lang()][role] ?? role;
  }

  protected appLine(r: IssueReportRow): string {
    const parts = [r.platform, r.appVersion, r.buildNumber ? `(${r.buildNumber})` : null].filter(Boolean);
    return parts.length ? parts.join(' ') : '—';
  }

  protected openLabel(r: IssueReportRow): string {
    return this.t('open').replace('{name}', r.reporterName || this.t('someone'));
  }

  private loadSummary(): void {
    // Chip counts are a hint: a failure hides the numbers (never a guessed 0) without a toast.
    this.service
      .getReportSummary({ lang: this.lang(), callerHandlesErrors: true, quiet: true })
      .subscribe({
        next: (s) => this.summary.set(s),
        error: () => this.summary.set(null),
      });
  }

  private setQuery(params: Record<string, string | number | null>): void {
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: params,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
