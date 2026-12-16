import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { InsightFunnelRow } from '../../core/services/product-insights.service';
import { DURATION_LABELS, int, pct, roleLabel } from './pi-format';

interface StageRow {
  key: string;
  label: string;
  labelAr: string | null;
  /** Reached this stage (for the finish row: online + offline). */
  reached: number;
  /** Finish row only: the queued-offline part of `reached`. */
  offline: number;
  /** Share of started, 0..1 (null when nothing started). */
  share: number | null;
  /** Lost since the previous stage. */
  lost: number;
  lostShare: number | null;
  isFinish: boolean;
  isBiggestDrop: boolean;
}

/**
 * ONE TASK'S FUNNEL — start → its named steps → finished.
 *
 * FORM: horizontal bars on one shared scale (100% = started), because the job is
 * magnitude along a sequence and the eye reads lengths on a common baseline best.
 * The finish bar is split into finished online and finished offline (queued): the
 * only place two series meet, so it is the only place the legend's second colour
 * appears. Abandoned and "app closed mid-task" are counts with no bar — they are
 * outcomes, not stages, and drawing them as stages would invent an order.
 *
 * COLOUR: a two-slot categorical pair, validated with the dataviz validator —
 * light #1d4ed8 / #0d9488 on #ffffff (CVD ΔE 22.2, normal 25.0, all checks pass);
 * dark steps #4f7df0 / #0d9e8c on #151a23 (CVD ΔE 18.6, normal 20.2, all pass).
 * Values and labels stay in the text inks; the swatch carries identity. The
 * biggest drop is called out in WORDS on its row, not by a colour.
 */
