import { Component, computed, input } from '@angular/core';

/**
 * "Showing 20 of 134" under a list's controls, or "Searching…" while a query runs. Its height is
 * always reserved so the list never jumps. The total is the SERVER's count for the current query.
 */
@Component({
  selector: 'app-list-summary',
  standalone: true,
  template: `
    <div class="summary" aria-live="polite">
      @if (loading()) {
        <span class="spinner-sm" aria-hidden="true"></span>
        <span>{{ filtered() ? 'Searching…' : 'Loading…' }}</span>
      } @else {
        <span>{{ text() }}</span>
      }
    </div>
  `,
  styles: [`
    .summary { display: flex; align-items: center; gap: var(--s-2); min-height: 24px;
      font-size: var(--t-xs); color: var(--ink-3); }
  `],
})
export class ListSummaryComponent {
  readonly shown = input.required<number>();
  readonly total = input.required<number>();
  readonly loading = input(false);
  readonly filtered = input(false);
  /** Plural noun, e.g. "parent accounts". */
  readonly noun = input('rows');
  /** Singular noun for a total of exactly 1, e.g. "parent account". Defaults to the plural minus a final "s". */
  readonly nounOne = input<string | null>(null);

  protected readonly text = computed(() => {
    const shown = this.shown();
    const total = this.total();
    if (total === 0) return this.filtered() ? `No ${this.noun()} match` : `No ${this.noun()} yet`;
    const one = this.nounOne() ?? this.noun().replace(/s$/, '');
    if (shown >= total) return `${total} ${total === 1 ? one : this.noun()}`;
    return `Showing ${shown} of ${total} ${this.noun()}`;
  });
}
