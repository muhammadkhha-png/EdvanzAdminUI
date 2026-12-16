import { AuthService } from '../../core/services/auth.service';
import { Component, inject, input, OnChanges, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StudentAccountService } from '../../core/services/student-account.service';
import { StudentAccountAdminDetail } from '../../core/models/student-account.model';
import { SlideOverComponent } from '../../shared/ui/slide-over.component';
import { StatusPillComponent } from '../../shared/ui/status-pill.component';
import { formatDate, formatDateTime, timeAgo } from '../../shared/utils/time-format';
import { FOLLOW_ROUTE_LABELS, linkStatusLabel } from '../../shared/utils/link-labels';

/**
 * One student account: every teacher it is linked to (or asked), the student and Session each link
 * points at, and the parents following that student — by route, with a way into the parent's own
 * account. Read-only; the same layout as the parent panel.
 */
@Component({
  selector: 'app-student-account-panel',
  standalone: true,
  imports: [SlideOverComponent, StatusPillComponent, RouterLink],
  templateUrl: './student-account-panel.component.html',
  styleUrl: '../../shared/ui/account-panel.css',
})
export class StudentAccountPanelComponent implements OnChanges {
  private readonly service = inject(StudentAccountService);
  /** Staff accounts (SupportAdmin) see the teacher's NAME to identify a link, never a link into the teacher record. */
  protected readonly supportOnly = inject(AuthService).isSupportOnly;

  readonly studentAccountId = input.required<number>();
  readonly closed = output<void>();
  readonly resetPassword = output<{ userId: number; name: string }>();

  protected readonly detail = signal<StudentAccountAdminDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);

  protected readonly timeAgo = timeAgo;
  protected readonly formatDate = formatDate;
  protected readonly formatDateTime = formatDateTime;
  protected readonly statusOf = linkStatusLabel;
  protected readonly routeLabels = FOLLOW_ROUTE_LABELS;

  ngOnChanges(): void { this.load(); }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.service.getStudentAccountDetail(this.studentAccountId()).subscribe({
      next: (d) => { this.detail.set(d); this.loading.set(false); },
      error: (e) => {
        this.loading.set(false);
        this.error.set(e?.error?.message ?? "We couldn't load this account. Check your connection and try again.");
      },
    });
  }
}
