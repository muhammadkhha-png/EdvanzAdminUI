import { afterNextRender, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  FindingCategory,
  FindingLink,
  InsightExportTable,
  ProductInsightsService,
  readErrorMessage,
} from '../../core/services/product-insights.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.service';
import { KpiTileComponent } from '../../shared/ui/kpi-tile.component';
import { formatDateTime, timeAgo } from '../../shared/utils/time-format';
import { PiAdoptionComponent } from './pi-adoption.component';
import { PiChurnComponent } from './pi-churn.component';
import { PiExportService } from './pi-export';
import { PiFindingsComponent } from './pi-findings.component';
import {
  CATEGORY_HINTS,
  CATEGORY_LABELS,
  CategoryFilter,
  dayLabel,
  delta,
  int,
  rangeEndingYesterday,
  RoleFilter,
  weekLabel,
  WINDOWS,
} from './pi-format';
import { PiFunnelsComponent } from './pi-funnels.component';
import { LOADING, trackLoad } from './pi-load';
import { PiOnboardingComponent } from './pi-onboarding.component';
import { PiReleasesComponent } from './pi-releases.component';
import { PiScreensComponent } from './pi-screens.component';
import { PiSuggestionsComponent } from './pi-suggestions.component';

type Tab = 'findings' | 'screens' | 'funnels' | 'onboarding' | 'adoption' | 'suggestions' | 'churn' | 'releases' | 'export';

const TABS: { id: Tab; label: string }[] = [
  { id: 'findings', label: 'Findings' },
  { id: 'screens', label: 'Screens' },
  { id: 'funnels', label: 'Funnels' },
  { id: 'onboarding', label: 'First steps' },
  { id: 'adoption', label: 'Adoption' },
  { id: 'suggestions', label: 'Suggestions' },
  { id: 'churn', label: 'Churn risk' },
  { id: 'releases', label: 'Releases' },
  { id: 'export', label: 'Export data' },
];

/** Tabs whose numbers follow the date window (the rest follow the week). */
const RANGE_TABS: Tab[] = ['screens', 'funnels', 'onboarding', 'export'];

const EXPORTS: { table: InsightExportTable; title: string; text: string }[] = [
  {
    table: 'screens',
    title: 'Screens, per day',
    text: 'One row per day, role, teacher account and screen: opens, time on screen, back without action, errors, empty states, load times, quick re-opens, app build.',
  },
  {
    table: 'funnels',
    title: 'Funnels, per day',
    text: 'One row per day, role, teacher account and task: started, each step reached, finished online / offline, left, app closed mid-task, durations.',
  },
  {
    table: 'teacher-weeks',
    title: 'Teacher weeks',
    text: 'One row per teacher account and week (Saturday → Friday): plan, active days, attendance, collections, students, assistants, student and parent activity.',
  },
  {
    table: 'findings',
    title: 'Findings',
    text: 'Every finding the nightly analysis wrote in these dates, with its numbers and both sentences.',
  },
];

/**
 * USAGE INSIGHTS («رؤى الاستخدام»).
 *
 * How teachers, assistants, centres, students and parents actually use the app,
 * turned into a ranked list of things to fix, make easier, add or promote — and
 * the tables behind every one of them, downloadable for analysis.
 *
 * Everything here is counts. The apps send per-screen and per-task tallies per
 * day; the server keeps them per teacher account; the nightly analysis turns them
 * into weekly facts and findings. No student, parent or assistant is ever named,
 * and the only person named anywhere is a teacher on the churn-risk list.
 *
 * Two clocks, said out loud on the page: the week (Saturday → Friday, Cairo)
 * drives the KPIs, findings, adoption and churn; the date window (ending
 * yesterday, because today is unfinished) drives screens, funnels and exports.
 */
