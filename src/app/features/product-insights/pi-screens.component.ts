import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { InsightScreenRow, ProductInsightsService } from '../../core/services/product-insights.service';
import { FilterChipsComponent } from '../../shared/ui/filter-chips.component';
import { ListSummaryComponent } from '../../shared/ui/list-summary.component';
import { PiExportService } from './pi-export';
import {
  dayLabel,
  DayRange,
  DWELL_LABELS,
  int,
  LOAD_LABELS,
  pct,
  ROLE_OPTIONS,
  roleLabel,
  RoleFilter,
} from './pi-format';
import { LOADING, trackLoad } from './pi-load';

type SortKey = 'opens' | 'accounts' | 'back' | 'error' | 'empty' | 'reopen' | 'p75';

interface Column {
  key: SortKey;
  label: string;
  hint: string;
}

const COLUMNS: Column[] = [
  { key: 'opens', label: 'Opens', hint: 'Times the screen was opened' },
  { key: 'accounts', label: 'Accounts', hint: 'Teacher accounts whose people opened it (students and parents count under their teacher)' },
  { key: 'back', label: 'Back, no action', hint: 'Visits left with Back before anything was saved or sent' },
  { key: 'error', label: 'Error shown', hint: 'Visits that showed the "could not load" panel' },
  { key: 'empty', label: 'Empty shown', hint: 'Visits that showed an empty state' },
  { key: 'reopen', label: 'Quick re-open', hint: 'Opens within 30 s of leaving the same screen' },
  { key: 'p75', label: 'p75 load', hint: 'Three in four visits had content by this time' },
];

/**
 * SCREENS — one row per screen and role over the chosen dates.
 *
 * The question it answers is "which screens are hard, broken or slow", so every
 * quality column sorts, and the slowest-first view is one click on "p75 load".
 * Rates are shares of OPENS; a dash means nothing to divide by, never zero.
 */
@Component({
  selector: 'app-pi-screens',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FilterChipsComponent, ListSummaryComponent],
  template: `
    <div class="bar">
      <app-filter-chips
        [options]="roleOptions"
        [value]="role()"
        ariaLabel="Role"
        (valueChange)="roleChange.emit($event)"
      />
    </div>
    <div class="bar">
      <label class="sr" for="pi-screen-search">Find a screen</label>
      <input
        id="pi-screen-search"
        type="search"
        placeholder="Find a screen by name or id"
        [value]="search()"
        (input)="searchChange.emit($any($event.target).value)"
      />
      <span class="grow"></span>
      <button
        type="button"
        class="btn"
        [disabled]="exporter.busy() !== null"
        (click)="exporter.download('screens', range())"
      >
        {{ exporter.busy() === 'screens' ? 'Preparing…' : 'Export CSV' }}
      </button>
    </div>

    @switch (state().status) {
      @case ('error') {
        <div class="fail" role="alert">
          <h2>Could not load the screens</h2>
          <p>{{ state().message ?? 'The request did not come back. Nothing on this tab is current.' }}</p>
          <button type="button" class="btn" (click)="retry()">Try again</button>
        </div>
      }
      @default {
        @if (state().data; as d) {
          <app-list-summary
            [shown]="rows().length"
            [total]="d.items.length"
            [loading]="state().status === 'loading'"
            [filtered]="!!search()"
            noun="screens"
          />
          <p class="range">{{ day(d.from) }} – {{ day(d.to) }}</p>

          @if (d.items.length === 0) {
            <div class="empty">
              <h2>No screen was recorded in these dates</h2>
              <p>
                The apps send screen counts only while recording is switched on
                (ProductInsights__Enabled) and the account's app has the redesign flag. Try a
                longer window, or check the switch notice at the top of the page.
              </p>
            </div>
          } @else if (rows().length === 0) {
            <div class="empty">
              <h2>No screen matches "{{ search() }}"</h2>
              <p>Search looks at the English name, the Arabic name and the screen id.</p>
            </div>
          } @else {
            <div class="t-scroll" [class.dim]="state().status === 'loading'">
              <table>
                <caption class="sr">Screens, sorted by {{ sortLabel() }}</caption>
                <thead>
                  <tr>
                    <th scope="col">Screen</th>
                    <th scope="col">Role</th>
                    @for (c of columns; track c.key) {
                      <th
                        scope="col"
                        class="num"
                        [attr.aria-sort]="sortKey() === c.key ? (desc() ? 'descending' : 'ascending') : null"
                      >
                        <button type="button" class="sort" [class.on]="sortKey() === c.key" [title]="c.hint" (click)="sortBy(c.key)">
                          {{ c.label }}
                          <span aria-hidden="true">{{ sortKey() === c.key ? (desc() ? '↓' : '↑') : '' }}</span>
                        </button>
                      </th>
                    }
                    <th scope="col">Median time</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of rows(); track r.screen + '|' + r.role) {
                    <tr [class.focus]="isFocus(r)">
                      <td class="who">
                        <span class="name">{{ r.nameEn || r.screen }}</span>
                        @if (r.nameAr) {
                          <span class="ar" dir="rtl" lang="ar">{{ r.nameAr }}</span>
                        }
                        <span class="code">{{ r.screen }}</span>
                      </td>
                      <td>{{ roleName(r.role) }}</td>
                      <td class="num">{{ n(r.opens) }}</td>
                      <td class="num">{{ n(r.accounts) }}</td>
                      <td class="num">{{ p(r.backNoActionRate) }}</td>
                      <td class="num">{{ p(r.errorRate) }}</td>
                      <td class="num">{{ p(r.emptyRate) }}</td>
                      <td class="num">{{ p(r.quickReopenRate) }}</td>
                      <td class="num">
                        {{ load(r) }}
                        <span class="cap">{{ r.loadSamples ? n(r.loadSamples) + ' samples' : 'no samples' }}</span>
                      </td>
                      <td>{{ dwell(r) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        } @else {
          @for (i of skeleton; track i) {
            <div class="sk-row"></div>
          }
          <span class="sr" aria-live="polite">Loading screens</span>
        }
      }
    }
  `,
  styleUrls: ['./pi-shared.css'],
  styles: [
    `
      .range {
        margin: 0 0 var(--s-3);
        font-size: var(--t-xs);
        color: var(--ink-3);
      }
      .dim {
        opacity: 0.6;
      }
      table {
        min-width: 980px;
      }
      td.who {
        min-width: 180px;
        max-width: 260px;
      }
      tr.focus td {
        background: var(--accent-soft);
      }
      input[type='search'] {
        min-width: 260px;
      }
      @media (max-width: 575.98px) {
        input[type='search'] {
          min-width: 0;
        }
      }
    `,
  ],
})
export class PiScreensComponent {
  private readonly api = inject(ProductInsightsService);
  protected readonly exporter = inject(PiExportService);

