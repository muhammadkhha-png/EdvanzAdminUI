import { Component, input, output } from '@angular/core';

/** One chip: a value, its label, and the server's count (null hides the number — never a guessed 0). */
export interface FilterChipOption<T extends string = string> {
  value: T;
  label: string;
  count?: number | null;
}

/**
 * Single-select chips with server counts — the console's ONE chip row (docs/ui-standard.md).
 * Keyboard: Tab to the group, buttons are real buttons; the selected chip says so to screen
 * readers (aria-pressed) and by weight + fill, never by colour alone.
 */
@Component({
  selector: 'app-filter-chips',
  standalone: true,
  template: `
    <div class="chips" role="group" [attr.aria-label]="ariaLabel()">
      @for (o of options(); track o.value) {
        <button
          type="button"
          class="chip"
          [class.on]="o.value === value()"
          [attr.aria-pressed]="o.value === value()"
          (click)="o.value !== value() && valueChange.emit(o.value)"
        >
          <span>{{ o.label }}</span>
          @if (o.count != null) {
            <span class="n tnum">{{ o.count }}</span>
          }
        </button>
      }
    </div>
  `,
  styles: [`
    .chips { display: flex; flex-wrap: wrap; gap: var(--s-2); }
    .chip {
      display: inline-flex; align-items: center; gap: var(--s-2);
      min-height: 36px; padding: 0 var(--s-3);
      border: 1px solid var(--rule-strong); border-radius: 999px;
      background: var(--surface); color: var(--ink-2);
      font: inherit; font-size: var(--t-sm); cursor: pointer;
    }
    .chip:hover { border-color: var(--ink-3); }
    .chip:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .chip.on { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
    .n { font-size: var(--t-xs); color: var(--ink-3); }
    .chip.on .n { color: var(--accent-ink); }
  `],
})
export class FilterChipsComponent<T extends string = string> {
  readonly options = input.required<FilterChipOption<T>[]>();
  readonly value = input.required<T>();
  readonly ariaLabel = input('Filter');
  readonly valueChange = output<T>();
}
