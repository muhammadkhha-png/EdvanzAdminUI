import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { TeacherLookupItem } from '../../core/models/teacher.model';
import { MAX_NAMED_ACCOUNTS } from '../../core/services/settings-turn-on.service';
import { TeacherService } from '../../core/services/teacher.service';

const SHOWN = 8;

/** Arabic-insensitive: أحمد and احمد are the same name to somebody typing it. */
function fold(s: string): string {
  return s.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u0652\u0640]/g, '').trim();
}

/** Picks accounts by name or number: a search with the matches under it, and the picked ones as removable chips. */
@Component({
  selector: 'app-turn-on-accounts',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (failed()) {
      <div class="fail" role="alert">
        <p>We couldn't load the list of teachers. Check your connection, then try again.</p>
        <button type="button" class="btn btn-sm btn-outline-primary" (click)="load()">Try again</button>
      </div>
    } @else {
      <label class="form-label" for="turnOnSearch">Find a teacher</label>
      <input id="turnOnSearch" type="search" class="form-control" dir="auto" autocomplete="off"
             placeholder="Teacher name or account number" [disabled]="disabled() || !all()" [value]="query()"
             (input)="query.set($any($event.target).value)" (keydown.enter)="$event.preventDefault(); addFirst()" />
      <p class="hint" aria-live="polite">
        @if (!all()) { Loading the teachers… }
        @else if (full()) { {{ max }} accounts is the most for one run. }
        @else if (!query().trim()) { {{ all()!.length }} teachers. Type a name to find one. }
        @else if (found().length === 0) { No teacher matches. Try another part of the name, or the account number. }
        @else if (found().length > matches().length) { Showing {{ matches().length }} of {{ found().length }}. Type more to narrow it. }
      </p>
      @if (matches().length > 0 && !full()) {
        <ul class="matches">
          @for (t of matches(); track t.id) {
            <li>
              <button type="button" [disabled]="disabled()" (click)="add(t)">
                <bdi>{{ t.fullName }}</bdi> <span class="id">#{{ t.id }}</span> <span class="add">Add</span>
              </button>
            </li>
          }
        </ul>
      }
    }
    @if (picked().length > 0) {
      <ul class="picked" aria-label="Chosen accounts">
        @for (t of picked(); track t.id) {
          <li>
            <bdi>{{ t.fullName }}</bdi> <span class="id">#{{ t.id }}</span>
            <button type="button" [disabled]="disabled()" [attr.aria-label]="'Remove ' + t.fullName" (click)="remove(t)">&times;</button>
          </li>
        }
      </ul>
    }
  `,
  styles: [`
    :host { display: block; max-width: 560px; }
    .hint { min-height: 1.4em; margin: var(--s-1) 0; font-size: 12px; color: var(--ink-3); }
    ul { list-style: none; margin: 0; padding: 0; }
    .id { font-size: 12px; color: var(--ink-3); font-variant-numeric: tabular-nums; }
    .matches { border: 1px solid var(--rule); border-radius: var(--r-md); overflow: hidden; }
    .matches li + li { border-top: 1px solid var(--rule); }
    .matches button { display: flex; align-items: center; gap: var(--s-2); width: 100%; min-height: 44px; padding: 0 var(--s-3);
      border: 0; background: var(--surface); font: inherit; font-size: var(--t-sm); color: var(--ink); text-align: left; cursor: pointer; }
    .matches button:hover { background: var(--surface-2); }
    .add { margin-left: auto; color: var(--accent); font-weight: 600; }
    .picked { display: flex; flex-wrap: wrap; gap: var(--s-2); margin-top: var(--s-3); max-height: 220px; overflow-y: auto; }
    .picked li { display: inline-flex; align-items: center; gap: var(--s-1); padding-left: var(--s-3); border: 1px solid var(--rule-strong);
      border-radius: 999px; background: var(--surface); font-size: var(--t-sm); overflow-wrap: anywhere; }
    .picked button { flex: 0 0 auto; width: 36px; height: 36px; border: 0; background: none; font-size: 1.2rem; color: var(--ink-3); cursor: pointer; }
    .picked button:hover { color: var(--gone); }
    button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
    .fail { padding: var(--s-3) var(--s-4); border-radius: var(--r-md); background: var(--gone-soft); }
    .fail p { margin: 0 0 var(--s-2); font-size: var(--t-sm); }
  `],
})
export class TurnOnAccountsComponent {
  private readonly teachers = inject(TeacherService);

  readonly picked = input.required<TeacherLookupItem[]>();
  readonly disabled = input(false);
  readonly pickedChange = output<TeacherLookupItem[]>();

  protected readonly max = MAX_NAMED_ACCOUNTS;
  protected readonly all = signal<TeacherLookupItem[] | null>(null);
  protected readonly failed = signal(false);
  protected readonly query = signal('');
  protected readonly full = computed(() => this.picked().length >= MAX_NAMED_ACCOUNTS);

  protected readonly found = computed<TeacherLookupItem[]>(() => {
    const q = fold(this.query());
    if (!q) return [];
    const taken = new Set(this.picked().map((t) => t.id));
    const id = q.replace(/^#/, '');
    return (this.all() ?? []).filter((t) => !taken.has(t.id) && (String(t.id) === id || fold(t.fullName).includes(q)));
  });
  protected readonly matches = computed(() => this.found().slice(0, SHOWN));

  constructor() {
    this.load();
  }

  protected load(): void {
    this.failed.set(false);
    this.teachers.getTeacherLookup().subscribe({
      next: (list) => this.all.set(list),
      error: () => this.failed.set(true),
    });
  }

  protected add(t: TeacherLookupItem): void {
    this.query.set('');
    this.pickedChange.emit([...this.picked(), t]);
    document.getElementById('turnOnSearch')?.focus();
  }

  /** Enter adds only when there is exactly one match: never a guess. */
  protected addFirst(): void {
    if (this.found().length === 1 && !this.full()) this.add(this.found()[0]);
  }

  protected remove(t: TeacherLookupItem): void {
    this.pickedChange.emit(this.picked().filter((x) => x.id !== t.id));
  }
}
