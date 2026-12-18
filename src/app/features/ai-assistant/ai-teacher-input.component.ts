import { Component, computed, input, OnChanges, output, signal, SimpleChanges } from '@angular/core';
import { TeacherLookupItem } from '../../core/models/teacher.model';

let nextId = 0;

/** At most this many names under the box. */
const MAX_SUGGESTIONS = 20;

/**
 * A teacher picked BY ID, with the names as suggestions: a plain text box whose datalist offers
 * "name — #id", so a keyboard, a paste of an ID and a screen reader all work. The resolved name is
 * spoken back under the box. Emits the id (or null while the box is empty or unreadable).
 */
@Component({
  selector: 'app-ai-teacher-input',
  standalone: true,
  template: `
    <label class="form-label" [for]="inputId">{{ label() }}</label>
    <input
      [id]="inputId"
      type="text"
      class="form-control"
      inputmode="text"
      autocomplete="off"
      dir="auto"
      [class.is-invalid]="showInvalid()"
      [attr.list]="listId"
      [attr.aria-describedby]="hintId"
      [attr.aria-invalid]="showInvalid() ? true : null"
      [placeholder]="placeholder()"
      [disabled]="disabled()"
      [value]="text()"
      (input)="onInput($any($event.target).value)"
      (blur)="touched.set(true)"
    />
    <datalist [id]="listId">
      @for (t of suggestions(); track t.id) {
        <option [value]="t.id" [label]="t.fullName + ' — #' + t.id"></option>
      }
    </datalist>
    <div [id]="hintId" class="hint" [class.bad]="showInvalid()" aria-live="polite">
      @if (showInvalid()) {
        {{ invalidText() }}
      } @else if (resolvedName()) {
        {{ foundText().replace('{teacher}', resolvedName() ?? '') }}
      } @else if (value() != null && teachers()) {
        {{ unknownText() }}
      } @else {
        {{ hint() }}
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .hint { margin-top: var(--s-1); font-size: max(12px, var(--t-xs)); color: var(--ink-3); }
    .hint.bad { color: var(--danger, #b42318); }
  `],
})
export class AiTeacherInputComponent implements OnChanges {
  readonly teachers = input<TeacherLookupItem[] | null>(null);
  /** The picked teacher id (two-way through valueChange). */
  readonly value = input<number | null>(null);
  readonly label = input.required<string>();
  readonly placeholder = input('');
  readonly hint = input('');
  readonly foundText = input('{teacher}');
  readonly unknownText = input('');
  readonly invalidText = input('');
  /** Whether an empty box is a mistake (the override form) or "all teachers" (the usage filter). */
  readonly required = input(false);
  readonly disabled = input(false);
  /** Set by the owner on submit, so an untouched empty box shows its error too. */
  readonly forceShowErrors = input(false);
  readonly valueChange = output<number | null>();
  /** True while the box holds text that is neither an ID nor a known name (so the owner can refuse). */
  readonly unreadableChange = output<boolean>();

  protected readonly inputId = `aiTeacher${++nextId}`;
  protected readonly listId = `${this.inputId}List`;
  protected readonly hintId = `${this.inputId}Hint`;
  protected readonly text = signal('');
  protected readonly touched = signal(false);
  private readonly unreadable = signal(false);

  /**
   * The suggestions shown: only teachers matching what is typed, at most MAX_SUGGESTIONS, none while the
   * box is empty. 2026-12-18: the datalist used to hold EVERY teacher, and the add dialog focuses this box
   * on open — the browser froze laying out the whole list.
   */
  protected readonly suggestions = computed(() => {
    const q = this.text().trim().replace(/^#/, '').toLowerCase();
    const all = this.teachers();
    if (!q || !all) return [];
    const out: TeacherLookupItem[] = [];
    for (const t of all) {
      if (String(t.id).startsWith(q) || t.fullName.toLowerCase().includes(q)) {
        out.push(t);
        if (out.length === MAX_SUGGESTIONS) break;
      }
    }
    return out;
  });

  protected readonly resolvedName = computed(() => {
    const id = this.value();
    if (id == null) return null;
    return this.teachers()?.find((t) => t.id === id)?.fullName ?? null;
  });

  protected readonly showInvalid = computed(() => {
    const shown = this.touched() || this.forceShowErrors();
    if (!shown) return false;
    if (this.unreadable()) return true;
    return this.required() && this.value() == null;
  });

  ngOnChanges(changes: SimpleChanges): void {
    // The owner set a value (opening "Edit", restoring from the URL): show it as the box's text.
    if (changes['value']) {
      const id = this.value();
      const current = this.parse(this.text());
      if (id !== current) {
        this.text.set(id == null ? '' : String(id));
        this.unreadable.set(false);
      }
    }
  }

  protected onInput(raw: string): void {
    this.text.set(raw);
    const id = this.parse(raw);
    const unreadable = raw.trim() !== '' && id == null;
    this.unreadable.set(unreadable);
    this.valueChange.emit(id);
    this.unreadableChange.emit(unreadable);
  }

  /** "42", "#42", "Name — #42" (a picked suggestion's label) or an exact full name → the id. */
  private parse(raw: string): number | null {
    const s = raw.trim();
    if (!s) return null;
    const digits = /^#?\s*(\d{1,9})$/.exec(s) ?? /#(\d{1,9})\s*$/.exec(s);
    if (digits) return Number(digits[1]);
    const byName = this.teachers()?.find((t) => t.fullName.trim().toLowerCase() === s.toLowerCase());
    return byName ? byName.id : null;
  }
}
