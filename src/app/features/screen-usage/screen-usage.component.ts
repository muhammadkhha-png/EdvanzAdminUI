import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import {
  ScreenUsageReport,
  ScreenUsageRole,
  ScreenUsageRow,
  ScreenUsageService,
} from '../../core/services/screen-usage.service';
import { MEDIAN_TIME_LABELS, USAGE_ROLE_LABELS } from '../../shared/utils/feature-labels';

/** A rate at or above this is called out in words on the row. */
const HIGH = { back: 0.4, error: 0.05, empty: 0.3 };

const ROLES: (ScreenUsageRole | '')[] = ['', 'Teacher', 'Assistant', 'Center', 'CenterAssistant'];

/** YYYY-MM-DD in UTC (the API reads the range as calendar days). */
function isoDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * SCREEN USAGE — where the app's UX is weak.
 *
 * Phones that have the switch on count, per screen and per day, how often a screen
 * came on top, how long it stayed, how often it was left with back and nothing done,
 * and how often it showed a failure or an empty state. No names, no students, no
 * amounts — screen ids and counts only. The API ranks the screens weakest first;
 * screens with fewer opens than the threshold sink to the bottom so one odd visit
 * does not top the list.
 */
@Component({
  selector: 'app-screen-usage',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="head">
      <h1>Screen usage</h1>
      <p class="sub">
        Where the app is weak: per screen, how often it opens, how long people stay, how often they
        leave with back and do nothing, and how often it shows a failure or an empty state. Screen
        ids and counts only — no names, students or amounts.
      </p>
    </header>

    <form class="filters" (ngSubmit)="load()">
      <label>
        <span>From</span>
        <input type="date" name="from" [(ngModel)]="from" required />
      </label>
      <label>
        <span>To</span>
        <input type="date" name="to" [(ngModel)]="to" required />
      </label>
      <label>
        <span>Role</span>
        <select name="role" [(ngModel)]="role">
          @for (r of roles; track r) {
            <option [value]="r">{{ roleLabel(r) }}</option>
          }
        </select>
      </label>
      <label>
        <span>Rank screens with at least</span>
        <input type="number" name="minOpens" min="0" [(ngModel)]="minOpens" />
        <span class="cap">opens</span>
      </label>
      <button type="submit" class="btn primary" [disabled]="loading()">
        {{ loading() ? 'Loading…' : 'Show' }}
      </button>
    </form>

    @if (loading() && !report()) {
      <div class="sk" aria-busy="true" aria-live="polite"><span class="sr">Loading screen usage</span></div>
    } @else if (error()) {
      <div class="empty" role="alert">
        <h2>Could not load screen usage</h2>
        <p>{{ error() }}</p>
        <button type="button" class="btn" (click)="load()">Try again</button>
      </div>
    } @else if (report()) {
      @if (!rep().collectionEnabled) {
        <div class="notice">
          <strong>Collection is switched off (ScreenUsage__Enabled) — showing stored rows only.</strong>
          Phones record and send nothing until it is turned on and the app restarts.
        </div>
      }
      <p class="summary">
        {{ rep().from }} to {{ rep().to }} · {{ roleLabel(rep().role ?? '') }} ·
        {{ rep().totalOpens }} {{ rep().totalOpens === 1 ? 'open' : 'opens' }} by
        {{ rep().teachers }} {{ rep().teachers === 1 ? 'teacher' : 'teachers' }}
      </p>

      @if (rep().screens.length === 0) {
        <div class="empty">
          <h2>No screen usage in this range</h2>
          <p>{{ emptyBlurb() }}</p>
        </div>
      } @else {
        <div class="t-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Screen</th>
                <th scope="col">Opens</th>
                <th scope="col">Teachers</th>
                <th scope="col">Median time</th>
                <th scope="col">Back, nothing done</th>
                <th scope="col">Errors</th>
                <th scope="col">Empty</th>
                <th scope="col">Weak score</th>
              </tr>
            </thead>
            <tbody>
              @for (s of rep().screens; track s.screen; let i = $index) {
                <tr>
                  <td class="tnum">{{ i + 1 }}</td>
                  <td>
                    <span class="code">{{ s.screen }}</span>
                    @if (flags(s).length) {
                      <span class="flag">{{ flags(s).join(' · ') }}</span>
                    }
                    @if (s.opens < minOpensUsed()) {
                      <span class="cap">Too few opens to rank</span>
                    }
                  </td>
                  <td class="tnum">{{ s.opens }}</td>
                  <td class="tnum">{{ s.teachers }}</td>
                  <td>{{ median(s) }}</td>
                  <td class="tnum" [class.hi]="s.backWithoutActionRate >= high.back">{{ pct(s.backWithoutActionRate) }}</td>
                  <td class="tnum" [class.hi]="s.errorRate >= high.error">{{ pct(s.errorRate) }}</td>
                  <td class="tnum" [class.hi]="s.emptyRate >= high.empty">{{ pct(s.emptyRate) }}</td>
                  <td class="tnum">{{ s.weakScore.toFixed(3) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <p class="fine">
          Weak score = 0.5 × back-nothing-done + 1.0 × error + 0.3 × empty rate. A screen is called
          out in words when back-nothing-done is 40% or more, errors 5% or more, or empty 30% or more.
          Median time is the bucket that holds the middle visit.
        </p>
      }
    }
  `,
  styles: [
    `
      :host { display: block; padding: var(--s-5); max-width: 1180px; overflow-x: hidden; }
      h1 { margin: 0; font-size: var(--t-xl); font-weight: 700; letter-spacing: -0.02em; }
      .sub { margin: var(--s-2) 0 var(--s-4); font-size: var(--t-sm); color: var(--ink-3); max-width: 78ch; }
      .filters { display: flex; flex-wrap: wrap; align-items: flex-end; gap: var(--s-3); margin-bottom: var(--s-4); }
      .filters label { display: flex; flex-direction: column; gap: 2px; font-size: var(--t-xs); color: var(--ink-3); }
      .filters input, .filters select {
        min-height: 40px; padding: 0 var(--s-2); border: 1px solid var(--rule); border-radius: var(--r-sm);
        background: var(--surface); font: inherit; font-size: var(--t-sm); color: var(--ink);
      }
      .filters input[type='number'] { width: 90px; }
      .btn {
        display: inline-flex; align-items: center; min-height: 40px; padding: 0 var(--s-4); border: 0;
        border-radius: var(--r-sm); background: var(--quiet-soft); font: inherit; font-size: var(--t-sm);
        font-weight: 600; color: var(--ink-2); cursor: pointer;
      }
      .btn.primary { background: var(--accent); color: var(--surface); }
      .btn:disabled { opacity: 0.55; cursor: default; }
      .btn:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
      .notice {
        padding: var(--s-3) var(--s-4); margin-bottom: var(--s-4); border-radius: var(--r-md);
        background: var(--risk-soft); color: var(--ink-2); font-size: var(--t-sm);
      }
      .notice strong { display: block; color: var(--risk); margin-bottom: 2px; }
      .summary { font-size: var(--t-sm); color: var(--ink-2); margin: 0 0 var(--s-3); }
      .t-scroll { overflow-x: auto; background: var(--surface); border-radius: var(--r-md); }
      table { width: 100%; min-width: 900px; border-collapse: collapse; font-size: var(--t-sm); }
      thead th {
        position: sticky; top: 0; padding: var(--s-3); background: var(--surface); text-align: left;
        font-size: var(--t-xs); font-weight: 600; color: var(--ink-3); white-space: nowrap;
      }
      tbody td { padding: var(--s-3); vertical-align: top; }
      tbody tr:nth-child(odd) { background: var(--surface-2); }
      .code { display: block; font-family: var(--font-mono); font-size: var(--t-xs); color: var(--ink); word-break: break-all; }
      .flag { display: block; margin-top: 2px; font-size: var(--t-xs); font-weight: 650; color: var(--risk); }
      .cap { display: block; font-size: var(--t-xs); color: var(--ink-3); }
      /* The high rate is also named in words under the screen id; the weight repeats it. */
      .hi { font-weight: 700; color: var(--risk); }
      .fine { margin-top: var(--s-3); font-size: var(--t-xs); color: var(--ink-3); max-width: 84ch; }
      .empty { padding: var(--s-7) 0; text-align: center; }
      .empty h2 { margin-bottom: var(--s-2); font-size: var(--t-md); }
      .empty p { color: var(--ink-3); margin: 0 auto var(--s-4); max-width: 60ch; }
      .sk {
        height: 320px; border-radius: var(--r-md);
        background: linear-gradient(90deg, var(--quiet-soft), var(--rule), var(--quiet-soft));
        background-size: 200% 100%; animation: shimmer 1.4s linear infinite;
      }
      @keyframes shimmer { to { background-position: -200% 0; } }
      @media (prefers-reduced-motion: reduce) { .sk { animation: none; } }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
      @media (max-width: 640px) { :host { padding: var(--s-4) var(--s-3); } }
    `,
  ],
})
export class ScreenUsageComponent {
  private readonly api = inject(ScreenUsageService);

  protected readonly roles = ROLES;
  protected readonly high = HIGH;

  protected from = isoDay(new Date(Date.now() - 29 * 86_400_000));
  protected to = isoDay(new Date());
  protected role: ScreenUsageRole | '' = '';
  protected minOpens = 20;

  protected readonly report = signal<ScreenUsageReport | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly minOpensUsed = signal(20);

  /** The loaded report; only read inside the branch where report() is set. */
  protected readonly rep = computed<ScreenUsageReport>(
    () => this.report() ?? { from: '', to: '', role: null, collectionEnabled: false, teachers: 0, totalOpens: 0, screens: [] },
  );

  constructor() {
    this.load();
  }

  protected readonly emptyBlurb = computed(() =>
    this.report()?.collectionEnabled
      ? 'No phone has sent screen counts for these days yet. Phones send at most every 15 minutes, so try a wider range or check back later.'
      : 'Collection is off, and nothing was stored for these days. Turn on ScreenUsage__Enabled in App Service, restart, and phones on the new build start sending.',
  );

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    const minOpens = Math.max(0, Math.floor(Number(this.minOpens) || 0));
    this.api.getReport({ from: this.from, to: this.to, role: this.role, minOpens }).subscribe({
      next: (r) => {
        this.minOpensUsed.set(minOpens);
        this.report.set(r);
        this.loading.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(
          e.error?.code === 'ScreenUsageInvalidRange'
            ? 'This range cannot be used: pick "From" on or before "To", at most 92 days apart.'
            : 'The request did not come back. Check the connection and try again.',
        );
      },
    });
  }

  protected roleLabel(r: string): string {
    return r ? (USAGE_ROLE_LABELS[r] ?? r) : 'Every role';
  }

  protected median(s: ScreenUsageRow): string {
    return s.medianTime ? (MEDIAN_TIME_LABELS[s.medianTime] ?? s.medianTime) : '—';
  }

  protected pct(rate: number): string {
    return `${(rate * 100).toFixed(1)}%`;
  }

  /** The high rates of a row, in words (never by colour alone). */
  protected flags(s: ScreenUsageRow): string[] {
    const out: string[] = [];
    if (s.backWithoutActionRate >= HIGH.back) out.push('Many leave without doing anything');
    if (s.errorRate >= HIGH.error) out.push('Shows failures often');
    if (s.emptyRate >= HIGH.empty) out.push('Often empty');
    return out;
  }
}
