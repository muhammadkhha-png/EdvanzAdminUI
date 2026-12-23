import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ProductInsightsService, SuggestionOutcome } from '../../core/services/product-insights.service';
import { FilterChipOption, FilterChipsComponent } from '../../shared/ui/filter-chips.component';
import { PillTone, StatusPillComponent } from '../../shared/ui/status-pill.component';
import { ADVISOR_FEATURE_LABELS, plainWords } from '../../shared/utils/feature-labels';
import { int, pct } from './pi-format';
import { LOADING, trackLoad } from './pi-load';

const PLANS: { value: string; label: string }[] = [
  { value: 'all', label: 'All plans' },
  { value: 'full', label: 'Full' },
  { value: 'managerialPlus', label: 'Managerial Plus' },
  { value: 'managerial', label: 'Managerial' },
  { value: 'trial', label: 'Free trial' },
  { value: 'centre', label: 'Centre-managed' },
  { value: 'none', label: 'No plan' },
];

/** Fewer teachers than this say nothing about a suggestion. */
const ENOUGH = 10;

/** What the team can do about a row, most useful first. The words carry it; the tone repeats it. */
interface Verdict { rank: number; label: string; tone: PillTone }
const VERDICTS = {
  refused: { rank: 0, label: 'Many say they don\'t need it: suggest it to fewer', tone: 'gone' },
  notOpened: { rank: 1, label: 'Few open it: change the words or the moment', tone: 'risk' },
  notUsed: { rank: 2, label: 'Opened but not used: look at its screen', tone: 'risk' },
  notKept: { rank: 3, label: 'Few still use it: ask them why, unless it is new', tone: 'risk' },
  works: { rank: 4, label: 'Works', tone: 'live' },
  few: { rank: 5, label: 'Too few teachers to judge', tone: 'quiet' },
} satisfies Record<string, Verdict>;

function verdict(r: SuggestionOutcome): Verdict {
  if (r.suggested < ENOUGH) return VERDICTS.few;
  if (r.dismissed / r.suggested >= 0.3) return VERDICTS.refused;
  if (r.openRate < 0.2) return VERDICTS.notOpened;
  if (r.adopted < r.opened * 0.3) return VERDICTS.notUsed;
  if (r.kept < r.adopted * 0.5) return VERDICTS.notKept;
  return VERDICTS.works;
}

interface StateRow { feature: string; name: string; never: number; triedOnce: number; active: number; stopped: number; openedAndLeft: number; total: number; winBack: number }

/**
 * SUGGESTIONS (2026-12-23): two questions. What happens after we suggest a feature, per plan, and how teachers use each
 * feature now. Every figure counts teachers, once each. Not tied to the week or the dates of the page.
 */
