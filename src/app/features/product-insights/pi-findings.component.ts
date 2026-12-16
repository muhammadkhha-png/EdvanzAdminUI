import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  FindingCategory,
  FindingLink,
  FindingsByCategory,
  FindingTrend,
  InsightFinding,
  InsightView,
  ProductInsightsService,
} from '../../core/services/product-insights.service';
import { FilterChipOption, FilterChipsComponent } from '../../shared/ui/filter-chips.component';
import { StatusPillComponent } from '../../shared/ui/status-pill.component';
import {
  CATEGORY_HINTS,
  CATEGORY_LABELS,
  CATEGORY_TONES,
  CategoryFilter,
  CONFIDENCE_LABELS,
  dayLabel,
  int,
  metric,
  ROLE_OPTIONS,
  roleLabel,
  RoleFilter,
  weekLabel,
} from './pi-format';
import { LOADING, trackLoad } from './pi-load';

const VIEW_LABELS: Record<InsightView, string> = {
  screens: 'Screens',
  funnels: 'Funnels',
  adoption: 'Adoption',
  churn: 'Churn risk',
  releases: 'Releases',
};

const TREND_WORDS: Record<FindingTrend, { arrow: string; text: string }> = {
  up: { arrow: '▲', text: 'higher than last week' },
  down: { arrow: '▼', text: 'lower than last week' },
  flat: { arrow: '■', text: 'about the same as last week' },
  new: { arrow: '●', text: 'new this week' },
};

/**
 * FINDINGS — the ranked list the nightly analysis writes for one week.
 *
 * Each card leads with the Arabic sentence (the team's working language, and the
 * wording the rules were written in), the English one under it, then the numbers
 * that produced it: this week, last week, how many teacher accounts it touches,
 * and the sample it rests on. A rule below its minimum sample makes no finding at
 * all, so "low confidence" still means "enough data to say it, not much more".
 */
