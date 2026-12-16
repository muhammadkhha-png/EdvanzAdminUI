import { Component, computed, inject, input, OnChanges, OnDestroy, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PromotionService } from '../../core/services/promotion.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.service';
import { SlideOverComponent } from '../../shared/ui/slide-over.component';
import { StatusPillComponent } from '../../shared/ui/status-pill.component';
import { KpiTileComponent } from '../../shared/ui/kpi-tile.component';
import {
  AdminPromotion,
  PROMOTION_LIMITS,
  PromotionAudience,
  PromotionDisplay,
  PromotionTeacherPlan,
  SavePromotionRequest,
  WHATSAPP_NUMBER_PATTERN,
} from '../../core/models/promotion.model';
import { PromotionPreviewComponent } from './promotion-preview.component';
import {
  AUDIENCE_LABELS,
  AUDIENCE_ORDER,
  PLAN_LABELS,
  PLAN_ORDER,
  formatLocal,
  fromLocalInput,
  promotionErrorText,
  stateView,
  toLocalInput,
} from './promotion-labels';

/** Picture rules: the server's PromotionImage allow-list, and a size cap that keeps the app's home screen fast. */
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const IMAGE_MAX_BYTES = 2 * 1024 * 1024;

interface FormModel {
  title: string;
  body: string;
  display: PromotionDisplay;
  audiences: PromotionAudience[];
  teacherPlans: PromotionTeacherPlan[];
  startsLocal: string;
  endsLocal: string;
  whatsAppNumber: string;
  whatsAppText: string;
  ctaLabel: string;
  priority: number;
}

type FieldKey = 'title' | 'body' | 'audiences' | 'schedule' | 'whatsAppNumber' | 'whatsAppText' | 'ctaLabel' | 'priority';

/**
 * Create or edit one ad, with a live Arabic phone preview beside the form (a full-screen sheet
 * on phones). The picture is uploaded the moment it is chosen (category PromotionImage) and the
 * ad is saved with its fileId; the server attaches it in the same transaction as the save.
 */
@Component({
  selector: 'app-promotion-form-panel',
  standalone: true,
  imports: [FormsModule, SlideOverComponent, StatusPillComponent, KpiTileComponent, PromotionPreviewComponent],
  templateUrl: './promotion-form-panel.component.html',
  styleUrl: './promotion-form-panel.component.css',
})
export class PromotionFormPanelComponent implements OnChanges, OnDestroy {
  private readonly service = inject(PromotionService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);

  /** The ad being edited; null = a new ad. */
  readonly promotion = input<AdminPromotion | null>(null);
  readonly closed = output<void>();
  readonly saved = output<AdminPromotion>();
  readonly deleted = output<number>();
  /** 409: the admin asked for the latest version — the list reloads and hands it back. */
  readonly reloadRequested = output<void>();

  protected readonly limits = PROMOTION_LIMITS;
  protected readonly audienceOrder = AUDIENCE_ORDER;
  protected readonly audienceLabels = AUDIENCE_LABELS;
  protected readonly planOrder = PLAN_ORDER;
  protected readonly planLabels = PLAN_LABELS;
  protected readonly stateView = stateView;
  protected readonly formatLocal = formatLocal;
  protected readonly timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'your computer';

  protected f: FormModel = this.blank();
  private initial = '';

  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly deleting = signal(false);
  protected readonly serverError = signal<{ code: string | null; text: string } | null>(null);

  /** Picture state: the registry id to save, and what the preview shows. */
  protected readonly imageFileId = signal<string | null>(null);
  protected readonly imageSrc = signal<string | null>(null);
  protected readonly imageName = signal<string | null>(null);
  protected readonly imageUploading = signal(false);
  protected readonly imageError = signal<string | null>(null);
  protected readonly imageNote = signal<string | null>(null);
  private objectUrl: string | null = null;
  private initialImageId: string | null = null;

  protected readonly isNew = computed(() => this.promotion() == null);

  ngOnChanges(): void {
    const p = this.promotion();
    this.f = p
      ? {
          title: p.title,
          body: p.body ?? '',
          display: p.display,
          audiences: [...p.audiences],
          teacherPlans: [...p.teacherPlans],
          startsLocal: toLocalInput(p.startsAtUtc),
          endsLocal: toLocalInput(p.endsAtUtc),
          whatsAppNumber: p.whatsAppNumber ?? '',
          whatsAppText: p.whatsAppText ?? '',
          ctaLabel: p.ctaLabel ?? '',
          priority: p.priority,
        }
      : this.blank();
    this.initial = JSON.stringify(this.f);
    this.submitted.set(false);
    this.serverError.set(null);
    this.revokeObjectUrl();
    this.imageError.set(null);
    this.imageNote.set(null);
    this.imageName.set(null);
    this.imageFileId.set(p?.imageFileId ?? null);
    this.initialImageId = p?.imageFileId ?? null;
    this.imageSrc.set(null);
    if (p?.imageFileId) {
      this.service.signedUrl(p.imageFileId).subscribe({
        next: (url) => this.imageSrc.set(url),
        error: () => this.imageNote.set("The current picture couldn't be loaded for the preview. It is still attached to the ad."),
      });
    }
  }

