import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { TeacherLookupItem } from '../../core/models/teacher.model';
import {
  MAX_NAMED_ACCOUNTS,
  readTurnOnFailure,
  SettingsTurnOnService,
  TurnOnFailure,
  TurnOnRequest,
  TurnOnResult,
} from '../../core/services/settings-turn-on.service';
import { ToastService } from '../../core/services/toast.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { TURN_ON_SETTING_KEYS, TurnOnSettingKey } from '../../shared/utils/api-feature-keys';
import { formatDateTime } from '../../shared/utils/time-format';
import { TurnOnAccountsComponent } from './turn-on-accounts.component';
import { changedSentence, count, TURN_ON_SETTINGS } from './turn-on-labels';
import { TurnOnOutcomeComponent } from './turn-on-outcome.component';
import { markTakenBack, readRuns, rememberRun } from './turn-on-runs';

/** A run number as the server writes it. */
const RUN_NUMBER = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One side of the page (turning on, or taking back): its preview, what is running, and how it ended. */
class Flow {
  readonly preview = signal<TurnOnResult | null>(null);
  readonly done = signal<TurnOnResult | null>(null);
  readonly failure = signal<TurnOnFailure | null>(null);
  /** The failure came from the real change, not from a preview. */
  readonly failedRun = signal(false);
  readonly busy = signal<'preview' | 'run' | null>(null);
  readonly confirming = signal(false);

  clear(): void {
    this.preview.set(null);
    this.done.set(null);
    this.failure.set(null);
    this.failedRun.set(false);
    this.confirming.set(false);
  }
}

/**
 * «TURN ON SETTINGS» (2026-12-23): homework, recitation and attendance messages, for teachers who never used them.
 *
 * Nothing runs on one click. A preview (the server's dry run) always comes first; any change to the choices throws it
 * away; the change itself needs a second dialog that repeats its numbers. The accounts sent are the ones the preview
 * named, so nobody can be added between the two. Every run has a number, and "Take it back" follows the same steps.
 */
@Component({
  selector: 'app-settings-turn-on',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, ModalComponent, SkeletonRowsComponent, TurnOnAccountsComponent, TurnOnOutcomeComponent],
  templateUrl: './settings-turn-on.component.html',
  styleUrl: './settings-turn-on.component.css',
})
export class SettingsTurnOnComponent {
  private readonly api = inject(SettingsTurnOnService);
  private readonly toast = inject(ToastService);
  private readonly backBlock = viewChild<ElementRef<HTMLElement>>('backBlock');

  protected readonly keys = TURN_ON_SETTING_KEYS;
  protected readonly info = TURN_ON_SETTINGS;
  protected readonly n = count;
  protected readonly sentence = changedSentence;
  protected readonly when = formatDateTime;

  // ── turning on ──
  protected readonly on = new Flow();
  protected readonly settings = signal<TurnOnSettingKey[]>([]);
  protected readonly who = signal<'chosen' | 'all'>('chosen');
  protected readonly picked = signal<TeacherLookupItem[]>([]);
  protected readonly runKept = signal(true);
  /** What the shown preview was asked with. */
  private asked: TurnOnRequest | null = null;

  protected readonly missing = computed(() => {
    if (this.settings().length === 0) return 'Choose at least one setting.';
    if (this.who() === 'chosen' && this.picked().length === 0) return 'Choose at least one account.';
    return null;
  });

  // ── taking back ──
  protected readonly back = new Flow();
  protected readonly runs = signal(readRuns());
  protected readonly runNumber = signal('');
  protected readonly keepUsed = signal(true);
  protected readonly runNumberOk = computed(() => RUN_NUMBER.test(this.runNumber().trim()));

  protected toggleSetting(key: TurnOnSettingKey): void {
    this.settings.update((s) => (s.includes(key) ? s.filter((x) => x !== key) : [...s, key]));
    this.on.clear();
  }
  protected pickWho(value: 'chosen' | 'all'): void {
    this.who.set(value);
    this.on.clear();
  }
  protected setPicked(list: TeacherLookupItem[]): void {
    this.picked.set(list);
    this.on.clear();
  }

