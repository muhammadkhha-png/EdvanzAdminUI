import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { TrialContact } from '../../core/models/trial.model';
import { readErrorMessage } from '../../core/services/product-insights.service';
import { TrialService } from '../../core/services/trial.service';
import { formatDateTime, timeAgo } from '../../shared/utils/time-format';

const MAX_NOTE = 500;

/**
 * The follow-up of one trial, edited in place: "Contacted" saves at once, the note saves with its button.
 * A failed save keeps what was typed and says so here, next to it.
 */
@Component({
  selector: 'app-trial-follow-up',
  standalone: true,
  template: `
    <label class="check">
      <input type="checkbox" [checked]="contact().contacted" [disabled]="saving()"
             (change)="saveContacted($any($event.target))" />
      <span>Contacted</span>
      @if (contact().contactedAt; as at) { <span class="sub" [title]="full(at)">{{ ago(at) }}</span> }
    </label>
    <textarea class="form-control" rows="2" dir="auto" [attr.maxlength]="max" [disabled]="saving()"
              [attr.aria-label]="'Note about ' + name()" placeholder="Note: what they said, when to call again"
              [value]="draft()" (input)="draft.set($any($event.target).value)"></textarea>
    @if (dirty()) {
      <div class="row-actions">
        <button type="button" class="btn btn-primary btn-sm" [disabled]="saving()" (click)="save({ note: draft().trim() })">
          {{ saving() ? 'Saving…' : 'Save note' }}
        </button>
        <button type="button" class="btn btn-link btn-sm" [disabled]="saving()" (click)="draft.set(contact().note ?? '')">Undo</button>
        <span class="sub tnum">{{ draft().length }}/{{ max }}</span>
      </div>
    }
    <div aria-live="polite">
      @if (error(); as e) {
        <p class="err">{{ e }}</p>
      } @else if (contact().updatedAt) {
        <p class="sub" [title]="full(contact().updatedAt)">Saved by {{ contact().updatedBy || 'a deleted account' }} {{ ago(contact().updatedAt) }}</p>
      }
    </div>
  `,
  styles: [`
    :host { display: block; min-width: 230px; }
    .check { display: flex; align-items: center; gap: var(--s-2); min-height: 36px; font-size: var(--t-sm); cursor: pointer; }
    .check input { width: 18px; height: 18px; }
    textarea { font-size: var(--t-sm); resize: vertical; }
    .row-actions { display: flex; align-items: center; gap: var(--s-2); margin-top: var(--s-1); }
    .sub { margin: 0; font-size: var(--t-xs); color: var(--ink-3); }
    .err { margin: var(--s-1) 0 0; font-size: var(--t-xs); color: var(--gone); }
    @media (max-width: 767.98px) { textarea { font-size: 16px; } }
  `],
})
export class TrialFollowUpComponent {
  private readonly service = inject(TrialService);

  readonly teacherId = input.required<number>();
  readonly name = input.required<string>();
  readonly contact = input.required<TrialContact>();
  readonly saved = output<TrialContact>();

  protected readonly max = MAX_NOTE;
  protected readonly draft = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly dirty = computed(() => this.draft().trim() !== (this.contact().note ?? ''));
  protected readonly ago = timeAgo;
  protected readonly full = formatDateTime;
  private lastNote: string | null = null;

  constructor() {
    // Takes the server's note, but never over words still being typed (ticking "Contacted" also answers a contact).
    effect(() => {
      const note = this.contact().note ?? '';
      untracked(() => {
        if (this.lastNote === null || this.draft().trim() === this.lastNote) this.draft.set(note);
        this.lastNote = note;
      });
    }, { allowSignalWrites: true });
  }

  protected saveContacted(box: HTMLInputElement): void {
    this.save({ contacted: box.checked }, () => (box.checked = this.contact().contacted));
  }

  protected save(change: { contacted?: boolean; note?: string }, onFail?: () => void): void {
    this.saving.set(true);
    this.error.set(null);
    this.service.saveContact(this.teacherId(), change).subscribe({
      next: (c) => {
        this.saving.set(false);
        if (change.note !== undefined) this.draft.set(c.note ?? '');
        this.saved.emit(c);
      },
      error: (e: unknown) => {
        this.saving.set(false);
        this.error.set(readErrorMessage(e) ?? 'Not saved. Check your connection and try again.');
        onFail?.();
      },
    });
  }
}