@Component({
  selector: 'app-pi-funnel-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="card viz-root" [class.focus]="focused()">
      <header class="top">
        <div class="titles">
          <h3>{{ row().nameEn || row().funnel }}</h3>
          @if (row().nameAr) {
            <p class="ar" dir="rtl" lang="ar">{{ row().nameAr }}</p>
          }
          <p class="cap">{{ role() }} · {{ n(row().accounts) }} {{ row().accounts === 1 ? 'account' : 'accounts' }}</p>
        </div>
        <div class="hero">
          <span class="big tnum">{{ p(row().completionRate) }}</span>
          <span class="cap">finished of {{ n(row().started) }} started</span>
        </div>
      </header>

      <div class="legend" aria-hidden="true">
        <span class="key"><span class="sw s1"></span>Reached · finished online</span>
        <span class="key"><span class="sw s2"></span>Finished offline (queued to send)</span>
      </div>

      @if (row().started === 0) {
        <p class="none">Nobody started this task in these dates.</p>
      } @else {
        <ol class="stages" role="list" [attr.aria-label]="ariaSummary()">
          @for (s of stages(); track s.key; let i = $index) {
            <li
              class="stage"
              tabindex="0"
              [attr.aria-label]="describe(s)"
              (mouseenter)="hover.set(i)"
              (mouseleave)="hover.set(null)"
              (focus)="hover.set(i)"
              (blur)="hover.set(null)"
            >
              <span class="label">
                {{ s.label }}
                @if (s.labelAr) {
                  <span class="ar-inline" dir="rtl" lang="ar">{{ s.labelAr }}</span>
                }
              </span>
              <span class="track">
                @if (s.isFinish) {
                  <span class="fill s1 seg" [class.solo]="!s.offline" [style.width.%]="pctOf(s.reached - s.offline)"></span>
                  @if (s.offline) {
                    <span class="fill s2 seg end" [style.width.%]="pctOf(s.offline)"></span>
                  }
                } @else {
                  <span class="fill s1 solo" [style.width.%]="pctOf(s.reached)"></span>
                }
              </span>
              <span class="value tnum">{{ n(s.reached) }} · {{ p(s.share) }}</span>
              @if (s.isBiggestDrop && s.lost > 0) {
                <span class="drop">
                  <span aria-hidden="true">▼</span> Biggest drop: −{{ n(s.lost) }} ({{ p(s.lostShare) }} of the step before)
                </span>
              }
              @if (hover() === i) {
                <span class="tip" role="tooltip">
                  <strong>{{ s.label }}</strong>
                  <span>{{ n(s.reached) }} reached — {{ p(s.share) }} of started</span>
                  @if (s.isFinish) {
                    <span>{{ n(s.reached - s.offline) }} online · {{ n(s.offline) }} offline (queued)</span>
                  }
                  @if (i > 0) {
                    <span>{{ n(s.lost) }} lost since the step before ({{ p(s.lostShare) }})</span>
                  }
                </span>
              }
            </li>
          }
        </ol>

        <p class="outcomes">
          <span><strong class="tnum">{{ n(row().abandoned) }}</strong> left without finishing</span>
          <span><strong class="tnum">{{ n(row().killed) }}</strong> app closed mid-task</span>
          <span>Offline share of finished: <strong class="tnum">{{ p(row().offlineShare) }}</strong></span>
          <span>Median time: <strong>{{ duration(row().medianDuration) }}</strong></span>
          <span>p75 time: <strong>{{ duration(row().p75Duration) }}</strong></span>
        </p>

        <details>
          <summary>Numbers</summary>
          <div class="t-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Stage</th>
                  <th scope="col" class="num">Reached</th>
                  <th scope="col" class="num">Of started</th>
                  <th scope="col" class="num">Lost from the stage before</th>
                </tr>
              </thead>
              <tbody>
                @for (s of stages(); track s.key; let i = $index) {
                  <tr>
                    <th scope="row">{{ s.label }}</th>
                    <td class="num">
                      {{ n(s.reached) }}
                      @if (s.isFinish && s.offline) {
                        <span class="cap">{{ n(s.offline) }} offline</span>
                      }
                    </td>
                    <td class="num">{{ p(s.share) }}</td>
                    <td class="num">{{ i === 0 ? '—' : n(s.lost) + ' (' + p(s.lostShare) + ')' }}</td>
                  </tr>
                }
                <tr>
                  <th scope="row">Left without finishing</th>
                  <td class="num">{{ n(row().abandoned) }}</td>
                  <td class="num">{{ p(shareOf(row().abandoned)) }}</td>
                  <td class="num">—</td>
                </tr>
                <tr>
                  <th scope="row">App closed mid-task</th>
                  <td class="num">{{ n(row().killed) }}</td>
                  <td class="num">{{ p(shareOf(row().killed)) }}</td>
                  <td class="num">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        </details>
      }
    </article>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      /* Chart colour roles live in ONE place. The console has no dark theme today;
         the dark steps (validated on #151a23) sit under the data-theme scope so a
         future theme toggle picks them up without touching the chart. */
      .viz-root {
        --series-1: #1d4ed8;
        --series-2: #0d9488;
        --track: var(--quiet-soft);
      }
      :root[data-theme='dark'] .viz-root {
        --series-1: #4f7df0;
        --series-2: #0d9e8c;
      }

      .card {
        position: relative;
        padding: var(--s-4);
        background: var(--surface);
        border: 1px solid var(--rule);
        border-radius: var(--r-md);
      }
      .card.focus {
        border-color: var(--accent);
        box-shadow: 0 0 0 1px var(--accent);
      }
      .top {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: var(--s-3);
        margin-bottom: var(--s-3);
      }
      h3 {
        margin: 0;
        font-size: var(--t-md);
        font-weight: 650;
        color: var(--ink);
      }
      .ar {
        margin: 2px 0 0;
        font-size: var(--t-sm);
        color: var(--ink-2);
        text-align: left;
      }
      .cap {
        display: block;
        margin: 2px 0 0;
        font-size: var(--t-xs);
        color: var(--ink-3);
      }
      .hero {
        text-align: right;
      }
      .big {
        display: block;
        font-size: var(--t-lg);
        font-weight: 700;
        color: var(--ink);
        line-height: 1.1;
      }

      .legend {
        display: flex;
        flex-wrap: wrap;
        gap: var(--s-1) var(--s-4);
        margin-bottom: var(--s-3);
        font-size: var(--t-xs);
        color: var(--ink-2);
      }
      .key {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .sw {
        width: 12px;
        height: 12px;
        border-radius: 3px;
      }
      .s1 {
        background: var(--series-1);
      }
      .s2 {
        background: var(--series-2);
      }

      .none {
        margin: 0;
        font-size: var(--t-sm);
        color: var(--ink-3);
      }

      .stages {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: var(--s-2);
      }
      .stage {
        position: relative;
        display: grid;
        grid-template-columns: minmax(120px, 34%) 1fr auto;
        align-items: center;
        gap: var(--s-2) var(--s-3);
        padding: 4px 6px;
        margin: 0 -6px;
        border-radius: var(--r-sm);
        outline: none;
      }
      /* The hit target is the whole row, wider and taller than the 14px bar. */
      .stage:hover,
      .stage:focus-visible {
        background: var(--surface-2);
      }
      .stage:focus-visible {
        box-shadow: inset 0 0 0 2px var(--accent);
      }
      .label {
        font-size: var(--t-sm);
        color: var(--ink-2);
        min-width: 0;
      }
      .ar-inline {
        display: block;
        font-size: var(--t-xs);
        color: var(--ink-3);
        text-align: left;
      }
      .track {
        display: flex;
        gap: 2px;
        height: 14px;
        background: var(--track);
        border-radius: 0 4px 4px 0;
        overflow: hidden;
      }
      .fill {
        height: 100%;
        min-width: 0;
      }
      /* Data-end rounded, baseline end square; a 2px surface gap between the two
         finish segments comes from the track's flex gap. */
      .fill.solo,
      .fill.end {
        border-radius: 0 4px 4px 0;
      }
      .value {
        font-size: var(--t-sm);
        color: var(--ink);
        white-space: nowrap;
        text-align: right;
      }
      .drop {
        grid-column: 2 / -1;
        font-size: var(--t-xs);
        font-weight: 600;
        color: var(--ink-2);
      }
      .tip {
        position: absolute;
        z-index: 5;
        left: 34%;
        top: calc(100% + 2px);
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: var(--s-2) var(--s-3);
        background: var(--ink);
        color: #fff;
        border-radius: var(--r-sm);
        box-shadow: var(--lift-pop);
        font-size: var(--t-xs);
        white-space: nowrap;
        pointer-events: none;
      }

      .outcomes {
        display: flex;
        flex-wrap: wrap;
        gap: var(--s-1) var(--s-4);
        margin: var(--s-3) 0 var(--s-2);
        font-size: var(--t-xs);
        color: var(--ink-3);
      }
      .outcomes strong {
        color: var(--ink);
        font-weight: 650;
      }

      details summary {
        cursor: pointer;
        font-size: var(--t-xs);
        color: var(--ink-2);
        min-height: 24px;
      }
      .t-wrap {
        overflow-x: auto;
        margin-top: var(--s-2);
      }
      table {
        width: 100%;
        min-width: 420px;
        border-collapse: collapse;
        font-size: var(--t-xs);
      }
      th,
      td {
        padding: 6px var(--s-2);
        border-bottom: 1px solid var(--rule);
        text-align: left;
        font-weight: 400;
        color: var(--ink-2);
      }
      thead th {
        font-weight: 600;
        color: var(--ink-3);
      }
      .num {
        text-align: right;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
      }
      .tnum {
        font-variant-numeric: tabular-nums;
      }

      @media (max-width: 575.98px) {
        .stage {
          grid-template-columns: 1fr auto;
        }
        .label,
        .drop {
          grid-column: 1 / -1;
        }
        .tip {
          left: 0;
          white-space: normal;
          max-width: 100%;
        }
        .hero {
          text-align: left;
        }
      }
    `,
  ],
})
export class PiFunnelChartComponent {
  readonly row = input.required<InsightFunnelRow>();
  /** True when a finding pointed at this task. */
  readonly focused = input(false);

  protected readonly hover = signal<number | null>(null);

  protected readonly stages = computed<StageRow[]>(() => {
    const r = this.row();
    const started = r.started;
    const out: StageRow[] = [];
    out.push(stage('start', 'Started', 'بدأوا', started, 0, started, null));
    // Only the named steps exist for this task; the slots after them are unused.
    const used: number[] = [];
    for (let i = 0; i < 3; i++) {
      if (r.stepNamesEn?.[i] || r.stepNamesAr?.[i]) used.push(i);
    }
    let prev = started;
    for (const i of used) {
      const reached = r.steps?.[i] ?? 0;
      out.push(stage(`s${i}`, r.stepNamesEn?.[i] ?? `Step ${i + 1}`, r.stepNamesAr?.[i] ?? null, reached, 0, started, prev));
      prev = reached;
    }
    const finished = r.done + r.doneOffline;
    const fin = stage('done', 'Finished', 'خلّصوا', finished, r.doneOffline, started, prev);
    fin.isFinish = true;
    out.push(fin);

    // largestDropStep: 0 = start→step 1, 1 = step 1→2, 2 = step 2→3, 3 = last step→done.
    const d = r.largestDropStep;
    if (d != null) {
      const target = d === 3 ? out.length - 1 : out.findIndex((s) => s.key === `s${d}`);
      if (target > 0) out[target].isBiggestDrop = true;
    }
    return out;
  });

  protected readonly ariaSummary = computed(() => {
    const r = this.row();
    return `${r.nameEn || r.funnel}: ${int(r.started)} started, ${int(r.done + r.doneOffline)} finished (${pct(
      r.completionRate,
    )}), ${int(r.abandoned)} left without finishing, ${int(r.killed)} app closed mid-task.`;
  });

  protected role(): string {
    return roleLabel(this.row().role);
  }
  protected n(v: number): string {
    return int(v);
  }
  protected p(v: number | null): string {
    return pct(v);
  }
  protected pctOf(v: number): number {
    const s = this.row().started;
    return s > 0 ? Math.max(0, Math.min(100, (v / s) * 100)) : 0;
  }
  protected shareOf(v: number): number | null {
    const s = this.row().started;
    return s > 0 ? v / s : null;
  }
  protected duration(b: string | null): string {
    return b ? DURATION_LABELS[b as keyof typeof DURATION_LABELS] ?? b : '—';
  }
  protected describe(s: StageRow): string {
    const base = `${s.label}: ${int(s.reached)} reached, ${pct(s.share)} of started`;
    const off = s.isFinish ? `, ${int(s.offline)} of them offline` : '';
    const lost = s.key === 'start' ? '' : `, ${int(s.lost)} lost since the step before`;
    return base + off + lost + (s.isBiggestDrop ? '. Biggest drop.' : '.');
  }
}

function stage(
  key: string,
  label: string,
  labelAr: string | null,
  reached: number,
  offline: number,
  started: number,
  previous: number | null,
): StageRow {
  const lost = previous == null ? 0 : Math.max(0, previous - reached);
  return {
    key,
    label,
    labelAr,
    reached,
    offline,
    share: started > 0 ? reached / started : null,
    lost,
    lostShare: previous ? lost / previous : null,
    isFinish: false,
    isBiggestDrop: false,
  };
}