  ngOnDestroy(): void {
    this.revokeObjectUrl();
  }

  // ---------- validation (mirrors the server so the admin hears it first) ----------

  protected errors(): Partial<Record<FieldKey, string>> {
    const e: Partial<Record<FieldKey, string>> = {};
    const f = this.f;
    if (!f.title.trim()) e.title = 'Write a title for the ad.';
    else if (f.title.trim().length > PROMOTION_LIMITS.title) e.title = `Keep the title to ${PROMOTION_LIMITS.title} characters.`;
    if (f.body.trim().length > PROMOTION_LIMITS.body) e.body = `Keep the text to ${PROMOTION_LIMITS.body} characters.`;
    if (f.audiences.length === 0) e.audiences = 'Choose at least one group who sees the ad.';
    const start = fromLocalInput(f.startsLocal);
    const end = fromLocalInput(f.endsLocal);
    if (!start || !end) e.schedule = 'Set both a start and an end time.';
    else if (new Date(end) <= new Date(start)) e.schedule = 'The end time must be after the start time.';
    else if ((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000 > PROMOTION_LIMITS.maxWindowDays)
      e.schedule = `An ad can run for at most ${PROMOTION_LIMITS.maxWindowDays} days. Move the end time earlier.`;
    const num = f.whatsAppNumber.trim();
    if (num && !WHATSAPP_NUMBER_PATTERN.test(num))
      e.whatsAppNumber = 'Digits only, with the country code — like 201001234567 (no spaces, no +).';
    if (f.whatsAppText.trim().length > PROMOTION_LIMITS.whatsAppText)
      e.whatsAppText = `Keep the message to ${PROMOTION_LIMITS.whatsAppText} characters.`;
    if (f.ctaLabel.trim().length > PROMOTION_LIMITS.cta) e.ctaLabel = `Keep the button label to ${PROMOTION_LIMITS.cta} characters.`;
    if (!Number.isInteger(Number(f.priority))) e.priority = 'Use a whole number.';
    return e;
  }

  protected err(key: FieldKey): string | null {
    return this.submitted() ? this.errors()[key] ?? null : null;
  }

  protected missingCount(): number {
    return Object.keys(this.errors()).length;
  }

  // ---------- audience ----------

  protected hasAudience(a: PromotionAudience): boolean {
    return this.f.audiences.includes(a);
  }

  protected toggleAudience(a: PromotionAudience): void {
    this.f.audiences = this.hasAudience(a) ? this.f.audiences.filter((x) => x !== a) : [...this.f.audiences, a];
  }

  protected hasPlan(p: PromotionTeacherPlan): boolean {
    return this.f.teacherPlans.includes(p);
  }

  protected togglePlan(p: PromotionTeacherPlan): void {
    this.f.teacherPlans = this.hasPlan(p) ? this.f.teacherPlans.filter((x) => x !== p) : [...this.f.teacherPlans, p];
  }

  protected audienceSummary(): string {
    if (this.f.audiences.length === 0) return 'Nobody yet';
    return this.audienceOrder
      .filter((a) => this.hasAudience(a))
      .map((a) =>
        a === 'Teachers' && this.f.teacherPlans.length > 0
          ? `Teachers on ${this.planOrder.filter((p) => this.hasPlan(p)).map((p) => this.planLabels[p]).join(' / ')}`
          : a === 'Teachers' ? 'All teachers' : this.audienceLabels[a],
      )
      .join(', ');
  }

  // ---------- picture ----------

  protected onPick(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    inputEl.value = '';
    if (!file) return;
    this.imageError.set(null);
    this.imageNote.set(null);
    if (!IMAGE_TYPES.includes(file.type)) {
      this.imageError.set('Use a JPG, PNG or WebP picture. Other types (HEIC, GIF, PDF) are not shown in the app.');
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      const mb = (file.size / 1024 / 1024).toFixed(1);
      this.imageError.set(`This picture is ${mb} MB. Use one under 2 MB — it loads on every user's home screen.`);
      return;
    }
    this.revokeObjectUrl();
    this.objectUrl = URL.createObjectURL(file);
    const localUrl = this.objectUrl;
    const img = new Image();
    img.onload = () => {
      const ratio = img.naturalWidth / Math.max(1, img.naturalHeight);
      if (Math.abs(ratio - 16 / 9) > 0.15)
        this.imageNote.set(`This picture is ${img.naturalWidth}×${img.naturalHeight}. The app crops it to 16:9 (for example 1280×720), so check the preview.`);
    };
    img.src = localUrl;

    this.imageUploading.set(true);
    this.service.uploadImage(file).subscribe({
      next: (up) => {
        this.imageUploading.set(false);
        this.imageFileId.set(up.fileId);
        this.imageSrc.set(localUrl);
        this.imageName.set(file.name);
      },
      error: (e) => {
        this.imageUploading.set(false);
        this.revokeObjectUrl();
        this.imageError.set(promotionErrorText(e).text + ' The previous picture is kept.');
      },
    });
  }

  protected removeImage(): void {
    this.revokeObjectUrl();
    this.imageFileId.set(null);
    this.imageSrc.set(null);
    this.imageName.set(null);
    this.imageNote.set(null);
    this.imageError.set(null);
  }

  private revokeObjectUrl(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = null;
  }

  // ---------- save / delete / close ----------

  private isDirty(): boolean {
    return JSON.stringify(this.f) !== this.initial || this.imageFileId() !== this.initialImageId;
  }

  protected async requestClose(): Promise<void> {
    if (this.saving() || this.deleting()) return;
    if (this.isDirty()) {
      const ok = await this.confirm.open({
        title: 'Discard your changes?',
        message: 'You changed this ad and have not saved. Closing now throws those changes away.',
        confirmText: 'Discard changes',
        cancelText: 'Keep editing',
        danger: true,
      });
      if (!ok) return;
    }
    this.closed.emit();
  }

  protected save(): void {
    this.submitted.set(true);
    this.serverError.set(null);
    if (this.missingCount() > 0 || this.imageUploading()) return;
    const f = this.f;
    const opt = (s: string) => (s.trim() ? s.trim() : null);
    const body: SavePromotionRequest = {
      title: f.title.trim(),
      body: opt(f.body),
      imageFileId: this.imageFileId(),
      display: f.display,
      audiences: this.audienceOrder.filter((a) => f.audiences.includes(a)),
      teacherPlans: f.audiences.includes('Teachers') ? this.planOrder.filter((p) => f.teacherPlans.includes(p)) : [],
      startsAtUtc: fromLocalInput(f.startsLocal)!,
      endsAtUtc: fromLocalInput(f.endsLocal)!,
      whatsAppNumber: opt(f.whatsAppNumber),
      whatsAppText: opt(f.whatsAppText),
      ctaLabel: opt(f.ctaLabel),
      priority: Number(f.priority) || 0,
    };
    const p = this.promotion();
    if (p) body.rowVersion = p.rowVersion;
    this.saving.set(true);
    (p ? this.service.update(p.id, body) : this.service.create(body)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.toast.success(p ? `Saved «${saved.title}».` : `Created «${saved.title}». It is Off — switch it on from the list when it is ready.`);
        this.initial = JSON.stringify(this.f);
        this.initialImageId = this.imageFileId();
        this.saved.emit(saved);
      },
      error: (e) => {
        this.saving.set(false);
        this.serverError.set(promotionErrorText(e));
        if (e?.error?.code === 'PromotionNotFound') this.reloadRequested.emit();
      },
    });
  }

  protected loadLatest(): void {
    this.serverError.set(null);
    this.reloadRequested.emit();
  }

  protected async remove(): Promise<void> {
    const p = this.promotion();
    if (!p) return;
    const ok = await this.confirm.open({
      title: `Delete «${p.title}»?`,
      message: 'It stops showing in the app straight away and leaves this list. Its counts are kept on the server. This cannot be undone here.',
      confirmText: 'Delete ad',
      cancelText: 'Keep it',
      danger: true,
    });
    if (!ok) return;
    this.deleting.set(true);
    this.service.delete(p.id).subscribe({
      next: () => {
        this.deleting.set(false);
        this.toast.success(`Deleted «${p.title}».`);
        this.deleted.emit(p.id);
      },
      error: (e) => {
        this.deleting.set(false);
        this.serverError.set(promotionErrorText(e));
      },
    });
  }

  private blank(): FormModel {
    const start = new Date();
    start.setMinutes(0, 0, 0);
    start.setHours(start.getHours() + 1);
    const end = new Date(start.getTime() + 7 * 86_400_000);
    return {
      title: '',
      body: '',
      display: 'Card',
      audiences: [],
      teacherPlans: [],
      startsLocal: toLocalInput(start.toISOString()),
      endsLocal: toLocalInput(end.toISOString()),
      whatsAppNumber: '',
      whatsAppText: '',
      ctaLabel: '',
      priority: 0,
    };
  }
}
