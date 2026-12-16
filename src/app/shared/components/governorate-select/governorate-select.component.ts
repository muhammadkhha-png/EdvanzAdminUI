import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  Input,
  OnInit,
  ViewChild,
  computed,
  forwardRef,
  inject,
  signal,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { GovernorateDto } from '../../../core/models/governorate.model';
import { GovernorateService } from '../../../core/services/governorate.service';

type Lang = 'en' | 'ar';

let nextId = 0;

/**
 * Folds Arabic spelling variants so a search for «اسكندريه» finds «الإسكندرية»:
 * drops diacritics and tatweel, unifies alef forms, ta marbuta → ha, alef maqsura → ya.
 * Mirrors the spirit of the API's dbo.ArabicNormalize; it only ever widens a match.
 */
export function foldForSearch(value: string): string {
  return value
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[آأإٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * THE governorate picker (2026-12-08) — one component for every place the console
 * picks a governorate: the new-teacher form, the teacher's location edit, the centre
 * create form and the teacher-list filter.
 *
 * - The list comes from GET /api/teacher/governorates (GovernorateService), already in
 *   picker order — Cairo, Giza, Alexandria pinned first. It is never re-sorted here.
 * - Search matches the Arabic name (spelling-folded), the English name, the code, the
 *   ISO code and the API's aliases.
 * - A reactive-forms control: single mode holds a code string or null; `multiple`
 *   holds a string[] (the list filter, which the API takes as a repeatable param).
 * - Keyboard: Enter / Space / ArrowDown opens; arrows move; Enter picks; Escape closes.
 */
@Component({
  selector: 'app-governorate-select',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => GovernorateSelectComponent),
      multi: true,
    },
  ],
  template: `
    <div class="gs" [class.gs-invalid]="invalid">
      <button
        #trigger
        type="button"
        class="form-select gs-trigger"
        [id]="inputId"
        [disabled]="disabled()"
        [class.is-invalid]="invalid"
        aria-haspopup="listbox"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="listId"
        [attr.aria-label]="ariaLabel || null"
        (click)="toggle()"
        (keydown)="onTriggerKey($event)"
        (blur)="markTouched()"
      >
        <span class="gs-value" [class.gs-placeholder]="!hasValue()">{{ triggerText() }}</span>
      </button>

      @if (open()) {
        <div class="gs-panel" [attr.dir]="lang === 'ar' ? 'rtl' : null">
          <input
            #searchBox
            type="search"
            class="form-control form-control-sm gs-search"
            [placeholder]="lang === 'ar' ? 'دوّر على محافظة…' : 'Search a governorate…'"
            [value]="term()"
            role="combobox"
            aria-autocomplete="list"
            [attr.aria-controls]="listId"
            [attr.aria-activedescendant]="activeId()"
            (input)="onSearch($any($event.target).value)"
            (keydown)="onSearchKey($event)"
          />

          @if (loading()) {
            <div class="gs-note">{{ lang === 'ar' ? 'بيحمّل المحافظات…' : 'Loading the governorates…' }}</div>
          } @else if (failed()) {
            <div class="gs-note gs-error">
              {{ lang === 'ar' ? 'المحافظات ماحمّلتش.' : 'The governorates did not load.' }}
              <button type="button" class="gs-retry" (click)="load()">
                {{ lang === 'ar' ? 'جرّب تاني' : 'Try again' }}
              </button>
            </div>
          } @else {
            <ul class="gs-list" role="listbox" [id]="listId" [attr.aria-multiselectable]="multiple || null">
              @if (clearLabel && !multiple) {
                <li
                  role="option"
                  class="gs-option gs-clear"
                  [id]="listId + '-clear'"
                  [attr.aria-selected]="!hasValue()"
                  [class.gs-active]="activeIndex() === -1"
                  (mousedown)="$event.preventDefault()"
                  (click)="pickNone()"
                >
                  {{ clearLabel }}
                </li>
              }
              @for (g of filtered(); track g.code; let i = $index) {
                <li
                  role="option"
                  class="gs-option"
                  [id]="listId + '-' + i"
                  [attr.aria-selected]="isSelected(g.code)"
                  [class.gs-selected]="isSelected(g.code)"
                  [class.gs-active]="activeIndex() === i"
                  (mousedown)="$event.preventDefault()"
                  (click)="pick(g.code)"
                >
                  @if (multiple) {
                    <span class="gs-check" aria-hidden="true">{{ isSelected(g.code) ? '✓' : '' }}</span>
                  }
                  <span class="gs-main" [attr.lang]="lang">{{ primary(g) }}</span>
                  <span class="gs-alt" [attr.lang]="lang === 'ar' ? 'en' : 'ar'">{{ secondary(g) }}</span>
                </li>
              }
              @if (filtered().length === 0) {
                <li class="gs-note" role="presentation">
                  {{ lang === 'ar' ? 'مفيش محافظة بالاسم ده.' : 'No governorate matches that.' }}
                </li>
              }
            </ul>
            @if (multiple && selected().length) {
              <div class="gs-foot">
                <span>{{ selected().length }} {{ lang === 'ar' ? 'مختارة' : 'picked' }}</span>
                <button type="button" class="gs-retry" (click)="clearAll()">
                  {{ lang === 'ar' ? 'شيل الكل' : 'Clear' }}
                </button>
              </div>
            }
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .gs { position: relative; }
      .gs-trigger { text-align: start; cursor: pointer; background-color: #fff; min-height: 38px; }
      .gs-trigger:disabled { background-color: #f1f5f9; cursor: not-allowed; }
      .gs-value { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .gs-placeholder { color: var(--ink-3, #6b7485); }
      .gs-panel {
        position: absolute;
        top: calc(100% + 4px);
        inset-inline: 0;
        min-width: 260px;
        background: #fff;
        border: 1px solid var(--rule, #e4e7ec);
        border-radius: 10px;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
        z-index: 1080;
        padding: 0.5rem;
      }
      .gs-search { margin-bottom: 0.4rem; }
      .gs-list { list-style: none; margin: 0; padding: 0; max-height: 280px; overflow-y: auto; }
      .gs-option {
        display: flex;
        align-items: baseline;
        gap: 0.5rem;
        padding: 0.45rem 0.6rem;
        border-radius: 6px;
        cursor: pointer;
      }
      .gs-option:hover, .gs-option.gs-active { background: var(--accent-soft, #eaf0ff); }
      .gs-option.gs-selected { font-weight: 600; color: var(--accent-ink, #16308a); }
      .gs-check { inline-size: 1em; color: var(--accent, #1d4ed8); }
      .gs-main { flex: 1 1 auto; }
      .gs-alt { font-size: 0.75rem; color: var(--ink-3, #6b7485); }
      .gs-clear { color: var(--ink-2, #3d4657); font-style: italic; }
      .gs-note { padding: 0.5rem 0.6rem; font-size: 0.8125rem; color: var(--ink-3, #6b7485); }
      .gs-error { color: var(--gone, #a3123c); }
      .gs-retry {
        border: 0;
        background: transparent;
        padding: 0 0.25rem;
        color: var(--accent, #1d4ed8);
        text-decoration: underline;
        font: inherit;
        cursor: pointer;
      }
      .gs-foot {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0.4rem 0.6rem 0;
        margin-top: 0.3rem;
        border-top: 1px solid var(--rule, #e4e7ec);
        font-size: 0.75rem;
        color: var(--ink-3, #6b7485);
      }
    `,
  ],
})
export class GovernorateSelectComponent implements ControlValueAccessor, OnInit {
  private readonly service = inject(GovernorateService);
  private readonly host = inject(ElementRef<HTMLElement>);