@Component({
  selector: 'app-pi-suggestions',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FilterChipsComponent, StatusPillComponent],
  template: `
    @switch (state().status) {
      @case ('error') {
        <div class="fail" role="alert">
          <h2>Could not load the suggestions</h2>
          <p>{{ state().message ?? 'The request did not come back. Nothing on this tab is current.' }}</p>
          <button type="button" class="btn" (click)="retry()">Try again</button>
        </div>
      }
      @default {
        @if (state().data; as d) {
          @if (!d.fromUseOn) {
            <p class="off" role="status">
              Suggestions from each teacher's real use are switched off (<span class="c">AdvisorFromUse__Enabled</span> and
              <span class="c">FeatureAdvisor__Enabled</span> must both be on). The numbers below come from what was suggested before.
            </p>
          }
          <div class="bar">
            <label class="find">
              <span class="sr">Find a feature</span>
              <input type="search" placeholder="Find a feature, e.g. videos" [value]="search()" (input)="search.set($any($event.target).value)" />
            </label>
            @if (search().trim()) {
              <span class="cap" aria-live="polite">{{ outcomes().length + states().length === 0 ? 'No feature matches' : '' }}</span>
            }
          </div>

          <section aria-labelledby="sg-after">
            <h2 class="q" id="sg-after">What happens after we suggest a feature?</h2>
            <p class="cap lead">
              Teachers, all time. The first rows are the ones to fix. "Still used" means still in use {{ d.successDays }} days after they
              started, so somebody who started less than {{ d.successDays }} days ago is not in it yet.
            </p>
            @if (!anySuggested()) {
              <div class="empty">
                <h2>Nothing has been suggested yet</h2>
                <p>A row appears when a teacher sees a suggestion on Home for the first time.</p>
              </div>
            } @else {
              <app-filter-chips class="plans" [options]="plans()" [value]="plan()" ariaLabel="Plan" (valueChange)="plan.set($event)" />
              @if (outcomes().length === 0) {
                <div class="empty">
                  <h2>No suggestion matches</h2>
                  <p>Nothing here for this feature and plan. Try another name, or all plans.</p>
                  <button type="button" class="btn" (click)="clear()">Clear</button>
                </div>
              } @else {
                <div class="t-scroll" [class.dim]="state().status === 'loading'">
                  <table class="wide">
                    <thead>
                      <tr>
                        <th scope="col">Feature</th>
                        <th scope="col" class="num">Shown to</th>
                        <th scope="col" class="num">Opened it</th>
                        <th scope="col" class="num">Started using it</th>
                        <th scope="col" class="num">Still used</th>
                        <th scope="col" class="num">Said no</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (r of outcomes(); track r.feature) {
                        <tr>
                          <th scope="row">
                            <span class="name">{{ name(r.feature) }}</span>
                            <app-status-pill [label]="judge(r).label" [tone]="judge(r).tone" />
                            @if (byPlan(r.feature).length > 1 && plan() === 'all') {
                              <button type="button" class="link" [attr.aria-expanded]="open() === r.feature" (click)="toggle(r.feature)">
                                {{ open() === r.feature ? 'Hide plans' : 'Compare plans' }}
                              </button>
                            }
                          </th>
                          <td class="num" data-l="Shown to">{{ n(r.suggested) }}</td>
                          <td class="num" data-l="Opened it">{{ n(r.opened) }}<span class="cap">{{ share(r.opened, r) }}</span></td>
                          <td class="num" data-l="Started using it">{{ n(r.adopted) }}<span class="cap">{{ share(r.adopted, r) }}</span></td>
                          <td class="num strong" data-l="Still used">{{ n(r.kept) }}<span class="cap">{{ share(r.kept, r) }}</span></td>
                          <td class="num" data-l="Said no">{{ n(r.dismissed) }}<span class="cap">{{ share(r.dismissed, r) }}</span></td>
                        </tr>
                        @if (open() === r.feature && plan() === 'all') {
                          @for (p of byPlan(r.feature); track p.plan) {
                            <tr class="sub">
                              <th scope="row">{{ planName(p.plan) }}</th>
                              <td class="num" data-l="Shown to">{{ n(p.suggested) }}</td>
                              <td class="num" data-l="Opened it">{{ n(p.opened) }}<span class="cap">{{ share(p.opened, p) }}</span></td>
                              <td class="num" data-l="Started using it">{{ n(p.adopted) }}<span class="cap">{{ share(p.adopted, p) }}</span></td>
                              <td class="num strong" data-l="Still used">{{ n(p.kept) }}<span class="cap">{{ share(p.kept, p) }}</span></td>
                              <td class="num" data-l="Said no">{{ n(p.dismissed) }}<span class="cap">{{ share(p.dismissed, p) }}</span></td>
                            </tr>
                          }
                        }
                      }
                    </tbody>
                  </table>
                </div>
              }
            }
          </section>

          <section aria-labelledby="sg-now">
            <h2 class="q" id="sg-now">Who used a feature and could come back to it?</h2>
            <p class="cap lead">
              How teachers use each feature now, as last night's job saw it, for all plans together. The first rows have the most teachers to
              win back: they stopped, tried it on one day only, or opened it and left.
            </p>
            @if (!anyStates()) {
              <div class="empty">
                <h2>No recent night to show</h2>
                <p>The night job writes these numbers while suggestions from real use are on. It has written nothing in the last days.</p>
              </div>
            } @else if (states().length === 0) {
              <div class="empty">
                <h2>No feature matches</h2>
                <p>Try another part of the name.</p>
                <button type="button" class="btn" (click)="clear()">Clear</button>
              </div>
            } @else {
              <div class="t-scroll" [class.dim]="state().status === 'loading'">
                <table class="wide">
                  <thead>
                    <tr>
                      <th scope="col">Feature</th>
                      <th scope="col" class="num">To win back</th>
                      <th scope="col" class="num">Stopped</th>
                      <th scope="col" class="num">Tried once</th>
                      <th scope="col" class="num">Opened and left</th>
                      <th scope="col" class="num">Using it</th>
                      <th scope="col" class="num">Never tried</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (s of states(); track s.feature) {
                      <tr>
                        <th scope="row">
                          <span class="name">{{ s.name }}</span>
                          <span class="track" aria-hidden="true"><span class="fill" [style.width.%]="(s.winBack / s.total) * 100"></span></span>
                        </th>
                        <td class="num strong" data-l="To win back">{{ n(s.winBack) }}<span class="cap">{{ part(s.winBack, s.total) }}</span></td>
                        <td class="num" data-l="Stopped">{{ n(s.stopped) }}</td>
                        <td class="num" data-l="Tried once">{{ n(s.triedOnce) }}</td>
                        <td class="num" data-l="Opened and left">{{ n(s.openedAndLeft) }}</td>
                        <td class="num" data-l="Using it">{{ n(s.active) }}</td>
                        <td class="num" data-l="Never tried">{{ n(s.never) }}</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
            }
          </section>
        } @else {
          @for (i of [0, 1, 2, 3, 4]; track i) { <div class="sk-row"></div> }
          <span class="sr" aria-live="polite">Loading the suggestions</span>
        }
      }
    }
  `,
  styleUrls: ['./pi-shared.css'],
  styles: [`
    section { margin-bottom: var(--s-6); }
    .q { margin: 0 0 var(--s-1); font-size: var(--t-md); font-weight: 650; }
    .lead { max-width: 90ch; margin: 0 0 var(--s-3); }
    .cap { font-size: 12px; }
    .find { flex: 0 1 360px; }
    .find input { width: 100%; }
    .plans { display: block; margin-bottom: var(--s-3); }
    .off { padding: var(--s-3) var(--s-4); border-radius: var(--r-md); background: var(--quiet-soft); font-size: var(--t-sm); color: var(--ink-2); }
    .c { font-family: var(--font-mono); font-size: .92em; }
    .dim { opacity: .6; }
    table.wide { min-width: 760px; }
    tbody th { padding: var(--s-3); border-bottom: 1px solid var(--rule); text-align: left; font-weight: 400; vertical-align: top; }
    tbody th .name { margin-bottom: 4px; }
    tbody th .link { margin-left: var(--s-2); min-height: 24px; }
    .strong { font-weight: 650; color: var(--ink); }
    .strong .cap { font-weight: 400; }
    .sub th, .sub td { background: var(--surface-2); }
    .sub th { padding-left: var(--s-5); color: var(--ink-2); }
    .track { display: block; max-width: 280px; height: 6px; margin-top: 6px; border-radius: 3px; background: var(--quiet-soft); }
    .fill { display: block; height: 100%; border-radius: 3px; background: var(--accent); }
    /* Phones: one block per feature, each number with its name, so nothing is read by scrolling sideways. */
    @media (max-width: 767.98px) {
      .find { flex: 1 1 100%; }
      table.wide { min-width: 0; }
      table.wide, .wide tbody, .wide tr, .wide th, .wide td { display: block; width: 100%; }
      .wide thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
      .wide tr { padding: var(--s-3); border-bottom: 1px solid var(--rule-strong); }
      .wide tr.sub { background: var(--surface-2); padding-left: var(--s-5); }
      .wide th, .wide td { padding: 0; border: 0; }
      .wide th { margin-bottom: var(--s-2); }
      .wide .sub th { padding: 0; font-weight: 600; }
      .wide th app-status-pill { display: block; }
      .wide th .link { margin: 0; min-height: 40px; }
      .wide td.num { display: flex; align-items: baseline; gap: var(--s-2); min-height: 24px; text-align: left; }
      .wide td::before { content: attr(data-l); flex: 1 1 auto; font-weight: 400; color: var(--ink-3); }
      .wide td .cap { order: 1; min-width: 52px; text-align: right; }
    }
  `],
})
export class PiSuggestionsComponent {
  private readonly api = inject(ProductInsightsService);

