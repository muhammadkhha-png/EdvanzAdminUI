import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { PromotionService } from '../../core/services/promotion.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmDialogService } from '../../shared/components/confirm-dialog/confirm-dialog.service';
import { AdminPromotion, PromotionState } from '../../core/models/promotion.model';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { FilterChipOption, FilterChipsComponent } from '../../shared/ui/filter-chips.component';
import { ListSummaryComponent } from '../../shared/ui/list-summary.component';
import { SkeletonRowsComponent } from '../../shared/ui/skeleton-rows.component';
import { StatusPillComponent } from '../../shared/ui/status-pill.component';
import { PromotionFormPanelComponent } from './promotion-form-panel.component';
import { AUDIENCE_LABELS, AUDIENCE_ORDER, PLAN_LABELS, formatLocal, promotionErrorText, stateView } from './promotion-labels';

type StateFilter = 'all' | PromotionState;
const FILTERS: StateFilter[] = ['all', 'Live', 'Scheduled', 'Off', 'Ended'];

/**
 * SuperAdmin → Ads (2026-12-02, plan Part 7). Every ad with its server-derived state, an on/off
 * switch that asks first, and counts. The open ad lives in the URL (?ad=12 or ?ad=new) so a refresh
 * reopens it. The server returns the whole list (ads are few), so the state chips filter locally
 * and their counts are exact.
 */
@Component({
  selector: 'app-promotions-list',
  standalone: true,
  imports: [EmptyStateComponent, FilterChipsComponent, ListSummaryComponent, SkeletonRowsComponent, StatusPillComponent, PromotionFormPanelComponent],
  templateUrl: './promotions-list.component.html',
  styleUrl: './promotions-list.component.css',
})
export class PromotionsListComponent implements OnInit {
  private readonly service = inject(PromotionService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly items = signal<AdminPromotion[]>([]);
  protected readonly loading = signal(false);
  protected readonly loaded = signal(false);
  protected readonly failed = signal<string | null>(null);
  protected readonly filter = signal<StateFilter>('all');
  /** 'new', an ad id, or null (closed). */
  protected readonly openKey = signal<'new' | number | null>(null);
  /** Ad ids whose switch is being flipped right now. */
  protected readonly toggling = signal<ReadonlySet<number>>(new Set());

  protected readonly stateView = stateView;
  protected readonly formatLocal = formatLocal;

  protected readonly chips = computed<FilterChipOption<StateFilter>[]>(() => {
    const all = this.items();
    const n = (s: PromotionState) => (this.loaded() ? all.filter((p) => p.state === s).length : null);
    return [
      { value: 'all', label: 'All', count: this.loaded() ? all.length : null },
      { value: 'Live', label: 'Live', count: n('Live') },
      { value: 'Scheduled', label: 'Scheduled', count: n('Scheduled') },
      { value: 'Off', label: 'Off', count: n('Off') },
      { value: 'Ended', label: 'Ended', count: n('Ended') },
    ];
  });

  protected readonly visible = computed(() => {
    const f = this.filter();
    const rank: Record<PromotionState, number> = { Live: 0, Scheduled: 1, Off: 2, Ended: 3 };
    return this.items()
      .filter((p) => f === 'all' || p.state === f)
      .sort((a, b) => rank[a.state] - rank[b.state] || b.priority - a.priority || b.startsAtUtc.localeCompare(a.startsAtUtc));
  });

  protected readonly openPromotion = computed<AdminPromotion | null>(() => {
    const k = this.openKey();
    return typeof k === 'number' ? this.items().find((p) => p.id === k) ?? null : null;
  });

  ngOnInit(): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((q) => {
      const ad = q.get('ad');
      this.openKey.set(ad === 'new' ? 'new' : ad && Number(ad) > 0 ? Number(ad) : null);
      const state = (q.get('state') as StateFilter) ?? 'all';
      this.filter.set(FILTERS.includes(state) ? state : 'all');
    });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.failed.set(null);
    this.service.list().subscribe({
      next: (rows) => {
        this.items.set(rows);
        this.loading.set(false);
        this.loaded.set(true);
      },
      error: (e) => {
        this.loading.set(false);
        this.failed.set(
          e?.status === 0
            ? "We couldn't reach the server. Check your connection, then try again."
            : `We couldn't load the ads. ${promotionErrorText(e).text}`,
        );
      },
    });
  }