  /** Multi-pick (the list filter). Value is then string[]. */
  @Input() multiple = false;
  /** Which name leads: the console's language toggle where a screen has one. */
  @Input() lang: Lang = 'en';
  /** Trigger text when nothing is picked. */
  @Input() placeholder = 'Pick a governorate';
  /** Single mode: when set, the list starts with this "none" row (e.g. "Any governorate"). */
  @Input() clearLabel: string | null = null;
  /** Bootstrap invalid styling, driven by the parent form's own rule. */
  @Input() invalid = false;
  /** id on the trigger button so a <label for> reaches it. */
  @Input() inputId = `gov-select-${++nextId}`;
  @Input() ariaLabel: string | null = null;

  @ViewChild('trigger') private trigger?: ElementRef<HTMLButtonElement>;
  @ViewChild('searchBox') private set searchBox(el: ElementRef<HTMLInputElement> | undefined) {
    // Focus the search box the moment the panel renders.
    if (el) queueMicrotask(() => el.nativeElement.focus());
  }

  protected readonly listId = `gov-list-${nextId}-${Math.random().toString(36).slice(2, 7)}`;
  protected readonly all = signal<GovernorateDto[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  protected readonly open = signal(false);
  protected readonly term = signal('');
  protected readonly activeIndex = signal(0);
  protected readonly selected = signal<string[]>([]);
  protected readonly disabled = signal(false);

  private onChange: (v: string | string[] | null) => void = () => {};
  private onTouched: () => void = () => {};

  protected readonly filtered = computed(() => {
    const q = foldForSearch(this.term());
    const list = this.all();
    if (!q) return list;
    return list.filter((g) =>
      [g.nameAr, g.nameEn, g.code, g.iso, ...(g.aliases ?? [])].some((s) =>
        foldForSearch(s ?? '').includes(q),
      ),
    );
  });

  protected readonly hasValue = computed(() => this.selected().length > 0);

  protected readonly triggerText = computed(() => {
    const picked = this.selected();
    if (!picked.length) return this.placeholder;
    const first = this.all().find((g) => g.code === picked[0]);
    const firstName = first ? this.primary(first) : picked[0];
    return picked.length === 1 ? firstName : `${firstName} +${picked.length - 1}`;
  });

  protected readonly activeId = computed(() => {
    const i = this.activeIndex();
    if (i === -1) return this.clearLabel && !this.multiple ? `${this.listId}-clear` : null;
    return this.filtered().length > i ? `${this.listId}-${i}` : null;
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(false);
    this.service.getGovernorates().subscribe({
      next: (list) => {
        this.all.set(list);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.failed.set(true);
      },
    });
  }

  protected primary(g: GovernorateDto): string {
    return this.lang === 'ar' ? g.nameAr : g.nameEn;
  }

  protected secondary(g: GovernorateDto): string {
    return this.lang === 'ar' ? g.nameEn : g.nameAr;
  }

  protected isSelected(code: string): boolean {
    return this.selected().includes(code);
  }

  protected toggle(): void {
    if (this.disabled()) return;
    if (this.open()) this.close(false);
    else this.openPanel();
  }

  private openPanel(): void {
    this.term.set('');
    const firstPicked = this.all().findIndex((g) => this.isSelected(g.code));
    this.activeIndex.set(firstPicked >= 0 ? firstPicked : this.clearLabel && !this.multiple ? -1 : 0);
    this.open.set(true);
    if (this.failed()) this.load();
  }

  private close(refocus: boolean): void {
    this.open.set(false);
    this.markTouched();
    if (refocus) this.trigger?.nativeElement.focus();
  }

  protected onSearch(value: string): void {
    this.term.set(value);
    this.activeIndex.set(0);
  }

  protected onTriggerKey(e: KeyboardEvent): void {
    if (!this.open() && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      this.openPanel();
    }
  }

  protected onSearchKey(e: KeyboardEvent): void {
    const max = this.filtered().length - 1;
    const min = this.clearLabel && !this.multiple ? -1 : 0;
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        this.activeIndex.update((i) => Math.min(max, i + 1));
        this.scrollActiveIntoView();
        break;
      case 'ArrowUp':
        e.preventDefault();
        this.activeIndex.update((i) => Math.max(min, i - 1));
        this.scrollActiveIntoView();
        break;
      case 'Enter': {
        e.preventDefault();
        const i = this.activeIndex();
        if (i === -1) this.pickNone();
        else {
          const g = this.filtered()[i];
          if (g) this.pick(g.code);
        }
        break;
      }
      case 'Escape':
        e.preventDefault();
        this.close(true);
        break;
      case 'Tab':
        this.close(false);
        break;
    }
  }

  private scrollActiveIntoView(): void {
    queueMicrotask(() => {
      const id = this.activeId();
      if (!id) return;
      (this.host.nativeElement as HTMLElement).querySelector(`#${CSS.escape(id)}`)?.scrollIntoView({ block: 'nearest' });
    });
  }

  protected pick(code: string): void {
    if (this.multiple) {
      const next = this.isSelected(code)
        ? this.selected().filter((c) => c !== code)
        : // Keep picker order in the value so the URL and the request are stable.
          this.all().map((g) => g.code).filter((c) => c === code || this.selected().includes(c));
      this.selected.set(next);
      this.onChange([...next]);
      return; // the panel stays open while several are picked
    }
    this.selected.set([code]);
    this.onChange(code);
    this.close(true);
  }

  protected pickNone(): void {
    this.selected.set([]);
    this.onChange(this.multiple ? [] : null);
    this.close(true);
  }

  protected clearAll(): void {
    this.selected.set([]);
    this.onChange([]);
  }

  protected markTouched(): void {
    if (!this.open()) this.onTouched();
  }

  @HostListener('document:click', ['$event.target'])
  protected onDocumentClick(target: EventTarget | null): void {
    if (!this.open() || !(target instanceof Node)) return;
    if (!(this.host.nativeElement as HTMLElement).contains(target)) this.close(false);
  }

  // ── ControlValueAccessor ─────────────────────────────────────────────────
  writeValue(value: string | string[] | null | undefined): void {
    if (Array.isArray(value)) this.selected.set(value.filter(Boolean));
    else this.selected.set(value ? [value] : []);
  }

  registerOnChange(fn: (v: string | string[] | null) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
    if (isDisabled) this.open.set(false);
  }
}