@Component({
  selector: 'app-product-insights',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    KpiTileComponent,
    PiFindingsComponent,
    PiScreensComponent,
    PiFunnelsComponent,
    PiOnboardingComponent,
    PiAdoptionComponent,
    PiChurnComponent,
    PiReleasesComponent,
    PiSuggestionsComponent,
  ],
  template: `
    <header class="head">
      <div>
        <h1>Usage insights · <span class="ar-title" lang="ar" dir="rtl">رؤى الاستخدام</span></h1>
        <p class="sub">
          How each role uses the app — what to fix, make easier, add or promote, with the numbers
          behind it. Counts only: nobody below the teacher is ever named.
        </p>
      </div>
      <div class="actions">
        <label class="week">
          <span class="lbl">Week</span>
          <select
            [disabled]="weeks().length === 0"
            [value]="shownWeek() ?? ''"
            (change)="pickWeek($any($event.target).value)"
            aria-label="Week, Saturday to Friday"
          >
            @if (weeks().length === 0) {
              <option value="">No week analysed yet</option>
            }
            @for (w of weeks(); track w) {
              <option [value]="w">{{ week(w) }}</option>
            }
          </select>
        </label>
        <button type="button" class="btn primary" [disabled]="running()" (click)="runNow()">
          {{ running() ? 'Queuing…' : 'Run analysis now' }}
        </button>
      </div>
    </header>

    @if (jobId(); as id) {
      <div class="notice" data-tone="accent" role="status">
        <p>
          Analysis queued as job <span class="code">{{ id }}</span>. It usually takes a few minutes;
          refresh to see the new numbers.
        </p>
        <button type="button" class="btn" (click)="refreshAll()">Refresh</button>
      </div>
    }

    @switch (overview().status) {
      @case ('error') {
        <div class="fail" role="alert">
          <h2>Could not load the overview</h2>
          <p>{{ overview().message ?? 'The request did not come back. The figures at the top are not current.' }}</p>
          <button type="button" class="btn" (click)="reloadOverview()">Try again</button>
        </div>
      }
      @default {
        @if (overview().data; as o) {
          @if (!o.captureEnabled) {
            <div class="notice" data-tone="quiet">
              <p>
                <strong>Recording is off. </strong><span class="code">ProductInsights__Enabled</span> is
                false, so the apps are not sending screen or task counts. Screens and funnels show only
                what was recorded before it was turned off.
              </p>
            </div>
          }
          @if (!o.nightlyEnabled) {
            <div class="notice" data-tone="quiet">
              <p>
                <strong>The nightly analysis is off. </strong><span class="code">ProductInsights__NightlyJob__Enabled</span> is false, so weekly
                facts, findings, adoption and churn risk are not being refreshed.
                {{ o.lastRunAtUtc ? 'Last run ' + ago(o.lastRunAtUtc) + '.' : 'It has never run.' }}
              </p>
            </div>
          }

          <p class="stamp" [class.dim]="overview().status === 'loading'">
            {{ week(o.weekStart) }} ·
            @if (o.lastRunAtUtc) {
              analysed {{ ago(o.lastRunAtUtc) }} ({{ stamp(o.lastRunAtUtc) }})
            } @else {
              no analysis has run yet
            }
          </p>

          <div class="kpis" [class.dim]="overview().status === 'loading'">
            <app-kpi-tile label="Active teachers" [value]="o.kpis.activeTeachers" [caption]="d(o.kpis.activeTeachers, o.kpis.activeTeachersPrev)" />
            <app-kpi-tile label="Active assistants" [value]="o.kpis.activeAssistants" [caption]="d(o.kpis.activeAssistants, o.kpis.activeAssistantsPrev)" />
            <app-kpi-tile label="Active students" [value]="o.kpis.activeStudents" [caption]="d(o.kpis.activeStudents, o.kpis.activeStudentsPrev)" />
            <app-kpi-tile label="Active parents" [value]="o.kpis.activeParents" [caption]="d(o.kpis.activeParents, o.kpis.activeParentsPrev)" />
            <!-- Same look as a KPI tile, but a real button: it opens the list it counts. -->
            <button type="button" class="tile tile-btn" (click)="go('churn')">
              <span class="tn tnum">{{ n(o.kpis.churnRisk) }}</span>
              <span class="tl">Churn risk</span>
              <span class="tc" [attr.data-tone]="o.kpis.churnRisk > 0 ? 'risk' : null">Teachers whose work fell by half or more — open the list</span>
            </button>
          </div>

          <div class="cats" role="group" aria-label="Findings by what to do">
            @for (c of categories; track c) {
              <button type="button" class="cat" [attr.data-cat]="c" (click)="openCategory(c)">
                <span class="n tnum">{{ n(o.findingsByCategory[c]) }}</span>
                <span class="l">{{ catLabel(c) }}</span>
                <span class="h">{{ catHint(c) }}</span>
              </button>
            }
          </div>
        } @else {
          <div class="kpis">
            @for (i of [0, 1, 2, 3, 4]; track i) {
              <div class="sk-tile"></div>
            }
          </div>
          <span class="sr" aria-live="polite">Loading the overview</span>
        }
      }
    }

    <nav class="tabs" role="tablist" aria-label="Usage insights views" (keydown)="onTabKey($event)">
      @for (t of tabs; track t.id) {
        <button
          type="button"
          role="tab"
          [id]="'pi-tab-' + t.id"
          [attr.aria-selected]="tab() === t.id"
          [attr.aria-controls]="'pi-panel'"
          [attr.tabindex]="tab() === t.id ? 0 : -1"
          [class.on]="tab() === t.id"
          (click)="go(t.id)"
        >
          {{ t.label }}
        </button>
      }
    </nav>

    <section id="pi-panel" role="tabpanel" [attr.aria-labelledby]="'pi-tab-' + tab()" class="pi-panel">
      @if (isRangeTab()) {
        <div class="range-bar">
          <span class="lbl" id="pi-window">Dates</span>
          <div class="window" role="group" aria-labelledby="pi-window">
            @for (w of windows; track w.days) {
              <button type="button" [class.on]="windowDays() === w.days" [attr.aria-pressed]="windowDays() === w.days" (click)="windowDays.set(w.days)">
                {{ w.label }}
              </button>
            }
          </div>
          <span class="cap">{{ day(range().from) }} – {{ day(range().to) }} (ends yesterday)</span>
        </div>
      }

      @for (g of generation(); track g) {
        @switch (tab()) {
          @case ('findings') {
            <app-pi-findings
              [week]="week$()"
              [role]="findingsRole()"
              [category]="findingsCategory()"
              [counts]="overview().data?.findingsByCategory ?? null"
              (roleChange)="findingsRole.set($event)"
              (categoryChange)="findingsCategory.set($event)"
              (openLink)="follow($event)"
            />
          }
          @case ('screens') {
            <app-pi-screens
              [range]="range()"
              [role]="screensRole()"
              [search]="screenSearch()"
              [focus]="screenFocus()"
              (roleChange)="screensRole.set($event)"
              (searchChange)="screenSearch.set($event)"
            />
          }
          @case ('funnels') {
            <app-pi-funnels
              [range]="range()"
              [role]="funnelsRole()"
              [focus]="funnelFocus()"
              (roleChange)="funnelsRole.set($event)"
            />
          }
          @case ('onboarding') {
            <app-pi-onboarding [range]="range()" />
          }
          @case ('adoption') {
            <app-pi-adoption [week]="week$()" [focus]="adoptionFocus()" />
          }
          @case ('suggestions') {
            <app-pi-suggestions />
          }
          @case ('churn') {
            <app-pi-churn [week]="week$()" />
          }
          @case ('releases') {
            <app-pi-releases />
          }
          @case ('export') {
            <div class="exports">
              <p class="lead">
                CSV files for analysis in Excel or Google Sheets (UTF-8, Arabic-safe). Each one covers
                the dates above. The same tables are readable in SQL as read-only views in the
                <span class="code">analytics</span> schema — the metric definitions are in
                <span class="code">docs/product-insights.md</span> in the API repository.
              </p>
              @for (e of exports; track e.table) {
                <div class="exp">
                  <div>
                    <h3>{{ e.title }}</h3>
                    <p>{{ e.text }}</p>
                  </div>
                  <button
                    type="button"
                    class="btn"
                    [disabled]="exporter.busy() !== null"
                    (click)="exporter.download(e.table, range())"
                  >
                    {{ exporter.busy() === e.table ? 'Preparing…' : 'Download CSV' }}
                  </button>
                </div>
              }
              @if (exporter.lastError(); as err) {
                <p class="exp-err" role="alert">{{ err }}</p>
              }
            </div>
          }
        }
      }
    </section>
  `,
  styleUrls: ['./pi-shared.css'],
  styles: [
    `
      :host {
        display: block;
        padding: var(--s-5);
        max-width: 1280px;
        overflow-x: hidden;
      }
      .head {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--s-4);
        margin-bottom: var(--s-4);
      }
      h1 {
        margin: 0;
        font-size: var(--t-xl);
        font-weight: 700;
        letter-spacing: -0.02em;
      }
      .ar-title {
        font-weight: 600;
        color: var(--ink-2);
        letter-spacing: 0;
      }
      .sub {
        margin: var(--s-2) 0 0;
        font-size: var(--t-sm);
        color: var(--ink-3);
        max-width: 72ch;
      }
      .actions {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-end;
        gap: var(--s-3);
      }
      .week {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .lbl {
        font-size: var(--t-xs);
        color: var(--ink-3);
      }

      .notice {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--s-3);
        padding: var(--s-3) var(--s-4);
        margin-bottom: var(--s-3);
        border-radius: var(--r-md);
        background: var(--quiet-soft);
      }
      .notice[data-tone='accent'] {
        background: var(--accent-soft);
      }
      .notice p {
        margin: 0;
        font-size: var(--t-sm);
        color: var(--ink-2);
        max-width: 90ch;
      }
      .notice .code,
      .lead .code {
        display: inline;
        font-size: inherit;
        color: var(--ink);
      }

      .stamp {
        margin: var(--s-2) 0 var(--s-3);
        font-size: var(--t-xs);
        color: var(--ink-3);
      }
      .dim {
        opacity: 0.6;
      }
      .kpis {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
        gap: var(--s-3);
        margin-bottom: var(--s-3);
      }
      .tile-btn {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        padding: var(--s-3) var(--s-4);
        border: 1px solid var(--rule);
        border-radius: var(--r-md);
        background: var(--surface);
        font: inherit;
        text-align: left;
        cursor: pointer;
        min-width: 0;
      }
      .tile-btn:hover {
        border-color: var(--ink-4);
      }
      .tile-btn:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
      }
      .tn {
        font-size: var(--t-lg);
        font-weight: 700;
        color: var(--ink);
      }
      .tl {
        font-size: var(--t-sm);
        color: var(--ink-2);
      }
      .tc {
        font-size: var(--t-xs);
        color: var(--ink-3);
      }
      .tc[data-tone='risk'] {
        color: var(--risk);
      }
      .sk-tile {
        height: 84px;
        border-radius: var(--r-md);
        background: var(--quiet-soft);
      }

      .cats {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
        gap: var(--s-3);
        margin-bottom: var(--s-5);
      }
      .cat {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 2px;
        padding: var(--s-3) var(--s-4);
        border: 1px solid var(--rule);
        border-left-width: 4px;
        border-radius: var(--r-md);
        background: var(--surface);
        font: inherit;
        text-align: left;
        cursor: pointer;
      }
      .cat:hover {
        border-color: var(--ink-4);
      }
      .cat:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
      }
      /* The edge repeats the category; the word under the number carries it. */
      .cat[data-cat='fix'] {
        border-left-color: var(--gone);
      }
      .cat[data-cat='makeEasier'] {
        border-left-color: var(--risk);
      }
      .cat[data-cat='add'] {
        border-left-color: var(--accent);
      }
      .cat[data-cat='promote'] {
        border-left-color: var(--live);
      }
      .cat .n {
        font-size: var(--t-lg);
        font-weight: 700;
        color: var(--ink);
      }
      .cat .l {
        font-size: var(--t-sm);
        font-weight: 600;
        color: var(--ink);
      }
      .cat .h {
        font-size: var(--t-xs);
        color: var(--ink-3);
      }

      .tabs {
        display: flex;
        gap: var(--s-1);
        overflow-x: auto;
        border-bottom: 1px solid var(--rule);
        margin-bottom: var(--s-4);
        scrollbar-width: thin;
      }
      .tabs button {
        flex: 0 0 auto;
        min-height: 44px;
        padding: 0 var(--s-3);
        border: 0;
        border-bottom: 2px solid transparent;
        background: none;
        font: inherit;
        font-size: var(--t-sm);
        color: var(--ink-2);
        cursor: pointer;
        white-space: nowrap;
      }
      .tabs button.on {
        border-bottom-color: var(--accent);
        color: var(--ink);
        font-weight: 600;
      }
      .tabs button:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: -2px;
      }

      .range-bar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--s-2) var(--s-3);
        margin-bottom: var(--s-4);
      }
      .range-bar .cap {
        display: inline;
      }

      .exports {
        display: flex;
        flex-direction: column;
        gap: var(--s-3);
      }
      .lead {
        margin: 0 0 var(--s-2);
        font-size: var(--t-sm);
        font-weight: 400;
        color: var(--ink-2);
        max-width: 90ch;
      }
      .exp {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: var(--s-3);
        padding: var(--s-3) var(--s-4);
        background: var(--surface);
        border: 1px solid var(--rule);
        border-radius: var(--r-md);
      }
      .exp h3 {
        margin: 0 0 2px;
        font-size: var(--t-base);
        font-weight: 650;
      }
      .exp p {
        margin: 0;
        font-size: var(--t-xs);
        color: var(--ink-3);
        max-width: 80ch;
      }
      .exp-err {
        margin: 0;
        padding: var(--s-3) var(--s-4);
        border-radius: var(--r-md);
        background: var(--gone-soft);
        color: var(--gone);
        font-size: var(--t-sm);
      }

      @media (max-width: 575.98px) {
        :host {
          padding: var(--s-4) var(--s-3);
        }
        h1 {
          font-size: var(--t-lg);
        }
        .actions,
        .week {
          width: 100%;
        }
        .actions .btn {
          width: 100%;
        }
      }
    `,
  ],
})
export class ProductInsightsComponent {
  private readonly api = inject(ProductInsightsService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly exporter = inject(PiExportService);

  protected readonly tabs = TABS;
  protected readonly windows = WINDOWS;
  protected readonly exports = EXPORTS;
  protected readonly categories: FindingCategory[] = ['fix', 'makeEasier', 'add', 'promote'];

  protected readonly tab = signal<Tab>(initialTab(this.route.snapshot.queryParamMap.get('tab')));

  /** The picked week; null = the server's default (the last complete week). */
  private readonly pickedWeek = signal<string | null>(null);
  /** What the week-driven tabs are given. */
  protected readonly week$ = this.pickedWeek.asReadonly();

  protected readonly windowDays = signal(28);
  protected readonly range = computed(() => rangeEndingYesterday(this.windowDays()));
  protected readonly isRangeTab = computed(() => RANGE_TABS.includes(this.tab()));

  protected readonly findingsRole = signal<RoleFilter>('');
  protected readonly findingsCategory = signal<CategoryFilter>('');
  protected readonly screensRole = signal<RoleFilter>('');
  protected readonly screenSearch = signal('');
  protected readonly screenFocus = signal<string | null>(null);
  protected readonly funnelsRole = signal<RoleFilter>('');
  protected readonly funnelFocus = signal<string | null>(null);
  protected readonly adoptionFocus = signal<string | null>(null);

  protected readonly running = signal(false);
  protected readonly jobId = signal<string | null>(null);

  /** Bumped by Refresh to rebuild the open tab, so it reads again. */
  private readonly gen = signal(0);
  protected readonly generation = computed(() => [this.gen()]);

  private readonly overviewTick = signal(0);
  private readonly overviewQuery = computed(() => ({ week: this.pickedWeek(), tick: this.overviewTick() }));

  protected readonly overview = toSignal(
    trackLoad(toObservable(this.overviewQuery), (q) => this.api.getOverview(q.week)),
    { initialValue: LOADING },
  );

  protected readonly weeks = computed<string[]>(() => this.overview().data?.availableWeeks ?? []);
  protected readonly shownWeek = computed(() => this.pickedWeek() ?? this.overview().data?.weekStart ?? null);

  constructor() {
    // On a phone the tab row scrolls: a link to a later tab shows that tab, not only its page.
    afterNextRender(() => document.getElementById(`pi-tab-${this.tab()}`)?.scrollIntoView({ block: 'nearest', inline: 'center' }));
  }

  go(tab: Tab): void {
    this.tab.set(tab);
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab: tab === 'findings' ? null : tab },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  pickWeek(value: string): void {
    this.pickedWeek.set(value || null);
  }

  openCategory(c: FindingCategory): void {
    this.findingsRole.set('');
    this.findingsCategory.set(c);
    this.go('findings');
  }

  /** A finding's link: switch to its view with its filter applied. */
  follow(link: FindingLink): void {
    const role = (link.role ?? '') as RoleFilter;
    switch (link.view) {
      case 'screens':
        this.screensRole.set(role);
        this.screenFocus.set(link.subject);
        this.screenSearch.set(link.subject ?? '');
        break;
      case 'funnels':
        this.funnelsRole.set(role);
        this.funnelFocus.set(link.subject);
        break;
      case 'adoption':
        this.adoptionFocus.set(link.subject);
        break;
    }
    this.go(link.view);
  }

  reloadOverview(): void {
    this.overviewTick.update((t) => t + 1);
  }

  refreshAll(): void {
    this.jobId.set(null);
    this.reloadOverview();
    this.gen.update((g) => g + 1);
  }

  async runNow(): Promise<void> {
    const o = this.overview().data;
    const off = o && !o.nightlyEnabled;
    const ok = await this.confirm.open({
      title: 'Run the analysis now?',
      message:
        'This queues the nightly analysis — weekly teacher facts, findings and the retention clean-up — to run once on the server now. It reads the usage tables in small batches and changes no teacher data.' +
        (off
          ? ' The nightly switch (ProductInsights__NightlyJob__Enabled) is OFF, so the run will stop at once and write nothing until it is turned on.'
          : ''),
      confirmText: 'Run now',
    });
    if (!ok) return;
    this.running.set(true);
    this.api.runNow().subscribe({
      next: ({ jobId }) => {
        this.running.set(false);
        this.jobId.set(jobId);
        this.toast.success(`Analysis queued — job ${jobId}.`);
      },
      error: (err: unknown) => {
        this.running.set(false);
        this.toast.error(readErrorMessage(err) ?? 'The analysis was not queued. Try again in a moment.');
      },
    });
  }

  /** Arrow keys move between tabs (the WAI-ARIA tabs pattern). */
  onTabKey(e: KeyboardEvent): void {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const i = TABS.findIndex((t) => t.id === this.tab());
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? TABS.length - 1
          : (i + (e.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
    this.go(TABS[next].id);
    queueMicrotask(() => document.getElementById(`pi-tab-${TABS[next].id}`)?.focus());
  }

  protected d(now: number, prev: number): string {
    return delta(now, prev);
  }
  protected n(v: number | undefined): string {
    return int(v ?? 0);
  }
  protected catLabel(c: FindingCategory): string {
    return CATEGORY_LABELS[c];
  }
  protected catHint(c: FindingCategory): string {
    return CATEGORY_HINTS[c];
  }
  protected week(w: string | null): string {
    return weekLabel(w);
  }
  protected day(dd: string): string {
    return dayLabel(dd);
  }
  protected ago(iso: string): string {
    return timeAgo(iso);
  }
  protected stamp(iso: string): string {
    return formatDateTime(iso);
  }
}

function initialTab(value: string | null): Tab {
  return TABS.some((t) => t.id === value) ? (value as Tab) : 'findings';
}