  protected onFilter(value: StateFilter): void {
    this.setQuery({ state: value === 'all' ? null : value });
  }

  protected open(p: AdminPromotion): void {
    this.setQuery({ ad: p.id });
  }

  protected openNew(): void {
    this.setQuery({ ad: 'new' });
  }

  protected closePanel(): void {
    this.setQuery({ ad: null });
  }

  protected onSaved(saved: AdminPromotion): void {
    this.upsert(saved);
    // A new ad becomes an edit of itself, so a second save updates instead of creating a twin.
    if (this.openKey() === 'new') this.setQuery({ ad: saved.id });
  }

  protected onDeleted(id: number): void {
    this.items.update((list) => list.filter((p) => p.id !== id));
    this.closePanel();
  }

  protected audienceText(p: AdminPromotion): string {
    return AUDIENCE_ORDER.filter((a) => p.audiences.includes(a))
      .map((a) =>
        a === 'Teachers' && p.teacherPlans.length > 0
          ? `Teachers (${p.teacherPlans.map((x) => PLAN_LABELS[x]).join(', ')})`
          : AUDIENCE_LABELS[a],
      )
      .join(', ');
  }

  protected isToggling(id: number): boolean {
    return this.toggling().has(id);
  }

  /** Switch on / off — always asks first, naming the ad and who it reaches. */
  protected async toggle(p: AdminPromotion, event: Event): Promise<void> {
    event.stopPropagation();
    const turnOn = !p.isEnabled;
    const ended = new Date(p.endsAtUtc).getTime() <= Date.now();
    const ok = await this.confirm.open(
      turnOn
        ? {
            title: `Switch on «${p.title}»?`,
            message: ended
              ? `Its end time (${formatLocal(p.endsAtUtc)}) has already passed, so nobody will see it. Edit the schedule first if you want it to show.`
              : `${this.audienceText(p)} will see it as a ${p.display === 'Card' ? 'home card' : 'popup'} from ${formatLocal(p.startsAtUtc)} until ${formatLocal(p.endsAtUtc)}. The app picks it up within about a minute.`,
            confirmText: 'Switch on',
            cancelText: 'Keep it off',
          }
        : {
            title: `Switch off «${p.title}»?`,
            message: 'It stops showing in the app within about a minute. Its counts are kept, and you can switch it back on.',
            confirmText: 'Switch off',
            cancelText: 'Keep it on',
            danger: true,
          },
    );
    if (!ok) return;
    this.toggling.update((s) => new Set(s).add(p.id));
    this.service.setEnabled(p.id, turnOn).subscribe({
      next: (saved) => {
        this.done(p.id);
        this.upsert(saved);
        this.toast.success(`«${saved.title}» is ${saved.isEnabled ? 'on' : 'off'} — now ${stateView(saved.state).label}.`);
      },
      error: (e) => {
        this.done(p.id);
        const err = promotionErrorText(e);
        this.toast.error(`Nothing changed. ${err.text}`);
        if (err.code === 'PromotionNotFound') this.load();
      },
    });
  }

  private done(id: number): void {
    this.toggling.update((s) => {
      const next = new Set(s);
      next.delete(id);
      return next;
    });
  }

  private upsert(saved: AdminPromotion): void {
    this.items.update((list) => {
      const i = list.findIndex((p) => p.id === saved.id);
      return i < 0 ? [saved, ...list] : list.map((p) => (p.id === saved.id ? saved : p));
    });
  }

  private setQuery(params: Record<string, string | number | null>): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: params, queryParamsHandling: 'merge', replaceUrl: true });
  }
}
