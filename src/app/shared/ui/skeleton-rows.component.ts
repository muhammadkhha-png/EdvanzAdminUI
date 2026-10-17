import { Component, input } from '@angular/core';

/** First-load placeholder rows (the console's skeleton). Never used for a refresh — rows stay on screen. */
@Component({
  selector: 'app-skeleton-rows',
  standalone: true,
  template: `
    <div class="sk-list" aria-busy="true" aria-label="Loading">
      @for (r of rowsArray(); track $index) {
        <div class="sk-row">
          <span class="sk w40"></span><span class="sk w20"></span><span class="sk w25"></span>
        </div>
      }
    </div>
  `,
  styles: [`
    .sk-row { display: flex; gap: var(--s-4); padding: var(--s-3) 0; border-bottom: 1px solid var(--rule); }
    .sk { height: 12px; border-radius: var(--r-sm); background: var(--quiet-soft); animation: sk 1.2s ease-in-out infinite; }
    .w40 { width: 40%; } .w20 { width: 20%; } .w25 { width: 25%; }
    @keyframes sk { 50% { opacity: .55; } }
    @media (prefers-reduced-motion: reduce) { .sk { animation: none; } }
  `],
})
export class SkeletonRowsComponent {
  readonly rows = input(6);
  protected rowsArray(): number[] { return Array.from({ length: this.rows() }, (_, i) => i); }
}
