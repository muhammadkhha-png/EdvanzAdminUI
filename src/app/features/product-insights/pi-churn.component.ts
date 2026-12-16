import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ProductInsightsService } from '../../core/services/product-insights.service';
import { dayLabel, int, PLAN_LABELS, weekLabel } from './pi-format';
import { LOADING, trackLoad } from './pi-load';

const FIRST_PAGE = 50;
const MAX_PAGE = 200;

/**
 * CHURN RISK — teachers whose work this week fell to half or less of their OWN
 * average over the four weeks before. Measured against themselves, so a big
 * centre and a one-class tutor are judged on the same scale. Worst first; the
 * name opens the teacher's record, which is where the call gets made.
 */
@Component({
  selector: 'app-pi-churn',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    @switch (state().status) {
      @case ('error') {
        <div class="fail" role="alert">
          <h2>Could not load the churn-risk list</h2>
          <p>{{ state().message ?? 'The request did not come back. Nothing on this tab is current.' }}</p>
          <button type="button" class="btn" (click)="retry()">Try again</button>
        </div>
      }
      @default {
        @if (state().data; as d) {
          <p class="range" aria-live="polite">
            @if (state().status === 'loading') {
              Updating…
            } @else {
              {{ d.items.length }} {{ d.items.length === 1 ? 'teacher' : 'teachers' }} · {{ weekText(d.weekStart) }}
            }
          </p>
          @if (d.items.length === 0) {
            <div class="empty">
              <h2>No teacher's activity fell by half this week</h2>
              <p>
                A teacher appears here when this week's work is half or less of their own average
                over the four weeks before, and that average was large enough to judge. If the
                nightly analysis has not run for this week, run it from the top of the page.
              </p>
            </div>
          } @else {
            <div class="t-scroll" [class.dim]="state().status === 'loading'">
              <table>
                <thead>
                  <tr>
                    <th scope="col">Teacher</th>
                    <th scope="col">Plan</th>
                    <th scope="col" class="num">Work this week</th>
                    <th scope="col" class="num">Usual week</th>
                    <th scope="col" class="num">Change</th>
                    <th scope="col" class="num">Active days</th>
                    <th scope="col">Last active</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of d.items; track r.teacherId) {
                    <tr>
                      <td>
                        <a class="tlink" dir="auto" [routerLink]="['/teacher', r.teacherId]">{{ r.teacherName }}</a>
                        <span class="code">#{{ r.teacherId }}</span>
                      </td>
                      <td>{{ plan(r.plan) }}</td>
                      <td class="num">{{ n(r.weekWrites) }}</td>
                      <td class="num">{{ n(round(r.baselineWrites)) }}</td>
                      <td class="num strong">{{ change(r.changePct) }}</td>
                      <td class="num">
                        {{ r.weekActiveDays }}
                        <span class="cap">usually {{ days(r.baselineActiveDays) }}</span>
                      </td>
                      <td>{{ day(r.lastActiveDay) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            @if (d.items.length >= limit() && limit() < maxPage) {
              <div class="more">
                <button type="button" class="btn" (click)="showMore()">Show up to {{ maxPage }}</button>
              </div>
            }
            <p class="note">
              "Work" counts records the account created or changed — attendance marks, collections,
              students, sessions, exams, videos, messages — by the teacher and their assistants.
              "Usual week" is the average of the four weeks before.
            </p>
          }
        } @else {
          @for (i of skeleton; track i) {
            <div class="sk-row"></div>
          }
          <span class="sr" aria-live="polite">Loading the churn-risk list</span>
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
        min-width: 820px;
      }
      .tlink {
        display: block;
        font-weight: 600;
        color: var(--accent);
        text-decoration: none;
      }
      .tlink:hover {
        text-decoration: underline;
      }
      .tlink:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
      }
      .strong {
        font-weight: 650;
        color: var(--ink);
      }
      .more {
        margin-top: var(--s-3);
      }
      .note {
        margin: var(--s-4) 0 0;
        font-size: var(--t-xs);
        color: var(--ink-3);
        max-width: 84ch;
      }
    `,
  ],
})
export class PiChurnComponent {
  private readonly api = inject(ProductInsightsService);

  readonly week = input<string | null>(null);

  protected readonly skeleton = [0, 1, 2, 3, 4];
  protected readonly maxPage = MAX_PAGE;
  protected readonly limit = signal(FIRST_PAGE);
  private readonly tick = signal(0);

  private readonly query = computed(() => ({ week: this.week(), limit: this.limit(), tick: this.tick() }));

  protected readonly state = toSignal(
    trackLoad(toObservable(this.query), (q) => this.api.getChurn(q.week, q.limit)),
    { initialValue: LOADING },
  );

  retry(): void {
    this.tick.update((t) => t + 1);
  }

  showMore(): void {
    this.limit.set(MAX_PAGE);
  }

  protected n(v: number): string {
    return int(v);
  }
  protected round(v: number): number {
    return Math.round(v);
  }
  protected change(p: number): string {
    return `−${Math.round(Math.abs(p) * 100)}%`;
  }
  protected days(v: number): string {
    return (Math.round(v * 10) / 10).toString();
  }
  protected plan(p: string): string {
    return PLAN_LABELS[p] ?? p;
  }
  protected day(d: string | null): string {
    return d ? dayLabel(d) : '—';
  }
  protected weekText(w: string): string {
    return weekLabel(w);
  }
}