  readonly range = input.required<DayRange>();
  readonly role = input<RoleFilter>('');
  readonly search = input('');
  /** A screen id a finding pointed at; its row is highlighted. */
  readonly focus = input<string | null>(null);

  readonly roleChange = output<RoleFilter>();
  readonly searchChange = output<string>();

  protected readonly roleOptions = ROLE_OPTIONS;
  protected readonly columns = COLUMNS;
  protected readonly skeleton = [0, 1, 2, 3, 4, 5];

  protected readonly sortKey = signal<SortKey>('opens');
  protected readonly desc = signal(true);
  private readonly tick = signal(0);

  private readonly query = computed(() => ({
    from: this.range().from,
    to: this.range().to,
    role: this.role() || null,
    tick: this.tick(),
  }));

  protected readonly state = toSignal(
    trackLoad(toObservable(this.query), (q) => this.api.getScreens({ from: q.from, to: q.to, role: q.role })),
    { initialValue: LOADING },
  );

  protected readonly rows = computed<InsightScreenRow[]>(() => {
    const items = this.state().data?.items ?? [];
    const term = this.search().trim().toLowerCase();
    const filtered = term
      ? items.filter(
          (r) =>
            r.screen.toLowerCase().includes(term) ||
            (r.nameEn ?? '').toLowerCase().includes(term) ||
            (r.nameAr ?? '').includes(term),
        )
      : items;
    const key = this.sortKey();
    const dir = this.desc() ? -1 : 1;
    // Nulls ("not measured") sort LAST in both directions — they are not the best or the worst.
    return [...filtered].sort((a, b) => {
      const va = sortValue(a, key);
      const vb = sortValue(b, key);
      if (va == null && vb == null) return b.opens - a.opens;
      if (va == null) return 1;
      if (vb == null) return -1;
      return va === vb ? b.opens - a.opens : (va - vb) * dir;
    });
  });

  protected readonly sortLabel = computed(() => {
    const c = COLUMNS.find((x) => x.key === this.sortKey());
    return `${c?.label ?? ''}, ${this.desc() ? 'highest first' : 'lowest first'}`;
  });

  retry(): void {
    this.tick.update((t) => t + 1);
  }

  sortBy(key: SortKey): void {
    if (this.sortKey() === key) this.desc.update((d) => !d);
    else {
      this.sortKey.set(key);
      this.desc.set(true);
    }
  }

  protected isFocus(r: InsightScreenRow): boolean {
    const f = this.focus();
    return !!f && f === r.screen;
  }
  protected n(v: number): string {
    return int(v);
  }
  protected p(v: number | null): string {
    return pct(v);
  }
  protected load(r: InsightScreenRow): string {
    return r.p75Load ? LOAD_LABELS[r.p75Load] ?? r.p75Load : '—';
  }
  protected dwell(r: InsightScreenRow): string {
    return r.medianDwell ? DWELL_LABELS[r.medianDwell] ?? r.medianDwell : '—';
  }
  protected roleName(r: string): string {
    return roleLabel(r);
  }
  protected day(d: string): string {
    return dayLabel(d);
  }
}

function sortValue(r: InsightScreenRow, key: SortKey): number | null {
  switch (key) {
    case 'opens':
      return r.opens;
    case 'accounts':
      return r.accounts;
    case 'back':
      return r.backNoActionRate;
    case 'error':
      return r.errorRate;
    case 'empty':
      return r.emptyRate;
    case 'reopen':
      return r.quickReopenRate;
    case 'p75':
      return r.p75LoadMs;
  }
}
