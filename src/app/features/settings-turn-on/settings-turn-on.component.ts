import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { TeacherLookupItem } from '../../core/models/teacher.model';
import {
  MAX_NAMED_ACCOUNTS,
  readTurnOnFailure,
  SettingsTurnOnService,
  TurnOnFailure,
  TurnOnRequest,
  TurnOnResult,
  TurnOnRun,
} from '../../core/services/settings-turn-on.service';
import { Subscription } from 'rxjs';
import { ToastService } from '../../core/services/toast.service';
import { ModalComponent } from '../../shared/components/modal/modal.component';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { TURN_ON_SETTING_KEYS, TurnOnSettingKey } from '../../shared/utils/api-feature-keys';
import { formatDateTime } from '../../shared/utils/time-format';
import { TurnOnAccountsComponent } from './turn-on-accounts.component';
import { changedSentence, count, settingLabel, TURN_ON_SETTINGS } from './turn-on-labels';
import { TurnOnOutcomeComponent } from './turn-on-outcome.component';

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
  /** «قول للمدرسين»: one message in each teacher's bell. */
  protected readonly tell = signal(true);
  /** What the shown preview was asked with. */
  private asked: TurnOnRequest | null = null;

  protected readonly missing = computed(() => {
    if (this.settings().length === 0) return 'Choose at least one setting.';
    if (this.who() === 'chosen' && this.picked().length === 0) return 'Choose at least one account.';
    return null;
  });

  // ── taking back ──
  protected readonly back = new Flow();
  protected readonly runs = signal<TurnOnRun[]>([]);
  protected readonly runsTotal = signal(0);
  /** `missing` = this API has no list of runs yet; the number can still be pasted. */
  protected readonly runsState = signal<'loading' | 'ready' | 'failed' | 'missing'>('loading');
  private runsPage = 0;
  private runsCall?: Subscription;
  protected readonly runNumber = signal('');
  protected readonly keepUsed = signal(true);
  protected readonly runNumberOk = computed(() => RUN_NUMBER.test(this.runNumber().trim()));

  constructor() {
    this.loadRuns();
    inject(DestroyRef).onDestroy(() => this.runsCall?.unsubscribe());
  }

  /** Page 1 replaces the list; a later page is added under it. What is already shown stays until the answer is here. */
  protected loadRuns(page = 1): void {
    this.runsCall?.unsubscribe();
    this.runsState.set('loading');
    this.runsCall = this.api.getRuns(page).subscribe({
      next: (r) => {
        const known = new Set(page === 1 ? [] : this.runs().map((x) => x.batchId));
        this.runs.update((old) => [...(page === 1 ? [] : old), ...r.data.filter((x) => !known.has(x.batchId))]);
        this.runsPage = r.page;
        this.runsTotal.set(r.totalCount);
        this.runsState.set('ready');
      },
      // An API without the list answers 405 (it only knows the POST on this address) or 404.
      error: (e: unknown) =>
        this.runsState.set(e instanceof HttpErrorResponse && (e.status === 404 || e.status === 405) ? 'missing' : 'failed'),
    });
  }
  protected olderRuns(): void {
    this.loadRuns(this.runsPage + 1);
  }
  protected isListed(batchId: string): boolean {
    return this.runs().some((r) => r.batchId === batchId);
  }
  /** "Homework: turned on for 3, still on for 1, taken back for 1, turned off by 1 teacher". */
  protected runLine(s: TurnOnRun['settings'][number]): string {
    const off = s.turnedOn - s.stillOn - s.takenBack;
    return [
      `${settingLabel(s.setting)}: turned on for ${s.turnedOn}`,
      `still on for ${s.stillOn}`,
      ...(s.takenBack > 0 ? [`taken back for ${s.takenBack}`] : []),
      ...(off > 0 ? [`turned off by ${count(off, 'teacher')}`] : []),
    ].join(', ');
  }

  /** Who hears about it, as one sentence. The tick cannot differ from the shown numbers: changing it clears them. */
  protected toldSentence(r: TurnOnResult): string {
    if (!this.tell()) return r.dryRun ? 'The teachers will not be told.' : 'The teachers were not told.';
    if (r.teachersTold == null) return 'This server cannot tell the teachers yet, so nobody gets a message.';
    if (r.teachersTold === 0) {
      return r.dryRun
        ? 'This message is paused on the server, so nobody would be told.'
        : 'The message could not be sent, so nobody was told. The settings are on.';
    }
    const who = count(r.teachersTold, 'teacher');
    return r.dryRun
      ? `${who} will get one message in the bell, not on the phone.`
      : `${who} told with one message in the bell, not on the phone. It can take a minute to arrive.`;
  }

  protected setTell(value: boolean): void {
    this.tell.set(value);
    this.on.clear();
  }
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
        ? { allSubscribed: true, settings: this.settings(), tellTeachers: this.tell() }
        : { teacherIds: this.picked().map((t) => t.id), settings: this.settings(), tellTeachers: this.tell() };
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
        ? { teacherIds: preview.teachers.map((t) => t.teacherId), settings: this.asked.settings, tellTeachers: this.asked.tellTeachers }
        : this.asked;
    this.on.busy.set('run');
    this.api.turnOn(body, false).subscribe({
      next: (r) => {
        this.on.busy.set(null);
        this.on.confirming.set(false);
        this.on.done.set(r);
        this.loadRuns();
      },
      error: (e: unknown) => this.fail(this.on, e, true),
    });
  }

  protected startOver(): void {
    this.on.clear();
    this.settings.set([]);
    this.picked.set([]);
    this.tell.set(true);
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
        this.loadRuns();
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
    if (run) {
      flow.preview.set(null);
      this.loadRuns();
    }
  }
}
