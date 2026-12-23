import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ProductInsightsService, ReleaseRow } from '../../core/services/product-insights.service';
import { plainWords } from '../../shared/utils/feature-labels';
import { dayLabel, FUNNEL_LABELS, int, ms, pct } from './pi-format';
import { LOADING, trackLoad } from './pi-load';

const WINDOWS = [7, 14, 28];

interface MeasureRow {
  label: string;
  before: string;
  after: string;
  change: string;
}

/**
 * RELEASES — for each app build, the same measures in the days before it first
 * reached enough accounts and the days after. Changes are stated as plain
 * differences (points, seconds, counts) and deliberately NOT coloured good/bad:
 * more opens after a release can be adoption or confusion, and the table cannot
 * tell which.
 */
@Component({
  selector: 'app-pi-releases',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="bar">
      <span class="lbl" id="pi-rel-window">Days on each side</span>
      <div class="window" role="group" aria-labelledby="pi-rel-window">
        @for (w of windows; track w) {
          <button type="button" [class.on]="windowDays() === w" [attr.aria-pressed]="windowDays() === w" (click)="windowDays.set(w)">
            {{ w }} days
          </button>
        }
      </div>
    </div>

    @switch (state().status) {
      @case ('error') {
        <div class="fail" role="alert">
          <h2>Could not load the releases</h2>
          <p>{{ state().message ?? 'The request did not come back. Nothing on this tab is current.' }}</p>
          <button type="button" class="btn" (click)="retry()">Try again</button>
        </div>
      }
      @default {
        @if (state().data; as d) {
          @if (d.items.length === 0) {
            <div class="empty">
              <h2>No app build has been seen widely enough yet</h2>
              <p>
                A build counts as released on the first day enough accounts send data from it. Builds
                are read from the recorded screens, so this fills once recording has been on across a
                store update.
              </p>
            </div>
          } @else {
            <div class="list" [class.dim]="state().status === 'loading'">
              @for (r of d.items; track r.build) {
                <section class="card">
                  <header>
                    <h3>Build {{ r.build }}</h3>
                    <p class="cap">
                      First seen {{ day(r.firstSeenDay) }} · {{ n(r.accounts) }}
                      {{ r.accounts === 1 ? 'account' : 'accounts' }} on it
                    </p>
                  </header>
                  <div class="t-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Measure</th>
                          <th scope="col" class="num">{{ windowDays() }} days before</th>
                          <th scope="col" class="num">{{ windowDays() }} days after</th>
                          <th scope="col" class="num">Difference</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (m of measures(r); track m.label) {
                          <tr>
                            <th scope="row">{{ m.label }}</th>
                            <td class="num">{{ m.before }}</td>
                            <td class="num">{{ m.after }}</td>
                            <td class="num">{{ m.change }}</td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                </section>
              }
            </div>
          }
        } @else {
          @for (i of skeleton; track i) {
            <div class="sk-row"></div>
          }
          <span class="sr" aria-live="polite">Loading releases</span>
        }
      }
    }
  `,
  styleUrls: ['./pi-shared.css'],
  styles: [
    `
      .lbl {
        font-size: var(--t-sm);
        color: var(--ink-2);
      }
      .dim {
        opacity: 0.6;
      }
      .list {
        display: flex;
        flex-direction: column;
        gap: var(--s-3);
      }
      .card {
        padding: var(--s-4);
        background: var(--surface);
        border: 1px solid var(--rule);
        border-radius: var(--r-md);
      }
      h3 {
        margin: 0;
        font-size: var(--t-md);
        font-weight: 650;
      }
      .card .cap {
        margin-bottom: var(--s-3);
      }
      table {
        min-width: 520px;
      }
      tbody th {
        text-align: left;
        font-weight: 500;
        color: var(--ink-2);
        padding: var(--s-2) var(--s-3);
        border-bottom: 1px solid var(--rule);
      }
      tbody td {
        padding: var(--s-2) var(--s-3);
      }
    `,
  ],
})
export class PiReleasesComponent {
  private readonly api = inject(ProductInsightsService);

  protected readonly windows = WINDOWS;
  protected readonly windowDays = signal(14);
  protected readonly skeleton = [0, 1, 2];
  private readonly tick = signal(0);

  private readonly query = computed(() => ({ days: this.windowDays(), tick: this.tick() }));

  protected readonly state = toSignal(
    trackLoad(toObservable(this.query), (q) => this.api.getReleases(q.days)),
    { initialValue: LOADING },
  );

  retry(): void {
    this.tick.update((t) => t + 1);
  }

  protected measures(r: ReleaseRow): MeasureRow[] {
    const rows: MeasureRow[] = [
      rateRow('Error shown (share of opens)', r.before.errorRate, r.after.errorRate),
      rateRow('Back, no action (share of opens)', r.before.backNoActionRate, r.after.backNoActionRate),
      {
        label: 'p75 load',
        before: ms(r.before.p75LoadMs),
        after: ms(r.after.p75LoadMs),
        change:
          r.before.p75LoadMs == null || r.after.p75LoadMs == null
            ? '—'
            : signed((r.after.p75LoadMs - r.before.p75LoadMs) / 1000, 1) + ' s',
      },
      {
        label: 'Screen opens',
        before: int(r.before.opens),
        after: int(r.after.opens),
        change: signedInt(r.after.opens - r.before.opens),
      },
    ];
    const ids = new Set<string>([...r.before.funnels.map((f) => f.funnel), ...r.after.funnels.map((f) => f.funnel)]);
    for (const id of ids) {
      const b = r.before.funnels.find((f) => f.funnel === id)?.completionRate ?? null;
      const a = r.after.funnels.find((f) => f.funnel === id)?.completionRate ?? null;
      rows.push(rateRow(`Finished: ${FUNNEL_LABELS[id] ?? plainWords(id)}`, b, a));
    }
    return rows;
  }

  protected n(v: number): string {
    return int(v);
  }
  protected day(d: string): string {
    return dayLabel(d);
  }
}

function rateRow(label: string, before: number | null, after: number | null): MeasureRow {
  return {
    label,
    before: pct(before),
    after: pct(after),
    change: before == null || after == null ? '—' : signed((after - before) * 100, 1) + ' pts',
  };
}

function signed(v: number, digits: number): string {
  const r = Number(v.toFixed(digits));
  if (r === 0) return '0';
  return `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(digits)}`;
}

function signedInt(v: number): string {
  if (v === 0) return '0';
  return `${v > 0 ? '+' : '−'}${int(Math.abs(v))}`;
}
