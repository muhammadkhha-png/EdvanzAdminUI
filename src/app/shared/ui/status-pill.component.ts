import { Component, input } from '@angular/core';

export type PillTone = 'live' | 'risk' | 'gone' | 'quiet' | 'accent';

/** A state as WORDS on a tone — the words carry the meaning, the tone only reinforces it. */
@Component({
  selector: 'app-status-pill',
  standalone: true,
  template: `<span class="pill" [attr.data-tone]="tone()">{{ label() }}</span>`,
  styles: [`
    .pill { display: inline-flex; align-items: center; padding: 1px var(--s-2);
      border-radius: 999px; font-size: var(--t-xs); font-weight: 600; white-space: nowrap;
      background: var(--quiet-soft); color: var(--ink-2); }
    .pill[data-tone='live'] { background: var(--live-soft); color: var(--live); }
    .pill[data-tone='risk'] { background: var(--risk-soft); color: var(--risk); }
    .pill[data-tone='gone'] { background: var(--gone-soft); color: var(--gone); }
    .pill[data-tone='accent'] { background: var(--accent-soft); color: var(--accent-ink); }
  `],
})
export class StatusPillComponent {
  readonly label = input.required<string>();
  readonly tone = input<PillTone>('quiet');
}
