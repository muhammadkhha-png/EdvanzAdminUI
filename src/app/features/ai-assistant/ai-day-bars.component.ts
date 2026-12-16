import { Component, computed, input, signal } from '@angular/core';
import { AiUsageDay } from '../../core/models/ai-assistant.model';
import { AiUiLang } from './ai-ui-lang';
import { aiT } from './ai-assistant.messages';
import { formatCount, formatDayLang, formatUsd } from './ai-format';

export type DayMetric = 'questions' | 'cost';

/**
 * One measure per day as columns (single series: no legend, the section title names it).
 * Linear scale from a zero baseline, one hue, 2px gaps, 4px rounded data ends; a day with nothing
 * keeps its slot as a hairline (absence is data). The readout above the plot is the hover layer:
 * pointer, focus and the arrow keys move it, and it is a polite live region, so the numbers are
 * read out as well as drawn. The table view next to it carries every figure as text.
 * Time runs in the reading direction (oldest at the start edge: left in English, right in Arabic).
 */
@Component({
  selector: 'app-ai-day-bars',
  standalone: true,
  template: `
    <div class="readout" aria-live="polite">
      @if (readout(); as r) {
        <span class="r-tag">{{ r.tag }}</span>
        <span class="r-text"><bdi>{{ r.text }}</bdi></span>
      }
    </div>
    <div
      class="plot"
      tabindex="0"
      role="group"
      [attr.aria-label]="ariaLabel()"
      (keydown)="onKey($event)"
      (mouseleave)="selected.set(null)"
      (blur)="selected.set(null)"
    >
      <div class="max-line" aria-hidden="true"><span class="max-label"><bdi>{{ maxLabel() }}</bdi></span></div>
      <div class="cols" [style.--gap.px]="gap()">
        @for (b of bars(); track b.day; let i = $index) {
          <div class="col" [class.sel]="i === activeIndex()" (mouseenter)="selected.set(i)" aria-hidden="true">
            <span class="bar" [class.zero]="b.value === 0" [style.height.%]="b.height"></span>
          </div>
        }
      </div>
    </div>
    <div class="x-axis" aria-hidden="true">
      <span>{{ firstLabel() }}</span>
      <span>{{ lastLabel() }}</span>
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .readout { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--s-1) var(--s-2); min-height: 24px;
      margin-bottom: var(--s-2); font-size: var(--t-sm); color: var(--ink-2); }
    .r-tag { font-size: max(12px, var(--t-xs)); font-weight: 600; color: var(--ink-3); }
    .r-text { color: var(--ink); font-variant-numeric: tabular-nums; }
    .plot { position: relative; height: 160px; padding-top: 18px; border-bottom: 1px solid var(--rule-strong);
      outline: none; border-radius: var(--r-sm); }
    .plot:focus-visible { box-shadow: 0 0 0 2px var(--accent); }
    .max-line { position: absolute; inset-inline: 0; top: 18px; border-top: 1px dashed var(--rule); }
    .max-label { position: absolute; inset-inline-start: 0; top: -18px; font-size: max(12px, var(--t-xs)); color: var(--ink-3);
      font-variant-numeric: tabular-nums; }
    .cols { position: relative; display: flex; align-items: flex-end; gap: var(--gap, 2px); height: 100%; }
    .col { flex: 1 1 0; min-width: 1px; height: 100%; display: flex; align-items: flex-end; cursor: crosshair; }
    .bar { display: block; width: 100%; min-height: 2px; background: var(--accent); border-radius: 4px 4px 0 0; }
    .bar.zero { background: var(--rule-strong); border-radius: 0; height: 2px !important; }
    .col.sel .bar { background: var(--accent-ink); }
    .col.sel .bar.zero { background: var(--ink-3); }
    .x-axis { display: flex; justify-content: space-between; gap: var(--s-2); margin-top: var(--s-1);
      font-size: max(12px, var(--t-xs)); color: var(--ink-3); }
  `],
})
export class AiDayBarsComponent {
  readonly days = input.required<AiUsageDay[]>();
  readonly metric = input<DayMetric>('questions');
  readonly lang = input<AiUiLang>('ar');

  /** The day under the pointer / keyboard; null = the busiest day. */
  protected readonly selected = signal<number | null>(null);

  private readonly values = computed(() =>
    this.days().map((d) => (this.metric() === 'cost' ? d.costUsd : d.messages) ?? 0),
  );

  private readonly peakIndex = computed(() => {
    const v = this.values();
    let best = 0;
    for (let i = 1; i < v.length; i++) if (v[i] > v[best]) best = i;
    return best;
  });

  protected readonly activeIndex = computed(() => this.selected() ?? this.peakIndex());

  protected readonly bars = computed(() => {
    const v = this.values();
    const max = Math.max(...v, 0);
    return this.days().map((d, i) => ({
      day: d.day,
      value: v[i],
      height: max > 0 ? (v[i] / max) * 100 : 0,
    }));
  });

  /** Tighter gaps when many days share the width. */
  protected readonly gap = computed(() => (this.days().length > 45 ? 1 : 2));

  protected readonly maxLabel = computed(() => {
    const v = this.values();
    const max = Math.max(...v, 0);
    return this.metric() === 'cost' ? formatUsd(max) : formatCount(max);
  });

  protected readonly firstLabel = computed(() => formatDayLang(this.days()[0]?.day, this.lang()));
  protected readonly lastLabel = computed(() => formatDayLang(this.days()[this.days().length - 1]?.day, this.lang()));

  protected readonly readout = computed(() => {
    const days = this.days();
    if (days.length === 0) return null;
    const i = this.activeIndex();
    const d = days[i];
    if (!d) return null;
    const lang = this.lang();
    if (this.selected() == null && Math.max(...this.values(), 0) === 0) {
      return { tag: '', text: aiT(lang, 'chartNoActivity') };
    }
    return {
      tag: this.selected() == null ? aiT(lang, 'chartPeak') : '',
      text: aiT(lang, 'chartRead', {
        day: formatDayLang(d.day, lang, true),
        questions: formatCount(d.messages),
        reports: formatCount(d.reports),
        cost: formatUsd(d.costUsd),
      }),
    };
  });

  protected readonly ariaLabel = computed(() => {
    const days = this.days();
    const lang = this.lang();
    if (days.length === 0) return '';
    const peak = days[this.peakIndex()];
    const value = this.metric() === 'cost' ? formatUsd(peak.costUsd) : formatCount(peak.messages);
    return aiT(lang, 'chartAria', {
      metric: aiT(lang, this.metric() === 'cost' ? 'metricCost' : 'metricQuestions'),
      from: formatDayLang(days[0].day, lang, true),
      to: formatDayLang(days[days.length - 1].day, lang, true),
      day: formatDayLang(peak.day, lang, true),
      value,
    });
  });

  protected onKey(e: KeyboardEvent): void {
    const n = this.days().length;
    if (n === 0) return;
    const rtl = this.lang() === 'ar';
    const current = this.activeIndex();
    let next: number | null = null;
    if (e.key === 'ArrowRight') next = current + (rtl ? -1 : 1);
    else if (e.key === 'ArrowLeft') next = current + (rtl ? 1 : -1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = n - 1;
    if (next === null) return;
    e.preventDefault();
    this.selected.set(Math.max(0, Math.min(n - 1, next)));
  }
}
