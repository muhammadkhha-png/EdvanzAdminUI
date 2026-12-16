import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { AiAssistantAdminService } from '../../core/services/ai-assistant-admin.service';
import { ConnectionCheckResult, ConnectionPing } from '../../core/models/ai-assistant.model';
import { PillTone, StatusPillComponent } from '../../shared/ui/status-pill.component';
import { AiUiLangService } from './ai-ui-lang';
import { aiT, secondsPhrase } from './ai-assistant.messages';
import { CREDENTIAL_MODE_LABELS } from './ai-labels';
import { formatCount, formatDateTimeLang, formatUsd, timeAgoLang } from './ai-format';

/** The server allows one test a minute (429 AiConnectionCheckTooSoon otherwise). */
const COOLDOWN_SECONDS = 60;

type StepState = 'pass' | 'fail' | 'skipped';

/**
 * The connection test (GET api/admin/ai/connection-check). Three depths: sign-in only (free), plus
 * one tiny answer, or the cache test (the real instructions twice; the second call must read from
 * the cache). Each step shows Passed / Failed / Not run with its technical facts. After a test the
 * buttons wait out the server's one-a-minute rule and say how long; a 429 shows the server's
 * sentence in place and starts the same countdown.
 */
@Component({
  selector: 'app-ai-connection-check',
  standalone: true,
  imports: [StatusPillComponent],
  templateUrl: './ai-connection-check.component.html',
  styleUrl: './ai-connection-check.component.css',
})
export class AiConnectionCheckComponent {
  private readonly service = inject(AiAssistantAdminService);
  private readonly langStore = inject(AiUiLangService);

  protected readonly lang = this.langStore.lang;
  protected readonly running = signal<ConnectionPing | null>(null);
  protected readonly result = signal<ConnectionCheckResult | null>(null);
  protected readonly resultMode = signal<ConnectionPing | null>(null);
  protected readonly ranAt = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly tooSoon = signal<string | null>(null);

  private readonly cooldownUntil = signal<number | null>(null);
  private readonly now = signal(Date.now());
  private ticker: ReturnType<typeof setInterval> | null = null;

  protected readonly formatCount = formatCount;
  protected readonly formatUsd = formatUsd;

  protected readonly modes: { mode: ConnectionPing; label: string; hint: string }[] = [
    { mode: 'false', label: 'ccSignIn', hint: 'ccSignInHint' },
    { mode: 'true', label: 'ccPing', hint: 'ccPingHint' },
    { mode: 'cache', label: 'ccCache', hint: 'ccCacheHint' },
  ];

  /** Whole seconds left before the next test is allowed (0 = allowed now). */
  protected readonly waitSeconds = computed(() => {
    const until = this.cooldownUntil();
    if (!until) return 0;
    return Math.max(0, Math.ceil((until - this.now()) / 1000));
  });

  /** For the cache test: did the second call read from the cache? Null when not a cache test. */
  protected readonly cacheVerdict = computed(() => {
    const r = this.result();
    if (this.resultMode() !== 'cache' || !r?.ping?.ok) return null;
    const calls = r.ping.calls ?? [];
    if (calls.length < 2) return null;
    const read = calls[1].cacheReadInputTokens;
    return read > 0
      ? { ok: true, text: this.t('ccCacheWorks', { n: formatCount(read) }) }
      : { ok: false, text: this.t('ccCacheNotUsed') };
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopTicker());
  }

  protected t(key: string, params: Record<string, string | number> = {}): string {
    return aiT(this.lang(), key, params);
  }

  protected ago(iso: string | null): string {
    return timeAgoLang(iso, this.lang());
  }

  protected when(iso: string | null): string {
    return formatDateTimeLang(iso, this.lang());
  }

  protected credentialLabel(mode: string): string {
    return CREDENTIAL_MODE_LABELS[this.lang()][mode] ?? mode;
  }

  /** The label of the depth the shown result was run with. */
  protected modeLabelKey(): string {
    return this.modes.find((m) => m.mode === this.resultMode())?.label ?? 'ccSignIn';
  }

  protected waitText(): string {
    return this.t('ccWait', { s: secondsPhrase(this.lang(), this.waitSeconds()) });
  }

  protected run(mode: ConnectionPing): void {
    if (this.running() || this.waitSeconds() > 0) return;
    this.running.set(mode);
    this.error.set(null);
    this.tooSoon.set(null);
    this.service.checkConnection(mode, { lang: this.lang(), callerHandlesErrors: true, quiet: true }).subscribe({
      next: (r) => {
        this.running.set(null);
        this.result.set(r);
        this.resultMode.set(mode);
        this.ranAt.set(new Date().toISOString());
        this.startCooldown(COOLDOWN_SECONDS);
      },
      error: (e: HttpErrorResponse) => {
        this.running.set(null);
        if (e.status === 429) {
          const retryAfter = Number(e.headers?.get('Retry-After'));
          const seconds = Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter, 600) : COOLDOWN_SECONDS;
          this.startCooldown(seconds);
          this.tooSoon.set(e.error?.message ?? this.t('ccTooSoon', { s: secondsPhrase(this.lang(), seconds) }));
          return;
        }
        this.error.set(e.error?.message ?? this.t('ccFailed'));
      },
    });
  }

  // ── Steps ──────────────────────────────────────────────────────────────────

  protected identityState(r: ConnectionCheckResult): StepState {
    return r.managedIdentity == null ? 'skipped' : r.managedIdentity.ok ? 'pass' : 'fail';
  }

  protected exchangeState(r: ConnectionCheckResult): StepState {
    return r.exchange == null ? 'skipped' : r.exchange.ok ? 'pass' : 'fail';
  }

  protected pingState(r: ConnectionCheckResult): StepState {
    return r.ping == null ? 'skipped' : r.ping.ok ? 'pass' : 'fail';
  }

  protected stateLabel(s: StepState): string {
    return s === 'pass' ? this.t('ccPass') : s === 'fail' ? this.t('ccFail') : this.t('ccSkipped');
  }

  protected stateTone(s: StepState): PillTone {
    return s === 'pass' ? 'live' : s === 'fail' ? 'gone' : 'quiet';
  }

  protected yesNo(v: boolean | null | undefined): string {
    return v == null ? this.t('none') : v ? this.t('yes') : this.t('no');
  }

  protected seconds(n: number | null): string {
    return n == null ? this.t('none') : secondsPhrase(this.lang(), n);
  }

  private startCooldown(seconds: number): void {
    this.cooldownUntil.set(Date.now() + seconds * 1000);
    this.now.set(Date.now());
    this.stopTicker();
    this.ticker = setInterval(() => {
      this.now.set(Date.now());
      if (this.waitSeconds() === 0) {
        this.stopTicker();
        this.tooSoon.set(null);
      }
    }, 1000);
  }

  private stopTicker(): void {
    if (this.ticker) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
  }
}