  protected previewOn(): void {
    if (this.missing() || this.on.busy()) return;
    const body: TurnOnRequest =
      this.who() === 'all'
        ? { allSubscribed: true, settings: this.settings() }
        : { teacherIds: this.picked().map((t) => t.id), settings: this.settings() };
    this.on.clear();
    this.on.busy.set('preview');
    this.api.turnOn(body, true).subscribe({
      next: (r) => {
        this.asked = body;
        this.on.busy.set(null);
        this.on.preview.set(r);
      },
      error: (e: unknown) => this.fail(this.on, e, false),
    });
  }

  protected runOn(): void {
    const preview = this.on.preview();
    if (!preview || !this.asked || preview.teachersChanged === 0 || this.on.busy()) return;
    // The accounts the preview named, so an account that subscribed in the meantime is not changed unseen.
    const body: TurnOnRequest =
      preview.teachers.length <= MAX_NAMED_ACCOUNTS
        ? { teacherIds: preview.teachers.map((t) => t.teacherId), settings: this.asked.settings }
        : this.asked;
    this.on.busy.set('run');
    this.api.turnOn(body, false).subscribe({
      next: (r) => {
        this.on.busy.set(null);
        this.on.confirming.set(false);
        this.on.done.set(r);
        if (r.batchId) {
          this.runKept.set(rememberRun({ ...r, batchId: r.batchId }));
          this.runs.set(readRuns());
        }
      },
      error: (e: unknown) => this.fail(this.on, e, true),
    });
  }

  protected startOver(): void {
    this.on.clear();
    this.settings.set([]);
    this.picked.set([]);
  }

  /** Opens the take-back of one run with its preview: the first of the two steps. */
  protected takeBack(batchId: string): void {
    this.runNumber.set(batchId);
    this.previewBack();
    this.backBlock()?.nativeElement.scrollIntoView({ block: 'start' });
  }
  protected setRunNumber(value: string): void {
    this.runNumber.set(value);
    this.back.clear();
  }
  protected setKeepUsed(value: boolean): void {
    this.keepUsed.set(value);
    this.back.clear();
  }

  protected previewBack(): void {
    if (!this.runNumberOk() || this.back.busy()) return;
    this.back.clear();
    this.back.busy.set('preview');
    this.api.revert(this.runNumber().trim(), true, this.keepUsed()).subscribe({
      next: (r) => {
        this.back.busy.set(null);
        this.back.preview.set(r);
      },
      error: (e: unknown) => this.fail(this.back, e, false),
    });
  }

  protected runBack(): void {
    const preview = this.back.preview();
    if (!preview?.batchId || preview.teachersChanged === 0 || this.back.busy()) return;
    this.back.busy.set('run');
    this.api.revert(preview.batchId, false, this.keepUsed()).subscribe({
      next: (r) => {
        this.back.busy.set(null);
        this.back.confirming.set(false);
        this.back.done.set(r);
        // The run above is no longer how things are.
        if (this.on.done()?.batchId === preview.batchId) this.on.clear();
        markTakenBack(preview.batchId as string);
        this.runs.set(readRuns());
      },
      error: (e: unknown) => this.fail(this.back, e, true),
    });
  }

  protected async copy(batchId: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(batchId);
      this.toast.success('Copied the run number');
    } catch {
      this.toast.error('The browser did not allow copying. Select the number and copy it.');
    }
  }

  /** Accounts the preview named and the run did not change. */
  protected fewer(flow: Flow): number {
    return (flow.preview()?.teachersChanged ?? 0) - (flow.done()?.teachersChanged ?? 0);
  }

  private fail(flow: Flow, e: unknown, run: boolean): void {
    flow.busy.set(null);
    flow.confirming.set(false);
    flow.failedRun.set(run);
    flow.failure.set(readTurnOnFailure(e));
    // The numbers may be old now: a new preview is the way on.
    if (run) flow.preview.set(null);
  }
}
