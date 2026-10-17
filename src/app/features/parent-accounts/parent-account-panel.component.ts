import { Component, inject, input, OnChanges, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ParentAccountService } from '../../core/services/parent-account.service';
import { ParentAccountDetail } from '../../core/models/parent-account.model';
import { SlideOverComponent } from '../../shared/ui/slide-over.component';
import { StatusPillComponent } from '../../shared/ui/status-pill.component';
import { KpiTileComponent } from '../../shared/ui/kpi-tile.component';
import { formatDate, formatDateTime, timeAgo } from '../../shared/utils/time-format';
import { LINK_ORIGIN_LABELS, linkStatusLabel } from '../../shared/utils/link-labels';

/**
 * One parent account: who they are, every child, every teacher each child is linked to (or asked),
 * the student and Session each link points at, and page follows that match their phone. Read-only.
 */
@Component({
  selector: 'app-parent-account-panel',
  standalone: true,
  imports: [SlideOverComponent, StatusPillComponent, KpiTileComponent, RouterLink],
  templateUrl: './parent-account-panel.component.html',
  styleUrl: '../../shared/ui/account-panel.css',
})
export class ParentAccountPanelComponent implements OnChanges {
  private readonly service = inject(ParentAccountService);

  readonly parentUserId = input.required<number>();
  readonly closed = output<void>();
  readonly resetPassword = output<{ userId: number; name: string }>();

  protected readonly detail = signal<ParentAccountDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly timeAgo = timeAgo;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly statusOf = linkStatusLabel;
  protected readonly originLabels = LINK_ORIGIN_LABELS;

  ngOnChanges(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getParentAccount(this.parentUserId()).subscribe({
      next: (d) => { this.detail.set(d); this.loading.set(false); },
      error: (e) => {
        this.loading.set(false);
        this.error.set(e?.error?.message ?? "We couldn't load this account. Check your connection and try again.");
      },
    });
  }
}