  private readonly tick = signal(0);
  protected readonly state = toSignal(trackLoad(toObservable(this.tick), () => this.api.getSuggestions()), { initialValue: LOADING });

  protected readonly search = signal('');
  protected readonly plan = signal('all');
  protected readonly open = signal<string | null>(null);
  protected readonly n = int;
  protected readonly judge = verdict;

  private readonly rows = computed<SuggestionOutcome[]>(() => this.state().data?.rows ?? []);
  protected readonly anySuggested = computed(() => this.rows().some((r) => r.suggested > 0));

  /** Only the plans that have a suggestion. */
  protected readonly plans = computed<FilterChipOption[]>(() => {
    const seen = new Set(this.rows().filter((r) => r.suggested > 0).map((r) => r.plan));
    const extra = [...seen].filter((p) => !PLANS.some((x) => x.value === p)).map((p) => ({ value: p, label: plainWords(p) }));
    return [...PLANS.filter((p) => p.value === 'all' || seen.has(p.value)), ...extra];
  });

  protected readonly outcomes = computed(() =>
    this.rows()
      .filter((r) => r.plan === this.plan() && r.suggested > 0 && this.matches(r.feature))
      .sort((a, b) => verdict(a).rank - verdict(b).rank || b.suggested - a.suggested || this.name(a.feature).localeCompare(this.name(b.feature))),
  );

