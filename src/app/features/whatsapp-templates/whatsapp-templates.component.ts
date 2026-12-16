import { Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, distinctUntilChanged, Subject, switchMap, of, catchError } from 'rxjs';
import {
  WhatsAppTemplate,
  WhatsAppTemplatePlaceholder,
  WhatsAppTemplatePreview,
  WhatsAppTemplateService,
} from '../../core/services/whatsapp-template.service';
import { ToastService } from '../../core/services/toast.service';
import { WA_PLACEHOLDER_LABELS, WA_TEMPLATE_GROUPS, WA_TEMPLATE_LABELS } from './whatsapp-template-labels';

/**
 * SuperAdmin «رسايل واتساب»: every WhatsApp text the module sends to parents, editable without a deploy
 * (API api/admin/whatsapp-templates, 2026-12-03). List grouped by kind → editor (Arabic, RTL) with
 * placeholder chips that insert at the cursor and a live preview with sample data. The server validates
 * on save and names the offending placeholder; the preview shows the same problems while typing.
 */
@Component({
  selector: 'app-whatsapp-templates',
  standalone: true,
  templateUrl: 'whatsapp-templates.component.html',
  styleUrl: 'whatsapp-templates.component.css',
})
export class WhatsAppTemplatesComponent implements OnInit {
  private readonly service = inject(WhatsAppTemplateService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  @ViewChild('editor') private editorRef?: ElementRef<HTMLTextAreaElement>;

  protected readonly groups = WA_TEMPLATE_GROUPS;
  protected readonly loading = signal(true);
  protected readonly loadError = signal(false);
  protected readonly saving = signal(false);
  protected readonly items = signal<WhatsAppTemplate[]>([]);
  protected readonly selectedKey = signal<string | null>(null);
  protected readonly draft = signal('');
  protected readonly preview = signal<WhatsAppTemplatePreview | null>(null);
  protected readonly previewLoading = signal(false);
  protected readonly previewFailed = signal(false);

  protected readonly selected = computed(() => this.items().find((t) => t.key === this.selectedKey()) ?? null);
  protected readonly dirty = computed(() => {
    const t = this.selected();
    return !!t && this.draft() !== t.body;
  });
  protected readonly canSave = computed(
    () => this.dirty() && !this.saving() && !this.previewLoading() && (this.preview()?.canSave ?? false),
  );
  protected readonly editedCount = computed(() => this.items().filter((t) => t.isCustom).length);

  private readonly typed = new Subject<{ key: string; body: string }>();

  ngOnInit(): void {
    this.typed
      .pipe(
        debounceTime(350),
        distinctUntilChanged((a, b) => a.key === b.key && a.body === b.body),
        switchMap(({ key, body }) => {
          this.previewLoading.set(true);
          return this.service.preview(key, body).pipe(
            catchError(() => {
              this.previewFailed.set(true);
              return of(null);
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((p) => {
        this.previewLoading.set(false);
        if (p) {
          this.previewFailed.set(false);
          this.preview.set(p);
        }
      });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set(false);
    this.service.list().subscribe({
      next: (list) => {
        this.items.set(list);
        this.loading.set(false);
        const keep = this.selectedKey();
        const first = list.find((t) => t.key === keep) ?? list[0];
        if (first) this.open(first, true);
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set(true);
      },
    });
  }

  protected inGroup(group: string): WhatsAppTemplate[] {
    return this.items().filter((t) => t.group === group);
  }

  protected titleAr(t: WhatsAppTemplate): string {
    return WA_TEMPLATE_LABELS[t.key]?.ar ?? t.key;
  }

  protected titleEn(t: WhatsAppTemplate): string {
    return WA_TEMPLATE_LABELS[t.key]?.en ?? '';
  }

  /** "{children}" — built in code because a literal brace cannot appear in an Angular template. */
  protected token(name: string): string {
    return '{' + name + '}';
  }

  protected placeholderLabel(p: WhatsAppTemplatePlaceholder): string {
    return WA_PLACEHOLDER_LABELS[p.name] ?? p.name;
  }

  protected isUsed(p: WhatsAppTemplatePlaceholder): boolean {
    return this.draft().includes(this.token(p.name));
  }

  /** Opens a text; asks first when the current one has unsaved changes (never lose typed work). */
  protected open(t: WhatsAppTemplate, force = false): void {
    if (!force && this.selectedKey() === t.key) return;
    if (!force && this.dirty() && !confirm('You have unsaved changes to this message. Discard them?')) return;
    this.selectedKey.set(t.key);
    this.draft.set(t.body);
    this.preview.set(null);
    this.previewFailed.set(false);
    this.typed.next({ key: t.key, body: t.body });
  }

  protected onInput(value: string): void {
    this.draft.set(value);
    const key = this.selectedKey();
    if (key) this.typed.next({ key, body: value });
  }

  /** Inserts {name} at the cursor (or replaces the selection) and keeps the focus in the editor. */
  protected insert(p: WhatsAppTemplatePlaceholder): void {
    const el = this.editorRef?.nativeElement;
    const text = this.draft();
    const token = this.token(p.name);
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const next = text.slice(0, start) + token + text.slice(end);
    this.onInput(next);
    queueMicrotask(() => {
      if (!el) return;
      el.value = next;
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  }

  protected discard(): void {
    const t = this.selected();
    if (t) this.onInput(t.body);
  }

  protected useDefault(): void {
    const t = this.selected();
    if (t) this.onInput(t.defaultBody);
  }

  protected save(): void {
    const t = this.selected();
    if (!t || !this.canSave()) return;
    this.saving.set(true);
    this.service.save(t.key, this.draft(), t.rowVersion).subscribe({
      next: (r) => {
        this.replace(r.data);
        this.saving.set(false);
        this.toast.success(r.message || 'Saved. New messages use the new text within a minute.');
      },
      // 400 / 409 are toasted by the global interceptor with the server's sentence.
      error: () => this.saving.set(false),
    });
  }

  protected reset(): void {
    const t = this.selected();
    if (!t || !t.isCustom) return;
    if (!confirm('Go back to the original text? The edited text is deleted.')) return;
    this.saving.set(true);
    this.service.reset(t.key).subscribe({
      next: (r) => {
        this.replace(r.data);
        this.saving.set(false);
        this.toast.success(r.message || 'Back to the original text.');
      },
      error: () => this.saving.set(false),
    });
  }

  private replace(updated: WhatsAppTemplate): void {
    this.items.update((list) => list.map((x) => (x.key === updated.key ? updated : x)));
    this.draft.set(updated.body);
    this.typed.next({ key: updated.key, body: updated.body });
  }
}
