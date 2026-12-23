import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  AdoptionFeature,
  AdoptionPlanRow,
  ProductInsightsService,
} from '../../core/services/product-insights.service';
import { ADOPTION_FEATURE_LABELS, delta, int, PLAN_LABELS, pct, roleLabel, weekLabel } from './pi-format';
import { LOADING, trackLoad } from './pi-load';
import { plainWords } from '../../shared/utils/feature-labels';

/**
 * ADOPTION — for each plan, what share of its ACTIVE teachers who are ENTITLED to a
 * feature actually used it this week. The denominator is entitlement, not the
 * whole plan: a Managerial teacher who cannot send messages is not a teacher who
 * ignores them. Below: how many accounts of each role were active, against the
 * previous week.
 *
 * Inline bars are one series (share), in one hue, on a 0–100% scale shared by every
 * cell — so a long bar means the same thing in every column.
 */
@Component({
  selector: 'app-pi-adoption',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (state().status) {
      @case ('error') {
        <div class="fail" role="alert">
          <h2>Could not load adoption</h2>
          <p>{{ state().message ?? 'The request did not come back. Nothing on this tab is current.' }}</p>
          <button type="button" class="btn" (click)="retry()">Try again</button>
        </div>
      }
      @default {
        @if (state().data; as d) {
          <p class="range" aria-live="polite">
            {{ state().status === 'loading' ? 'Updating…' : weekText(d.weekStart) }}
          </p>

          <h2 class="h">By plan</h2>
          @if (plans().length === 0) {
            <div class="empty">
              <h2>No weekly facts for this week yet</h2>
              <p>
                Adoption is read from the weekly teacher facts the nightly analysis writes. Run the
                analysis (top of the page) or pick an earlier week.
              </p>
            </div>
          } @else {
            <div class="t-scroll viz-root" [class.dim]="state().status === 'loading'">
              <table>
                <caption class="sr">
                  Share of entitled active teachers using each feature, by plan
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Feature</th>
                    @for (p of plans(); track p.plan) {
                      <th scope="col" [class.focus]="focus() === p.plan">
                        <span class="name">{{ planName(p.plan) }}</span>
                        <span class="cap">{{ n(p.activeTeachers) }} active of {{ n(p.teachers) }}</span>
                      </th>
                    }
                  </tr>
                </thead>
                <tbody>
                  @for (key of featureKeys(); track key) {
                    <tr [class.focus]="focus() === key">
                      <th scope="row" class="feature">{{ featureName(key) }}</th>
                      @for (p of plans(); track p.plan) {
                        @if (cell(p, key); as c) {
                          @if (c.entitledTeachers > 0) {
                            <td class="cell">
                              <span class="val tnum">{{ pc(c.share) }}</span>
                              <span class="track" aria-hidden="true">
                                <span class="fill" [style.width.%]="(c.share ?? 0) * 100"></span>
                              </span>
                              <span class="cap tnum">{{ n(c.usingTeachers) }} of {{ n(c.entitledTeachers) }}</span>
                            </td>
                          } @else {
                            <td class="cell"><span class="muted">Not in plan</span></td>
                          }
                        } @else {
                          <td class="cell"><span class="muted">—</span></td>
                        }
                      }
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }

          <h2 class="h">Active accounts by role</h2>
          @if (d.byRole.length === 0) {
            <div class="empty">
              <h2>No role activity recorded for this week</h2>
              <p>Active accounts come from the same weekly facts as the table above.</p>
            </div>
          } @else {
            <div class="t-scroll">
              <table class="roles">
                <thead>
                  <tr>
                    <th scope="col">Role</th>
                    <th scope="col" class="num">This week</th>
                    <th scope="col" class="num">Week before</th>
                    <th scope="col" class="num">Change</th>
                  </tr>
                </thead>
                <tbody>
                  @for (r of d.byRole; track r.role) {
                    <tr>
                      <th scope="row">{{ roleText(r.role) }}</th>
                      <td class="num">{{ n(r.accounts) }}</td>
                      <td class="num">{{ n(r.accountsPrev) }}</td>
                      <td class="num">{{ change(r.accounts, r.accountsPrev) }}</td>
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
          <span class="sr" aria-live="polite">Loading adoption</span>
        }
      }
    }
  `,
  styleUrls: ['./pi-shared.css'],
  styles: [
    `
      .viz-root {
        --series-1: #1d4ed8;
      }
      :root[data-theme='dark'] .viz-root {
        --series-1: #4f7df0;
      }
      .range {
        margin: 0 0 var(--s-3);
        font-size: var(--t-xs);
        color: var(--ink-3);
      }
      .h {
        margin: var(--s-5) 0 var(--s-3);
        font-size: var(--t-base);
        font-weight: 650;
        color: var(--ink);
      }
      .h:first-of-type {
        margin-top: 0;
      }
      .dim {
        opacity: 0.6;
      }
      table {
        min-width: 760px;
      }
      table.roles {
        min-width: 420px;
      }
      th.feature,
      tbody th {
        text-align: left;
        font-weight: 550;
        color: var(--ink);
        padding: var(--s-3);
        border-bottom: 1px solid var(--rule);
        white-space: nowrap;
      }
      .cell {
        min-width: 120px;
      }
      .val {
        display: block;
        font-weight: 650;
        color: var(--ink);
      }
      .track {
        display: block;
        height: 8px;
        margin: 4px 0 2px;
        background: var(--quiet-soft);
        border-radius: 0 4px 4px 0;
        overflow: hidden;
      }
      .fill {
        display: block;
        height: 100%;
        background: var(--series-1);
        border-radius: 0 4px 4px 0;
      }
      .focus {
        background: var(--accent-soft);
      }
    `,
  ],
})
export class PiAdoptionComponent {
  private readonly api = inject(ProductInsightsService);

  readonly week = input<string | null>(null);
  /** A plan or feature key a finding pointed at; its column / row is highlighted. */
  readonly focus = input<string | null>(null);

  protected readonly skeleton = [0, 1, 2, 3, 4];
  private readonly tick = signal(0);

  private readonly query = computed(() => ({ week: this.week(), tick: this.tick() }));

  protected readonly state = toSignal(
    trackLoad(toObservable(this.query), (q) => this.api.getAdoption(q.week)),
    { initialValue: LOADING },
  );

  protected readonly plans = computed<AdoptionPlanRow[]>(() => this.state().data?.byPlan ?? []);

  /** Known features in the catalogue order, then anything new the server added. */
  protected readonly featureKeys = computed<string[]>(() => {
    const seen = new Set<string>();
    for (const p of this.plans()) for (const f of p.features) seen.add(f.key);
    const known = Object.keys(ADOPTION_FEATURE_LABELS).filter((k) => seen.has(k));
    const extra = [...seen].filter((k) => !(k in ADOPTION_FEATURE_LABELS));
    return [...known, ...extra];
  });

  retry(): void {
    this.tick.update((t) => t + 1);
  }

  protected cell(p: AdoptionPlanRow, key: string): AdoptionFeature | null {
    return p.features.find((f) => f.key === key) ?? null;
  }
  protected planName(p: string): string {
    return PLAN_LABELS[p] ?? p;
  }
  protected featureName(k: string): string {
    return ADOPTION_FEATURE_LABELS[k] ?? plainWords(k);
  }
  protected roleText(r: string): string {
    return roleLabel(r);
  }
  protected n(v: number): string {
    return int(v);
  }
  protected pc(v: number | null): string {
    return pct(v);
  }
  protected change(now: number, prev: number): string {
    return delta(now, prev).replace(' vs last week', '').replace('Same as last week', 'No change');
  }
  protected weekText(w: string): string {
    return weekLabel(w);
  }
}