  private readonly allStates = computed<StateRow[]>(() =>
    this.rows().flatMap((r) => {
      const s = r.plan === 'all' ? r.states : null;
      if (!s) return [];
      const v = (k: string) => s[k] ?? 0;
      const total = Object.values(s).reduce((a, b) => a + b, 0);
      if (total === 0) return [];
      const row = { never: v('never'), triedOnce: v('triedOnce'), active: v('active'), stopped: v('stopped'), openedAndLeft: v('openedAndLeft') };
      return [{ feature: r.feature, name: this.name(r.feature), ...row, total, winBack: row.stopped + row.triedOnce + row.openedAndLeft }];
    }),
  );
  protected readonly anyStates = computed(() => this.allStates().length > 0);
  protected readonly states = computed(() =>
    this.allStates().filter((s) => this.matches(s.feature)).sort((a, b) => b.winBack - a.winBack || b.never - a.never || a.name.localeCompare(b.name)),
  );

  protected retry(): void { this.tick.update((t) => t + 1); }
  protected clear(): void { this.search.set(''); this.plan.set('all'); }
  protected toggle(feature: string): void { this.open.update((o) => (o === feature ? null : feature)); }

  protected byPlan(feature: string): SuggestionOutcome[] {
    const order = (p: string) => { const i = PLANS.findIndex((x) => x.value === p); return i < 0 ? PLANS.length : i; };
    return this.rows().filter((r) => r.feature === feature && r.plan !== 'all').sort((a, b) => order(a.plan) - order(b.plan));
  }
  protected planName(plan: string): string { return PLANS.find((p) => p.value === plan)?.label ?? plainWords(plan); }
  protected name(feature: string): string { return ADVISOR_FEATURE_LABELS[feature] ?? plainWords(feature); }
  protected share(v: number, r: SuggestionOutcome): string { return this.part(v, r.suggested); }
  protected part(v: number, of: number): string { return of > 0 ? pct(v / of).replace('.0%', '%') : '—'; }

  private matches(feature: string): boolean {
    const q = this.search().trim().toLowerCase();
    return !q || this.name(feature).toLowerCase().includes(q);
  }
}
