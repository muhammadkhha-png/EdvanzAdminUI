import { Component, input } from '@angular/core';

/** One figure with what it counts. A null value renders "—" (not known), never 0. */
@Component({
  selector: 'app-kpi-tile',
  standalone: true,
  template: `
    <div class="tile">
      <span class="n tnum">{{ value() ?? '—' }}</span>
      <span class="l">{{ label() }}</span>
      @if (caption()) {
        <span class="c" [attr.data-tone]="tone()">{{ caption() }}</span>
      }
    </div>
  `,
  styles: [`
    .tile { display: flex; flex-direction: column; gap: 2px; padding: var(--s-3) var(--s-4);
      border: 1px solid var(--rule); border-radius: var(--r-md); background: var(--surface); min-width: 0; }
    .n { font-size: var(--t-lg); font-weight: 700; color: var(--ink); }
    .l { font-size: var(--t-sm); color: var(--ink-2); }
    .c { font-size: var(--t-xs); color: var(--ink-3); }
    .c[data-tone='risk'] { color: var(--risk); }
  `],
})
export class KpiTileComponent {
  readonly value = input<number | null | undefined>(null);
  readonly label = input.required<string>();
  readonly caption = input<string | null>(null);
  readonly tone = input<'risk' | ''>('');
}