@Component({
  selector: 'app-pi-findings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FilterChipsComponent, StatusPillComponent],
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
      <app-filter-chips
        [options]="categoryOptions()"
        [value]="category()"
        ariaLabel="What to do"
        (valueChange)="categoryChange.emit($event)"
      />
    </div>
    <p class="legend">
      @for (h of hints; track h.label) {
        <span><strong>{{ h.label }}</strong> {{ h.hint }}</span>
      }
    </p>

    @switch (state().status) {
      @case ('error') {
        <div class="fail" role="alert">
          <h2>Could not load the findings</h2>
          <p>{{ state().message ?? 'The request did not come back. Nothing on this tab is current.' }}</p>
          <button type="button" class="btn" (click)="retry()">Try again</button>
        </div>
      }
      @default {
        @if (state().data; as d) {
          <p class="summary" aria-live="polite" [class.dim]="state().status === 'loading'">
            @if (state().status === 'loading') {
              Updating…
            } @else if (d.runDate) {
              {{ d.items.length }} {{ d.items.length === 1 ? 'finding' : 'findings' }} for
              {{ weekText(d.weekStart) }} · analysed {{ day(d.runDate) }}
            } @else {
              {{ weekText(d.weekStart) }}
            }
          </p>

          @if (!d.runDate) {
            <div class="empty">
              <h2>No analysis has run for this week yet</h2>
              <p>
                Findings are written by the nightly analysis after the week ends. If the nightly
                switch is on, they appear the morning after Friday; "Run analysis now" at the top
                makes one straight away.
              </p>
            </div>
          } @else if (d.items.length === 0) {
            <div class="empty">
              <h2>Nothing crossed a threshold</h2>
              <p>
                No rule found a problem with enough data behind it for
                {{ filterText() }}. That is a result, not a missing answer.
              </p>
            </div>
          } @else {
            <ol class="list" [class.dim]="state().status === 'loading'">
              @for (f of d.items; track f.id) {
                <li class="finding">
                  <div class="meta">
                    <app-status-pill [label]="categoryLabel(f.category)" [tone]="categoryTone(f.category)" />
                    <span class="tag">{{ confidence(f) }}</span>
                    <span class="tag">{{ roleText(f.role) }}</span>
                    <span class="tag score tnum">Score {{ f.score.toFixed(2) }}</span>
                  </div>
                  <p class="t-ar" dir="rtl" lang="ar">{{ f.titleAr }}</p>
                  <p class="t-en">{{ f.titleEn }}</p>

                  <dl class="facts">
                    <div>
                      <dt>This week</dt>
                      <dd class="tnum">{{ value(f.metric, f) }}</dd>
                    </div>
                    <div>
                      <dt>Last week</dt>
                      <dd class="tnum">
                        {{ value(f.metricPrevious, f) }}
                        <span class="trend">
                          <span aria-hidden="true">{{ trend(f).arrow }}</span>
                          {{ trend(f).text }}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt>Accounts affected</dt>
                      <dd class="tnum">{{ n(f.affectedAccounts) }}</dd>
                    </div>
                    <div>
                      <dt>Sample</dt>
                      <dd class="tnum">{{ n(f.sampleSize) }}</dd>
                    </div>
                  </dl>

                  <div class="foot">
                    @if (evidence(f).length) {
                      <details>
                        <summary>Evidence</summary>
                        <dl class="evidence">
                          @for (e of evidence(f); track e.key) {
                            <div>
                              <dt>{{ e.key }}</dt>
                              <dd class="tnum">{{ e.value }}</dd>
                            </div>
                          }
                        </dl>
                      </details>
                    }
                    @if (f.link; as l) {
                      <button type="button" class="link" (click)="openLink.emit(l)">
                        Open in {{ viewLabel(l) }}
                      </button>
                    }
                  </div>
                </li>
              }
            </ol>
          }
        } @else {
          @for (i of skeleton; track i) {
            <div class="sk-row tall"></div>
          }
          <span class="sr" aria-live="polite">Loading findings</span>
        }
      }
    }
  `,
  styleUrls: ['./pi-shared.css'],
  styles: [
    `
      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: var(--s-1) var(--s-4);
        margin: calc(-1 * var(--s-2)) 0 var(--s-4);
        font-size: var(--t-xs);
        color: var(--ink-3);
      }
      .legend strong {
        color: var(--ink-2);
        font-weight: 600;
      }
      .summary {
        margin: 0 0 var(--s-3);
        font-size: var(--t-xs);
        color: var(--ink-3);
      }
      .dim {
        opacity: 0.6;
      }
      .list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: var(--s-3);
      }
      .finding {
        padding: var(--s-4);
        background: var(--surface);
        border: 1px solid var(--rule);
        border-radius: var(--r-md);
      }
      .meta {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: var(--s-2);
        margin-bottom: var(--s-2);
      }
      .tag {
        font-size: var(--t-xs);
        color: var(--ink-3);
      }
      .tag + .tag::before {
        content: '·';
        margin-right: var(--s-2);
        color: var(--ink-4);
      }
      .t-ar {
        margin: 0;
        font-size: var(--t-md);
        font-weight: 600;
        line-height: 1.6;
        color: var(--ink);
        text-align: right;
      }
      .t-en {
        margin: var(--s-1) 0 var(--s-3);
        font-size: var(--t-sm);
        color: var(--ink-2);
      }
      .facts {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 130px), 1fr));
        gap: var(--s-2) var(--s-4);
        margin: 0;
      }
      .facts dt,
      .evidence dt {
        font-size: var(--t-xs);
        color: var(--ink-3);
        font-weight: 500;
      }
      .facts dd {
        margin: 0;
        font-size: var(--t-base);
        font-weight: 650;
        color: var(--ink);
      }
      .trend {
        display: block;
        font-size: var(--t-xs);
        font-weight: 400;
        color: var(--ink-3);
      }
      .foot {
        display: flex;
        flex-wrap: wrap;
        align-items: flex-start;
        justify-content: space-between;
        gap: var(--s-3);
        margin-top: var(--s-3);
      }
      details summary {
        cursor: pointer;
        font-size: var(--t-xs);
        color: var(--ink-2);
        min-height: 24px;
      }
      .evidence {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
        gap: var(--s-1) var(--s-4);
        margin: var(--s-2) 0 0;
      }
      .evidence dd {
        margin: 0;
        font-size: var(--t-sm);
        color: var(--ink);
      }
      .sk-row.tall {
        height: 140px;
      }
    `,
  ],
})
export class PiFindingsComponent {
  private readonly api = inject(ProductInsightsService);

  readonly week = input<string | null>(null);
  readonly role = input<RoleFilter>('');
  readonly category = input<CategoryFilter>('');
  /** Counts per category for ALL roles (overview); shown only while no role is picked. */
  readonly counts = input<FindingsByCategory | null>(null);

  readonly roleChange = output<RoleFilter>();
  readonly categoryChange = output<CategoryFilter>();
  readonly openLink = output<FindingLink>();

  protected readonly roleOptions = ROLE_OPTIONS;
  protected readonly skeleton = [0, 1, 2, 3];
  protected readonly hints = (Object.keys(CATEGORY_LABELS) as FindingCategory[]).map((k) => ({
    label: CATEGORY_LABELS[k],
    hint: '— ' + CATEGORY_HINTS[k].toLowerCase() + '.',
  }));

  private readonly tick = signal(0);

  private readonly query = computed(() => ({
    weekStart: this.week(),
    role: this.role() || null,
    category: this.category() || null,
    tick: this.tick(),
  }));

  protected readonly state = toSignal(
    trackLoad(toObservable(this.query), (q) =>
      this.api.getFindings({ weekStart: q.weekStart, role: q.role, category: q.category }),
    ),
    { initialValue: LOADING },
  );

  protected readonly categoryOptions = computed<FilterChipOption<CategoryFilter>[]>(() => {
    const c = this.role() ? null : this.counts();
    const keys = Object.keys(CATEGORY_LABELS) as FindingCategory[];
    return [
      { value: '', label: 'Everything', count: c ? keys.reduce((s, k) => s + (c[k] ?? 0), 0) : null },
      ...keys.map((k) => ({
        value: k as CategoryFilter,
        label: CATEGORY_LABELS[k],
        count: c ? c[k] ?? 0 : null,
      })),
    ];
  });

  protected readonly filterText = computed(() => {
    const parts: string[] = [];
    parts.push(this.role() ? roleLabel(this.role()).toLowerCase() + 's' : 'any role');
    if (this.category()) parts.push(`"${CATEGORY_LABELS[this.category() as FindingCategory]}"`);
    return parts.join(', ');
  });

  retry(): void {
    this.tick.update((t) => t + 1);
  }

  protected categoryLabel(c: FindingCategory): string {
    return CATEGORY_LABELS[c] ?? c;
  }
  protected categoryTone(c: FindingCategory) {
    return CATEGORY_TONES[c] ?? 'quiet';
  }
  protected confidence(f: InsightFinding): string {
    return CONFIDENCE_LABELS[f.confidence] ?? f.confidence;
  }
  protected roleText(r: string | null): string {
    return r ? roleLabel(r) : 'All roles';
  }
  protected value(v: number | null, f: InsightFinding): string {
    return metric(v, f.unit);
  }
  protected trend(f: InsightFinding) {
    return TREND_WORDS[f.trend] ?? TREND_WORDS.flat;
  }
  protected n(v: number): string {
    return int(v);
  }
  protected weekText(w: string): string {
    return weekLabel(w);
  }
  protected day(d: string): string {
    return dayLabel(d.slice(0, 10));
  }
  protected viewLabel(l: FindingLink): string {
    return VIEW_LABELS[l.view] ?? l.view;
  }

  /** Evidence as readable rows: camelCase keys spelled out, numbers trimmed. */
  protected evidence(f: InsightFinding): { key: string; value: string }[] {
    if (!f.evidence) return [];
    return Object.entries(f.evidence).map(([k, v]) => ({
      key: k.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase()),
      value:
        v == null
          ? '—'
          : typeof v === 'number'
            ? Number.isInteger(v)
              ? int(v)
              : String(Math.round(v * 1000) / 1000)
            : String(v),
    }));
  }
}
